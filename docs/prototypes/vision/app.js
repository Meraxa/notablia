// Prototype helpers shared by every vision screen. The real app has none of this.
(() => {
  const ICONS = {
    back: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    user: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="10" r="3"/><path d="M7 20.662V19a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v1.662"/>',
    today:
      '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    sources: '<path d="m16 6 4 14"/><path d="M12 6v14"/><path d="M8 8v12"/><path d="M4 4v16"/>',
    statistics:
      '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
    ext: '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h3"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    alert:
      '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    volume:
      '<path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.364 18.364a9 9 0 0 0 0-12.728"/>',
    up: '<path d="m18 15-6-6-6 6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    right: '<path d="m9 18 6-6-6-6"/>',
    flame:
      '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
    offline:
      '<path d="m2 2 20 20"/><path d="M5.782 5.782A7 7 0 0 0 9 19h8.5a4.5 4.5 0 0 0 1.307-.193"/><path d="M21.532 16.5A4.5 4.5 0 0 0 17.5 10h-1.79A7.008 7.008 0 0 0 10 5.07"/>',
    plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  };
  const icon = (name) =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] ?? ""}</svg>`;

  // Storage can be missing (sandboxed viewers): fall back to memory.
  const memory = {};
  const store = {
    get(key) {
      try {
        return sessionStorage.getItem(key);
      } catch {
        return memory[key] ?? null;
      }
    },
    set(key, value) {
      try {
        sessionStorage.setItem(key, value);
      } catch {
        memory[key] = value;
      }
    },
  };
  window.proto = { icon, store };

  const applyTheme = (theme) => {
    if (theme) document.documentElement.dataset.theme = theme;
    else delete document.documentElement.dataset.theme;
  };
  window.proto.applyTheme = applyTheme;
  applyTheme(store.get("proto-theme") ?? "");

  // Prototype bar: theme switch and the milestones that bring this screen.
  const bar = document.querySelector(".proto");
  if (bar) {
    const label = document.createElement("label");
    label.textContent = "Theme: ";
    const select = document.createElement("select");
    for (const [value, text] of [
      ["", "Device"],
      ["sunrise", "Sunrise"],
      ["midnight", "Midnight"],
    ]) {
      select.add(new Option(text, value));
    }
    select.value = store.get("proto-theme") ?? "";
    select.addEventListener("change", () => {
      store.set("proto-theme", select.value);
      applyTheme(select.value);
    });
    label.append(select);
    bar.append(label);
    const ms = document.body.dataset.milestones;
    if (ms) {
      const span = document.createElement("span");
      span.textContent = `Arrives with ${ms}`;
      bar.append(span);
    }
  }

  // Tab bar on phones, side rail on wide screens.
  const tab = document.body.dataset.tab;
  if (tab) {
    document.body.classList.add("app");
    const nav = document.createElement("nav");
    nav.className = "tabbar";
    nav.setAttribute("aria-label", "Main");
    nav.innerHTML = [
      ["today", "Today", "today.html"],
      ["search", "Search", "search.html"],
      ["sources", "Sources", "sources.html"],
      ["statistics", "Statistics", "statistics.html"],
    ]
      .map(
        ([id, text, href]) =>
          `<a href="${href}"${id === tab ? ' aria-current="page"' : ""}>${icon(id)}${text}</a>`,
      )
      .join("");
    document.body.append(nav);
  }

  // <i data-icon="name"></i> becomes the icon.
  for (const el of document.querySelectorAll("i[data-icon]")) {
    el.outerHTML = icon(el.dataset.icon);
  }

  // Back buttons return to the screen the user came from, like the app's history.
  for (const link of document.querySelectorAll("[data-back]")) {
    link.addEventListener("click", (event) => {
      if (document.referrer.startsWith(location.origin) && history.length > 1) {
        event.preventDefault();
        history.back();
      }
    });
  }
})();
