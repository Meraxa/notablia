// Prototype controls, shared by the M11c screens. The real app has none of this.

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
