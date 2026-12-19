// Prototype controls and mocked data shared by every M7d screen. The real app has none of this.

// The sample course the user added, and two sources a coding agent wrote.
const feeds = {
  how: {
    title: "How notablia works",
    author: "notablia",
    count: "23 items",
    lessons: 4,
  },
  hokusai: {
    title: "Hokusai",
    author: "Claude",
    description:
      "The life and work of Katsushika Hokusai, from Edo to the Great Wave, in twelve short lessons.",
    count: "41 items",
    items: "41 items: 12 lessons, 26 to memorize, 2 to resurface, 1 for reference.",
    credits: [
      {
        title: "Hokusai",
        author: "Wikipedia contributors",
        url: "https://en.wikipedia.org/wiki/Hokusai",
        license: "CC-BY-SA-4.0",
      },
      {
        title: "Thirty-six Views of Mount Fuji",
        author: "Wikipedia contributors",
        url: "https://en.wikipedia.org/wiki/Thirty-six_Views_of_Mount_Fuji",
        license: "CC-BY-SA-4.0",
      },
    ],
    lessons: [
      { unit: "Life", title: "Born in Edo" },
      { unit: "Life", title: "An apprentice in Shunshō's studio" },
      { unit: "Life", title: "More than thirty names" },
      { unit: "Life", title: "The old man mad about painting" },
      { unit: "Works", title: "Thirty-six Views of Mount Fuji" },
      { unit: "Works", title: "The Great Wave" },
      { unit: "Works", title: "Hokusai Manga" },
      { unit: "Works", title: "Ghosts and waterfalls" },
      { unit: "Legacy", title: "Japonisme" },
      { unit: "Legacy", title: "Painters who collected him" },
      { unit: "Legacy", title: "The wave today" },
      { unit: "Legacy", title: "Five more years" },
    ],
    // What the agent's change adds (MCP-16): one lesson at the end and the item it practises.
    updated: {
      count: "43 items",
      items: "43 items: 13 lessons, 27 to memorize, 2 to resurface, 1 for reference.",
      lesson: { unit: "Legacy", title: "The museum in Obuse" },
    },
  },
  git: {
    title: "Git commands",
    author: "Claude",
    description: "The 20 git commands used most, with what each one does, to memorize.",
    count: "20 items",
    items: "20 items: 20 to memorize.",
    credits: [
      {
        title: "Pro Git",
        author: "Scott Chacon and Ben Straub",
        url: "https://git-scm.com/book",
        license: "CC-BY-NC-SA-3.0",
      },
    ],
    lessons: [],
  },
};

// The user's tokens in the prototype, as the Access tokens card lists them (MCP-1, MCP-5).
const tokenSets = {
  two: [
    {
      name: "Claude Code on my laptop",
      created: "2 December",
      used: "Last used today",
      expires: "Expires 2 March",
    },
    {
      name: "opencode at work",
      created: "19 September",
      used: "Last used 12 December",
      expires: "Expired on 18 December",
      expired: true,
    },
  ],
  none: [],
  ten: Array.from({ length: 10 }, (_, index) => ({
    name: index === 0 ? "Claude Code on my laptop" : `Agent ${index + 1}`,
    created: "2 December",
    used: index === 0 ? "Last used today" : "Never used",
    expires: "Expires 2 March",
  })),
};

// The prototype's state, kept while the tab is open, so screens agree with each other.
const proto = (() => {
  const KEY = "proto-m7d";
  const initial = () => ({
    added: ["how"],
    // New sources from the agent that wait for the user (HOST-17), newest first.
    waiting: ["hokusai"],
    // Whether Later put off the Today line of new sources (HOST-19).
    laterNew: false,
    // The Hokusai course's change from the agent: null, "waiting" or "accepted".
    update: null,
    tokenSet: "two",
    tokens: tokenSets.two,
    offline: false,
    notice: null,
  });
  let state;
  try {
    state = { ...initial(), ...JSON.parse(sessionStorage.getItem(KEY) ?? "{}") };
  } catch {
    state = initial();
  }
  return {
    get: () => state,
    set(change) {
      state = { ...state, ...change };
      sessionStorage.setItem(KEY, JSON.stringify(state));
    },
    reset() {
      state = initial();
      sessionStorage.removeItem(KEY);
    },
    feeds,
    tokenSets,
    renderCredits,
    select: protoSelect,
    takeNotice() {
      const notice = state.notice;
      if (notice) this.set({ notice: null });
      return notice;
    },
    // The Hokusai course as the user has it: with the agent's change once accepted.
    view(id) {
      const feed = feeds[id];
      if (id !== "hokusai" || state.update !== "accepted") return feed;
      return {
        ...feed,
        count: feed.updated.count,
        items: feed.updated.items,
        lessons: [...feed.lessons, feed.updated.lesson],
      };
    },
    day(offset = 0) {
      const date = new Date();
      date.setDate(date.getDate() + offset);
      // MCP-1: a date a year or more away adds the year.
      const year = Math.abs(offset) >= 365 ? "numeric" : undefined;
      return date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year });
    },
  };
})();

