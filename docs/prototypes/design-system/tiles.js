// Fills the page with a Sunrise and a Midnight frame, and computes the
// contrast of every token pairing from the colors the browser resolves.
const ROLES = [
  "background",
  "surface",
  "surface-raised",
  "text",
  "text-muted",
  "border",
  "border-strong",
  "accent",
  "accent-strong",
  "accent-soft",
  "accent-2",
  "accent-2-soft",
  "focus-ring",
  "success",
  "warning",
  "danger",
];

// [foreground, background, minimum ratio]
const PAIRS = [
  ["text", "background", 4.5],
  ["text", "surface", 4.5],
  ["text", "surface-raised", 4.5],
  ["text-muted", "background", 4.5],
  ["text-muted", "surface", 4.5],
  ["text-muted", "surface-raised", 4.5],
  ["text-on-accent", "accent", 4.5],
  ["text-on-accent", "accent-strong", 4.5],
  ["accent", "background", 4.5],
  ["accent", "surface", 4.5],
  ["accent-2", "surface", 4.5],
  ["text", "accent-soft", 4.5],
  ["text", "accent-2-soft", 4.5],
  ["border-strong", "surface", 3],
  ["focus-ring", "background", 3],
  ["focus-ring", "surface", 3],
  ["success", "surface", 4.5],
  ["warning", "surface", 4.5],
  ["danger", "surface", 4.5],
];

function luminance([r, g, b]) {
  const [lr, lg, lb] = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

function contrast(a, b) {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

// Resolves a role inside an element, so light-dark() follows its theme.
function resolver(element) {
  const probe = document.createElement("span");
  probe.hidden = true;
  element.append(probe);
  return (role) => {
    probe.style.color = `var(--${role})`;
    return getComputedStyle(probe)
      .color.match(/[\d.]+/g)
      .slice(0, 3)
      .map(Number);
  };
}

const toHex = (rgb) => `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`;

const template = document.getElementById("frame");
const variant = document.querySelector(".variant");
const frames = variant.querySelector(".frames");
const read = {};

for (const [theme, label] of [
  ["sunrise", "Sunrise · light"],
  ["midnight", "Midnight · dark"],
]) {
  const frame = template.content.firstElementChild.cloneNode(true);
  frame.dataset.theme = theme;
  frame.querySelector(".frame-label").textContent = label;
  frames.append(frame);
  read[theme] = resolver(frame);

  const swatches = frame.querySelector(".swatches");
  for (const role of ROLES) {
    const swatch = document.createElement("span");
    swatch.className = "swatch";
    swatch.title = `${role} ${toHex(read[theme](role))}`;
    swatch.style.background = `var(--${role})`;
    swatches.append(swatch);
  }
}

const table = document.createElement("table");
table.className = "contrast";
table.innerHTML = "<tr><th>Pairing</th><th>Sunrise</th><th>Midnight</th><th>Needs</th></tr>";
for (const [fg, bg, min] of PAIRS) {
  const cells = [`${fg} on ${bg}`];
  for (const theme of ["sunrise", "midnight"]) {
    const ratio = contrast(read[theme](fg), read[theme](bg));
    cells.push(`<span class="${ratio < min ? "fail" : ""}">${ratio.toFixed(2)}</span>`);
  }
  cells.push(`${min}:1`);
  const row = document.createElement("tr");
  row.innerHTML = cells.map((cell) => `<td>${cell}</td>`).join("");
  table.append(row);
}
variant.append(table);
