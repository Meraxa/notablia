// Prototype controls and mocked data shared by every M7c screen. The real app has none of this.

// Two common feeds from the catalog, and a course on Hokusai that Claude wrote as a file.
const feeds = {
  how: {
    title: "How notablia works",
    author: "notablia",
    description:
      "A short course in four lessons: spaced repetition, ratings, sessions and sources, and how notablia brings back what you learn.",
    homepage: "https://docs.notablia.dev/",
    address: "https://docs.notablia.dev/feeds/how-notablia-works/learn.json",
    count: "23 items",
    items: "23 items: 4 lessons, 13 to memorize, 3 to resurface, 3 for reference.",
    license: "CC-BY-4.0",
    credits: [],
    lessons: [
      "Why things come back",
      "How a card comes back",
      "Your day with notablia",
      "Where your items come from",
    ].map((title) => ({ title })),
  },
  science: {
    title: "Learning science basics",
    author: "notablia",
    description:
      "How memory works and which ways of studying make learning last, from the forgetting curve to testing, spacing and interleaving.",
    homepage: "https://docs.notablia.dev/",
    address: "https://docs.notablia.dev/feeds/learning-science-basics/learn.json",
    count: "26 items",
    items: "26 items: 23 to memorize, 1 to resurface, 2 for reference.",
    license: "CC-BY-4.0",
    credits: [],
    lessons: [],
  },
  hokusai: {
    title: "Hokusai",
    author: "Claude",
    description:
      "The life and work of Katsushika Hokusai, from Edo to the Great Wave, in twelve short lessons.",
    file: "hokusai.json",
    count: "41 items",
    items: "41 items: 12 lessons, 26 to memorize, 2 to resurface, 1 for reference.",
    license: null,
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
    // What the newer file adds (HOST-7): one lesson at the end and the item it practises.
    updated: {
      count: "43 items",
      items: "43 items: 13 lessons, 27 to memorize, 2 to resurface, 1 for reference.",
      lesson: { unit: "Legacy", title: "The museum in Obuse" },
    },
  },
};

// What Choose a file and Update from a file pick in the prototype, and what the app then says (HOST-2, HOST-4).
const fileOutcomes = {
  course: { label: "hokusai.json, a course" },
  "not-a-feed": { label: "notes.txt, not a feed", error: "This file isn't a notablia feed." },
  invalid: {
    label: "a file with an error",
    error: "This feed has errors, so notablia can't add it. items[3].term is missing.",
  },
  "too-big": {
    label: "a file over 5 MB",
    error: "This feed is too big. notablia takes feeds up to 5 MB and 10,000 items.",
  },
  limit: {
    label: "a 51st source from a file",
    error:
      "You have 50 sources from files, the most notablia keeps for now. Remove one to add another.",
  },
};

// The prototype's state, kept while the tab is open, so screens agree with each other.
const proto = (() => {
  const KEY = "proto-m7c";
  const initial = () => ({
    added: ["how"],
    offline: false,
    notice: null,
    paused: {},
    nextFile: "course",
    nextUpdate: "newer",
    // The Hokusai course's update: null, "waiting" (a newer file was checked) or "accepted".
    update: null,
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
    fileOutcomes,
    renderLicense,
    select: protoSelect,
    takeNotice() {
      const notice = state.notice;
      if (notice) this.set({ notice: null });
      return notice;
    },
    // The Hokusai course as the user has it: with its newer version once accepted.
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
    today: () => new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long" }),
  };
})();

// The license and credits of a source (FEED-14, FEED-15), as the preview and the source screen show them.
function renderLicense(element, feed) {
  const parts = [];
  if (feed.license) {
    parts.push(
      `<p>License: <a class="link" href="https://spdx.org/licenses/${feed.license}.html" target="_blank" rel="noopener">${feed.license}<span class="visually-hidden"> (opens in a new tab)</span></a></p>`,
    );
  }
  if (feed.credits.length > 0) {
    const credits = feed.credits
      .map((credit) => {
        const title = credit.url
          ? `<a class="link" href="${credit.url}" target="_blank" rel="noopener">${credit.title}<span class="visually-hidden"> (opens in a new tab)</span></a>`
          : `<p>${credit.title}</p>`;
        const detail = [credit.author ? `by ${credit.author}` : null, credit.license]
          .filter(Boolean)
          .join(", ");
        return `<li>${title}${detail ? `<p class="small muted">${detail}</p>` : ""}</li>`;
      })
      .join("");
    parts.push(`<div class="credits"><p class="small muted">Based on</p><ul>${credits}</ul></div>`);
  }
  element.innerHTML = parts.join("");
  element.hidden = parts.length === 0;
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

// A select in the prototype bar that stores its choice in the state.
function protoSelect(name, text, options) {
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
  select.value = proto.get()[name];
  select.addEventListener("change", () => proto.set({ [name]: select.value }));
  label.append(select);
  bar.insertBefore(label, bar.children[2] ?? null);
}

// The tab bar. Today, Search and Account look as before; their links lead back to the list of screens.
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
    ["today", "Today", "index.html"],
    ["search", "Search", "index.html"],
    ["sources", "Sources", "sources.html"],
    ["account", "Account", "index.html"],
  ];
  const waiting = proto.get().update === "waiting";
  nav.innerHTML = tabs
    .map(([id, name, href]) => {
      const current = nav.dataset.current === id ? ' aria-current="page"' : "";
      // UPD-18: the dot on Sources while an update waits.
      const dot = id === "sources" && waiting ? '<span class="dot"></span>' : "";
      const label =
        id === "sources" && waiting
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
