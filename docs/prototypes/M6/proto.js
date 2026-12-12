// Prototype controls shared by every M6 screen. The real app has none of this.

// Mocked sources, and their updates (UPD-7, UPD-21).
const SOURCES = {
  how: {
    title: "How notablia works",
    author: "notablia",
    homepage: "https://docs.notablia.dev",
    url: "https://docs.notablia.dev/sample/learn.json",
    items: "19 items: 13 to memorize, 3 to resurface, 3 for reference.",
    count: "19 items",
    update: { text: "2 new, 3 changed, 1 removed", big: 1 },
  },
  security: {
    title: "Security notes",
    author: "Sam Example",
    homepage: "https://example.com",
    url: "https://example.com/learn.json",
    items: "48 items: 48 to memorize.",
    count: "48 items",
    update: { text: "1 changed", big: 0 },
  },
  books: {
    title: "Book notes",
    author: null,
    homepage: null,
    url: "https://notes.example.org/books/learn.json",
    items: "212 items: 12 to memorize, 200 to resurface.",
    count: "212 items",
    update: null,
  },
};

// The prototype's state, kept while the tab is open, so screens agree with each other.
const proto = (() => {
  const KEY = "proto-m6";
  const initial = () => ({
    updated: [], // sources whose update was accepted
    later: false, // UPD-20, on this device only
    offline: false,
    paused: {}, // source -> "week" | "month" | "resume"
    removed: [],
    auto: {},
    notice: null, // a notice for the next screen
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
    sources: () => Object.keys(SOURCES).filter((id) => !state.removed.includes(id)),
    withUpdate: () =>
      Object.keys(SOURCES).filter(
        (id) => SOURCES[id].update && !state.updated.includes(id) && !state.removed.includes(id),
      ),
    takeNotice() {
      const notice = state.notice;
      if (notice) this.set({ notice: null });
      return notice;
    },
  };
})();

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

  // Offline, for every screen.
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

// The tab bar, with the dot on Sources while an update waits (UPD-18).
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
  const dot = proto.withUpdate().length > 0;
  nav.innerHTML = tabs
    .map(([id, name, href]) => {
      const current = nav.dataset.current === id ? ' aria-current="page"' : "";
      const marked = id === "sources" && dot;
      const label = marked ? ' aria-label="Sources, updates available"' : "";
      return `<a href="${href}"${current}${label}><span class="tab-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[id]}</svg>${marked ? '<span class="dot"></span>' : ""}</span>${name}</a>`;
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
