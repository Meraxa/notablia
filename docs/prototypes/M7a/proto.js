// Prototype controls shared by every M7a screen. The real app has none of this.

// The catalog of common feeds (CF-2), as the app's build bundles it, plus what a preview shows.
// "Web security basics" is an example of a feed based on someone else's work.
const feeds = {
  how: {
    title: "How notablia works",
    author: "notablia",
    description:
      "Spaced repetition, sources, ratings and sessions: how notablia works, in short items.",
    homepage: "https://docs.notablia.dev/",
    url: "https://docs.notablia.dev/feeds/how-notablia-works/learn.json",
    count: "19 items",
    items: "19 items: 13 to memorize, 3 to resurface, 3 for reference.",
    license: "CC-BY-4.0",
    credits: [],
  },
  security: {
    title: "Web security basics",
    author: "notablia",
    description: "The ten most critical risks to web applications, and how to prevent each one.",
    homepage: "https://docs.notablia.dev/",
    url: "https://docs.notablia.dev/feeds/web-security-basics/learn.json",
    count: "20 items",
    items: "20 items: 10 to memorize, 10 for reference.",
    license: "CC-BY-SA-4.0",
    credits: [
      {
        title: "OWASP Top 10:2021",
        author: "OWASP Foundation",
        url: "https://owasp.org/Top10/",
        license: "CC-BY-SA-4.0",
      },
    ],
  },
};

// The prototype's state, kept while the tab is open, so screens agree with each other.
const proto = (() => {
  const KEY = "proto-m7a";
  const initial = () => ({ added: [], offline: false, notice: null });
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
    renderLicense,
    takeNotice() {
      const notice = state.notice;
      if (notice) this.set({ notice: null });
      return notice;
    },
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

// The tab bar.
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
    ["account", "Account", "index.html"],
  ];
  nav.innerHTML = tabs
    .map(([id, name, href]) => {
      const current = nav.dataset.current === id ? ' aria-current="page"' : "";
      return `<a href="${href}"${current}><span class="tab-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[id]}</svg></span>${name}</a>`;
    })
    .join("");
})();

// Back buttons return to the screen the user came from, like the app's history.
for (const link of document.querySelectorAll("[data-back]")) {
  link.addEventListener("click", (event) => {
    if (document.referrer.startsWith(location.origin)) {
      event.preventDefault();
      history.back();
    }
  });
}