// The works a source is based on (FEED-15), as the preview and the source screen show them.
function renderCredits(element, feed) {
  if (feed.credits.length === 0) {
    element.hidden = true;
    return;
  }
  const credits = feed.credits
    .map(
      (credit) =>
        `<li><a class="link" href="${credit.url}" target="_blank" rel="noopener">${credit.title}<span class="visually-hidden"> (opens in a new tab)</span></a><p class="small muted">by ${credit.author}, ${credit.license}</p></li>`,
    )
    .join("");
  element.innerHTML = `<div class="credits"><p class="small muted">Based on</p><ul>${credits}</ul></div>`;
}

(() => {
  const bar = document.querySelector(".proto");
  if (!bar) return;

  // Theme: the device's setting, or Sunrise or Midnight fixed with data-theme.
  const label = document.createElement("label");
  label.textContent = "Theme: ";
  const select = document.createElement("select");
  for (const [value, text] of [
    ["", "Device"],
    ["sunrise", "Sunrise"],
    ["midnight", "Midnight"],
  ]) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = text;
    select.append(option);
  }
  const apply = (theme) => {
    if (theme) document.documentElement.dataset.theme = theme;
    else delete document.documentElement.dataset.theme;
  };
  select.value = sessionStorage.getItem("proto-theme") ?? "";
  apply(select.value);
  select.addEventListener("change", () => {
    sessionStorage.setItem("proto-theme", select.value);
    apply(select.value);
  });
  label.append(select);
  bar.append(label);

  const offline = document.createElement("label");
  const box = document.createElement("input");
  box.type = "checkbox";
  box.checked = proto.get().offline;
  box.addEventListener("change", () => {
    proto.set({ offline: box.checked });
    document.dispatchEvent(new Event("proto-change"));
  });
  offline.append(box, " Offline");
  bar.append(offline);

  const reset = document.createElement("button");
  reset.type = "button";
  reset.textContent = "Start again";
  reset.addEventListener("click", () => {
    proto.reset();
    location.reload();
  });
  bar.append(reset);
})();

// A select in the prototype bar. `apply` turns the choice into a change of the state.
function protoSelect(text, options, current, apply) {
  const bar = document.querySelector(".proto");
  const label = document.createElement("label");
  label.textContent = `${text} `;
  const select = document.createElement("select");
  for (const [value, optionText] of options) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = optionText;
    select.append(option);
  }
  select.value = current;
  select.addEventListener("change", () => {
    proto.set(apply(select.value));
    location.reload();
  });
  label.append(select);
  bar.insertBefore(label, bar.children[2] ?? null);
}

// The tab bar. Search leads back to the list of screens.
(() => {
  const nav = document.querySelector("nav.tabs[data-current]");
  if (!nav) return;
  const icons = {
    today:
      '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    sources: '<path d="m16 6 4 14"/><path d="M12 6v14"/><path d="M8 8v12"/><path d="M4 4v16"/>',
    account:
      '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="10" r="3"/><path d="M7 20.662V19a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v1.662"/>',
  };
  const tabs = [
    ["today", "Today", "today.html"],
    ["search", "Search", "index.html"],
    ["sources", "Sources", "sources.html"],
    ["account", "Account", "account.html"],
  ];
  const state = proto.get();
  // UPD-18, HOST-18: the dot on Sources while an update or a new source waits.
  const marked = state.update === "waiting" || state.waiting.length > 0;
  nav.innerHTML = tabs
    .map(([id, name, href]) => {
      const current = nav.dataset.current === id ? ' aria-current="page"' : "";
      const dot = id === "sources" && marked ? '<span class="dot"></span>' : "";
      const label =
        id === "sources" && marked
          ? `${name}<span class="visually-hidden">, updates available</span>`
          : name;
      return `<a href="${href}"${current}><span class="tab-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[id]}</svg>${dot}</span>${label}</a>`;
    })
    .join("");
})();

// A page restored from the back-forward cache shows the state of when it was left: load it again.
window.addEventListener("pageshow", (event) => {
  if (event.persisted) location.reload();
});

// Back buttons return to the screen the user came from, like the app's history.
for (const link of document.querySelectorAll("[data-back]")) {
  link.addEventListener("click", (event) => {
    if (document.referrer.startsWith(location.origin)) {
      event.preventDefault();
      history.back();
    }
  });
}
