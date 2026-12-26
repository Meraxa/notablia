// Prototype controls and the tab bar, shared by the M10c screens. The real app has none of this.

window.proto = {
  control(text, options, current, apply) {
    const label = document.createElement("label");
    label.textContent = `${text} `;
    const select = document.createElement("select");
    for (const [value, name] of options) select.add(new Option(name, value));
    select.value = current;
    select.addEventListener("change", () => apply(select.value));
    label.append(select);
    document.querySelector(".proto").append(label);
    return select;
  },
};

function applyTheme(theme) {
  sessionStorage.setItem("proto-theme", theme);
  if (theme) document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
}
const theme = sessionStorage.getItem("proto-theme") ?? "";
window.proto.control(
  "Theme:",
  [
    ["", "Device"],
    ["sunrise", "Sunrise"],
    ["midnight", "Midnight"],
  ],
  theme,
  applyTheme,
);
applyTheme(theme);

const ICONS = {
  today:
    '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  sources: '<path d="m16 6 4 14"/><path d="M12 6v14"/><path d="M8 8v12"/><path d="M4 4v16"/>',
  statistics:
    '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
  account:
    '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="10" r="3"/><path d="M7 20.662V19a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v1.662"/>',
};
const tabs = document.querySelector("nav.tabs");
if (tabs) {
  tabs.innerHTML = [
    ["today", "Today"],
    ["search", "Search"],
    ["sources", "Sources"],
    ["statistics", "Statistics"],
    ["account", "Account"],
  ]
    .map(([id, name]) => {
      const current = id === tabs.dataset.current;
      const page = { today: "today.html", sources: "source.html", account: "account.html" }[id];
      return `<a href="${page ?? "index.html"}"${current ? ' aria-current="page"' : ""}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[id]}</svg><span class="tab-name">${name}</span></a>`;
    })
    .join("");
}
