// Prototype controls and mocked data of the M8 Statistics screen. The real app has none of this.

const MONTHS = {
  recalls: 212,
  remembered: 193,
  history: [
    22, 31, 0, 18, 27, 35, 29, 24, 40, 33, 0, 21, 26, 30, 38, 44, 29, 31, 0, 36, 52, 41, 33, 28, 0,
    37, 34, 29, 31, 34,
  ],
  forecast: [21, 18, 24, 11, 30, 16, 21, 14, 19, 12, 22, 9, 17, 15],
  sources: [
    { title: "How notablia works", known: 13, learning: 0, fresh: 0 },
    { title: "Hokusai", known: 6, learning: 11, fresh: 9 },
    { title: "Learning science basics", known: 9, learning: 12, fresh: 0 },
  ],
  quotes: { back: 74, more: 9, less: 5 },
};

const STATES = {
  months: MONTHS,
  days: {
    recalls: 7,
    remembered: 6,
    history: [...Array(27).fill(0), 12, 18, 16],
    forecast: [6, 3, 0, 4, 2, 0, 0, 1, 0, 0, 3, 0, 0, 0],
    sources: [{ title: "How notablia works", known: 0, learning: 7, fresh: 6 }],
    quotes: null,
  },
  pause: { ...MONTHS, forecast: Array(14).fill(0) },
  none: null,
};

const $ = (id) => document.getElementById(id);
const sum = (numbers) => numbers.reduce((total, number) => total + number, 0);

function day(offset) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "long" });
}

// STAT-13, STAT-14: bars for the eye, a list of days for screen readers.
function barChart(element, values, firstOffset, firstName, lastName) {
  const max = Math.max(...values);
  const bars = values
    .map((value, index) => {
      const height = (value / max) * 100;
      return value === 0
        ? ""
        : `<rect x="${index * 10 + 1}" y="${100 - height}" width="8" height="${height}"/>`;
    })
    .join("");
  const list = values.map((value, index) => `<li>${day(firstOffset + index)}: ${value}</li>`);
  element.innerHTML = `
    <div aria-hidden="true">
      <div class="chart-top">${max}</div>
      <svg viewBox="0 0 ${values.length * 10} 100" preserveAspectRatio="none">${bars}</svg>
      <div class="axis"><span>${firstName}</span><span>${lastName}</span></div>
    </div>
    <ul class="visually-hidden">${list.join("")}</ul>`;
}

function sourceRow({ title, known, learning, fresh }) {
  const total = known + learning + fresh;
  let x = 0;
  const parts = [
    ["known", known],
    ["learning", learning],
    ["fresh", fresh],
  ]
    .filter(([, count]) => count > 0)
    .map(([name, count]) => {
      const width = (count / total) * 100;
      const part = `<rect class="${name}" x="${x}" y="0" width="${Math.max(width - 0.75, 0.5)}" height="10"/>`;
      x += width;
      return part;
    });
  return `<div class="source-row">
    <h3>${title}</h3>
    <ul class="shares"><li class="known">${known} known</li><li class="learning">${learning} learning</li><li class="fresh">${fresh} not started</li></ul>
    <svg viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden="true">${parts.join("")}</svg>
  </div>`;
}

function render(state) {
  const data = STATES[state];
  $("empty").hidden = data !== null;
  for (const id of ["remembered", "history", "forecast", "by-source"]) $(id).hidden = data === null;
  $("quotes").hidden = !data?.quotes;
  if (!data) return;

  const enough = data.recalls >= 20;
  $("share").hidden = !enough;
  $("share").textContent = `${Math.round((data.remembered / data.recalls) * 100)}%`;
  $("share-text").textContent = enough
    ? `You remembered ${data.remembered} of ${data.recalls} cards when they came back in the last 30 days. notablia aims for about 90%.`
    : `Not enough reviews yet. Your share shows after 20 cards have come back, ${data.recalls} so far.`;

  const learned = data.history.filter((count) => count > 0).length;
  $("history-text").textContent = `${sum(data.history)} cards on ${learned} of the last 30 days.`;
  barChart($("history-chart"), data.history, -29, day(-29), "Today");

  const due = sum(data.forecast) > 0;
  $("forecast-text").textContent = due
    ? `${data.forecast[0]} cards tomorrow, ${sum(data.forecast.slice(0, 7))} in the next 7 days.`
    : "No reviews due in the next 14 days.";
  $("forecast-chart").hidden = !due;
  $("forecast-hint").hidden = !due;
  if (due) barChart($("forecast-chart"), data.forecast, 1, "Tomorrow", day(14));

  $("source-rows").innerHTML = data.sources.map(sourceRow).join("");
  if (data.quotes) {
    $("quote-counts").innerHTML = [
      [data.quotes.back, "came back"],
      [data.quotes.more, "more often"],
      [data.quotes.less, "less often"],
    ]
      .map(
        ([count, name]) =>
          `<p class="count"><strong>${count}</strong> <span class="muted">${name}</span></p>`,
      )
      .join("");
  }
}

// The prototype bar: the state and the theme.
function control(text, options, current, apply) {
  const label = document.createElement("label");
  label.textContent = `${text} `;
  const select = document.createElement("select");
  for (const [value, name] of options) select.add(new Option(name, value));
  select.value = current;
  select.addEventListener("change", () => apply(select.value));
  label.append(select);
  document.querySelector(".proto").append(label);
}

const asked = new URLSearchParams(location.search).get("state");
const first = Object.hasOwn(STATES, asked ?? "") ? asked : "months";
control(
  "You have learned for:",
  [
    ["months", "a few months"],
    ["days", "the first days"],
    ["pause", "a few months, every source paused"],
    ["none", "not at all yet"],
  ],
  first,
  render,
);

function applyTheme(theme) {
  sessionStorage.setItem("proto-theme", theme);
  if (theme) document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
}
const theme = sessionStorage.getItem("proto-theme") ?? "";
control(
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

// The tab bar with its fifth destination (STAT-1). The others lead back to the list of screens.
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
document.querySelector("nav.tabs").innerHTML = [
  ["today", "Today"],
  ["search", "Search"],
  ["sources", "Sources"],
  ["statistics", "Statistics"],
  ["account", "Account"],
]
  .map(([id, name]) => {
    const current = id === "statistics";
    return `<a href="${current ? "statistics.html" : "index.html"}"${current ? ' aria-current="page"' : ""}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[id]}</svg><span class="tab-name">${name}</span></a>`;
  })
  .join("");

render(first);
