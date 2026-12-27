// The concept: one home page for the laptop. Today, the library and the
// progress stand on one page; everything else opens over it, so nothing is
// ever left behind. Only sessions and lessons fill the whole window.

const $ = (selector, within = document) => within.querySelector(selector);
const $$ = (selector, within = document) => [...within.querySelectorAll(selector)];
const icon = (name) => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const count = (number) => number.toLocaleString("en");
const sum = (numbers) => numbers.reduce((all, one) => all + one, 0);
const byId = (id) => window.SOURCES.find((source) => source.id === id);

let state = "normal";
let kind = "All";
let course = "hokusai";

// Prototype controls

function control(text, options, apply) {
  const label = document.createElement("label");
  label.textContent = `${text} `;
  const select = document.createElement("select");
  for (const [value, name] of options) select.add(new Option(name, value));
  select.addEventListener("change", () => apply(select.value));
  label.append(select);
  $("#proto").append(label);
  return select;
}

// Today

const share = ([known, learning, fresh]) => {
  const all = known + learning + fresh;
  return `<div class="share" aria-hidden="true">
    <span class="known" style="width:${(known / all) * 100}%"></span>
    <span class="learning" style="width:${(learning / all) * 100}%"></span>
  </div>`;
};

function cardsToday() {
  if (state === "done") {
    return `<section class="hero done" aria-labelledby="cards-title">
      <p class="eyebrow">Your cards</p>
      <h2 id="cards-title">Done for today</h2>
      <p>You answered 25 cards and remembered 22 of them. The next ones come tomorrow at 04:00.</p>
      <div class="hero-foot"><a class="button" href="#lessons">Do another lesson</a></div>
    </section>`;
  }
  const parts = window.SOURCES.filter(({ today }) => today > 0)
    .sort((a, b) => b.today - a.today)
    .map(({ title, today }) => `<li><strong>${today}</strong> ${title}</li>`);
  return `<section class="hero" aria-labelledby="cards-title">
    <p class="eyebrow">Your cards</p>
    <h2 id="cards-title">25 cards for today</h2>
    <p>12 to review, 10 new and 3 quotes</p>
    <ul class="parts">${parts.join("")}</ul>
    <div class="hero-foot">
      <a class="button primary big" href="session.html">Start learning</a>
      <span class="muted small">or press <kbd>Enter</kbd></span>
    </div>
  </section>`;
}

function nextLesson() {
  const source = byId("hokusai");
  const number = source.finished + 1;
  return `<section class="next-lesson" aria-labelledby="lesson-title">
    <img src="great-wave.svg" alt="">
    <div>
      <p class="eyebrow">Next lesson · ${number} of ${source.lessons.length}</p>
      <h2 id="lesson-title">${source.lessons[source.finished].title}</h2>
      <p class="muted">${source.title}</p>
      <div class="hero-foot"><button type="button" class="button strong" data-lesson="${source.finished}">Continue</button></div>
    </div>
  </section>`;
}

const waiting = () => `<ul class="waiting" aria-label="Waiting for you">
  <li>${icon("agent")}<span><strong>Kubernetes basics</strong> is a new source your agent wrote</span>
    <button type="button" class="button small-button" data-open="new">Look at it</button></li>
  <li>${icon("notes")}<span><strong>Technical notes</strong> has 3 changes</span>
    <button type="button" class="button small-button" data-open="changes">See changes</button></li>
</ul>`;

/** The lessons of the course worked on last, as a path to go along. */
function lessons() {
  const source = byId(course);
  const courses = window.SOURCES.filter((one) => one.lessons);
  const tabs = courses
    .map(
      (one) =>
        `<button type="button" class="chip" data-course="${one.id}" aria-pressed="${one.id === course}">${one.title}</button>`,
    )
    .join("");
  const path = source.lessons
    .map(({ title, unit }, at) => {
      const look = at < source.finished ? "finished" : at === source.finished ? "next" : "locked";
      const says = { finished: "Finished", next: "Next", locked: "Later" }[look];
      const mark = { finished: icon("check"), next: at + 1, locked: icon("lock") }[look];
      return `<li><button type="button" class="lesson ${look}" data-lesson="${at}" ${look === "locked" ? "disabled" : ""}>
        <span class="mark">${mark}</span>
        <span class="unit">${unit}</span>
        <strong>${title}</strong>
        <span class="small muted">${says}</span>
      </button></li>`;
    })
    .join("");
  return `<section id="lessons" aria-labelledby="lessons-title">
    <div class="section-head">
      <h2 id="lessons-title">Lessons</h2>
      <div class="chips">${tabs}</div>
      <span class="muted small push">${source.finished} of ${source.lessons.length} finished</span>
      <button type="button" class="button icon-only" data-scroll="-1" aria-label="Earlier lessons">${icon("next")}</button>
      <button type="button" class="button icon-only" data-scroll="1" aria-label="Later lessons">${icon("next")}</button>
    </div>
    <ol class="path" id="path" tabindex="-1">${path}</ol>
  </section>`;
}

// Library

function sourceCard(source) {
  const foot = [];
  if (source.paused) foot.push('<span class="badge quiet">Paused</span>');
  else if (source.today && state !== "done")
    foot.push(`<span class="badge">${source.today} today</span>`);
  if (source.update) foot.push(`<span class="badge blue">${source.update}</span>`);
  const counted = source.quotes
    ? `${source.quotes} quotes, 3 a day`
    : `${count(source.items[0])} of ${count(sum(source.items))} known`;
  const course = source.lessons ? `${source.finished} of ${source.lessons.length} lessons · ` : "";
  return `<li><button type="button" class="source ${source.paused ? "paused" : ""}" data-open="${source.id}">
    <span class="source-icon ${source.icon}">${icon(source.icon)}</span>
    <span class="source-text">
      <span class="small muted">${source.kind}</span>
      <strong>${source.title}</strong>
    </span>
    ${source.quotes ? '<span class="share-space"></span>' : share(source.items)}
    <span class="source-foot"><span class="small muted">${course}${counted}</span><span>${foot.join(" ")}</span></span>
  </button></li>`;
}

function library() {
  const kinds = ["All", "Course", "Vocabulary", "Notes", "Quotes"];
  const names = {
    All: "All",
    Course: "Courses",
    Vocabulary: "Words",
    Notes: "Notes",
    Quotes: "Quotes",
  };
  const chips = kinds.map(
    (one) =>
      `<button type="button" class="chip" data-kind="${one}" aria-pressed="${one === kind}">${names[one]}</button>`,
  );
  const shown = window.SOURCES.filter((source) => kind === "All" || source.kind === kind);
  return `<section id="library" aria-labelledby="library-title">
    <div class="section-head">
      <h2 id="library-title">Library</h2>
      <div class="chips">${chips.join("")}</div>
      <span class="legend push small muted"><i class="known"></i>known <i class="learning"></i>learning <i></i>not started</span>
    </div>
    <ul class="sources">
      ${shown.map(sourceCard).join("")}
      <li><button type="button" class="source add-source" data-open="add">${icon("plus")}<strong>Add something to learn</strong><span class="small muted">A ready-made course, a file, an address or your agent</span></button></li>
    </ul>
  </section>`;
}

// Progress

function bars(values, names, label) {
  const top = Math.max(...values);
  const all = values
    .map(
      (value, at) =>
        `<span class="bar" title="${value} cards"><i style="height:${(value / top) * 100}%"></i>${names[at] ? `<small>${names[at]}</small>` : ""}</span>`,
    )
    .join("");
  return `<div class="bars" role="img" aria-label="${label}">${all}</div>`;
}

function progress() {
  const total = [0, 1, 2].map((at) =>
    sum(window.SOURCES.filter(({ items }) => items).map(({ items }) => items[at])),
  );
  return `<section id="progress" aria-labelledby="progress-title">
    <div class="section-head"><h2 id="progress-title">Progress</h2></div>
    <div class="figures">
      <div class="figure">
        <h3>Remembered</h3>
        <p class="number">91%</p>
        <p class="small muted">193 of 212 cards when they came back in the last 30 days. notablia aims for about 90%.</p>
        <h3 class="spaced">Everything you learn</h3>
        ${share(total)}
        <p class="small muted">${total[0]} known, ${total[1]} learning, ${total[2]} not started</p>
      </div>
      <div class="figure">
        <h3>Last 30 days</h3>
        <p class="number">${sum(window.HISTORY)}<span class="small muted"> cards on 27 days</span></p>
        ${bars(window.HISTORY, [], "Cards answered on each of the last 30 days")}
        <p class="axis small muted"><span>28 November</span><span>Today</span></p>
      </div>
      <div class="figure">
        <h3>Coming up</h3>
        <p class="number">21<span class="small muted"> cards tomorrow, ${sum(window.FORECAST.map(([, count]) => count))} in 7 days</span></p>
        ${bars(
          window.FORECAST.map(([, count]) => count),
          window.FORECAST.map(([day]) => day),
          "Cards due on each of the next 7 days",
        )}
      </div>
    </div>
  </section>`;
}

/** Without a source, the page shows how to get one and nothing else. */
function firstDay() {
  const ways = [
    [
      "agent",
      "Ask your agent",
      "Claude or another agent writes a course on any topic, straight into notablia.",
      "Connect an agent",
    ],
    ["file", "Add a file", "A learn.json that an agent wrote for you.", "Choose a file"],
    [
      "link",
      "Add an address",
      "A website that publishes its notes for notablia.",
      "Enter an address",
    ],
  ];
  return `<section class="first" aria-labelledby="first-title">
    <h1 id="first-title">What do you want to learn?</h1>
    <p class="muted">Start with a short course, or bring your own.</p>
    <ul class="ready">${window.READY.map(
      ({ title, kind: sort, about }) => `<li class="ready-course">
        <span class="source-icon course">${icon("course")}</span>
        <div><p class="small muted">${sort}</p><h2>${title}</h2><p>${about}</p></div>
        <button type="button" class="button primary" data-start>Add and start</button></li>`,
    ).join("")}</ul>
    <h2 class="quiet-title">Or bring your own</h2>
    <ul class="ways">${ways
      .map(
        ([name, title, text, action]) =>
          `<li class="figure">${icon(name)}<h3>${title}</h3><p class="small muted">${text}</p><button type="button" class="button">${action}</button></li>`,
      )
      .join("")}</ul>
  </section>`;
}

/** Starts the path one lesson before the next one, so the way so far stays in view. */
function showNextLesson() {
  const next = $(".lesson.next");
  if (next) $("#path").scrollLeft = Math.max(0, next.offsetLeft - $("#path").offsetLeft - 440);
}

function render() {
  const first = state === "first";
  $("#nav").hidden = first;
  $("#page").innerHTML = first
    ? firstDay()
    : `<section id="today" aria-labelledby="today-title">
        <div class="day"><h1 id="today-title">Today</h1><span class="muted">Sunday, 27 December</span></div>
        <div class="up-next">${cardsToday()}${nextLesson()}</div>
        ${state === "normal" ? waiting() : ""}
      </section>${lessons()}${library()}${progress()}`;
  showNextLesson();
}

// The panel over the page

const switchRow = (
  name,
  hint,
  on,
) => `<label class="setting"><span><strong>${name}</strong><span class="small muted">${hint}</span></span>
  <input type="checkbox" role="switch" ${on ? "checked" : ""}></label>`;
const stepRow = (
  name,
  hint,
  value,
) => `<div class="setting"><span><strong>${name}</strong><span class="small muted">${hint}</span></span>
  <span class="stepper"><button type="button" class="button icon-only" data-step="-1" aria-label="Less">−</button><output>${value}</output><button type="button" class="button icon-only" data-step="1" aria-label="More">+</button></span></div>`;

function sourcePanel(source) {
  const lessonList = source.lessons
    ? `<h3>Lessons</h3><ol class="lesson-list">${source.lessons
        .map(({ title }, at) => {
          const says = at < source.finished ? "Finished" : at === source.finished ? "Next" : "";
          return `<li class="${says.toLowerCase()}"><span>${title}</span><span class="small muted">${says}</span></li>`;
        })
        .join("")}</ol>`
    : "";
  const numbers = source.items
    ? `${share(source.items)}<p class="small muted">${source.items[0]} known, ${source.items[1]} learning, ${source.items[2]} not started</p>`
    : `<p class="small muted">${source.quotes} quotes</p>`;
  const main =
    source.lessons && source.finished < source.lessons.length
      ? `<button type="button" class="button primary" data-lesson="${source.finished}">Continue with lesson ${source.finished + 1}</button>`
      : "";
  return [
    source.title,
    `<p class="muted">${source.kind} · ${source.from}</p><p>${source.about}</p>${numbers}
    <div class="row">${main}<button type="button" class="button" data-find="${source.title}">Look through its items</button></div>
    ${lessonList}
    <h3>Settings of this source</h3>
    ${switchRow("Update automatically", "New versions are accepted without asking. Your progress is always kept.", false)}
    <div class="row"><button type="button" class="button">${source.paused ? "Resume" : "Pause"}</button><button type="button" class="button danger">Remove</button></div>`,
  ];
}

const PANELS = {
  add: () => [
    "Add something to learn",
    `<h3>Ready to start</h3><ul class="plain">${window.READY.map(
      ({ title, kind: sort, about }) =>
        `<li class="option"><span class="source-icon course">${icon("course")}</span><span><strong>${title}</strong><span class="small muted">${sort}. ${about}</span></span><button type="button" class="button">Add</button></li>`,
    ).join("")}</ul>
    <h3>Bring your own</h3><ul class="plain">
    <li class="option"><span class="source-icon notes">${icon("agent")}</span><span><strong>Ask your agent</strong><span class="small muted">It writes a course on any topic, straight into notablia.</span></span><button type="button" class="button">Connect</button></li>
    <li class="option"><span class="source-icon notes">${icon("file")}</span><span><strong>A file</strong><span class="small muted">A learn.json that an agent wrote for you.</span></span><button type="button" class="button">Choose</button></li>
    <li class="option"><span class="source-icon notes">${icon("link")}</span><span><strong>An address</strong><span class="small muted">A website that publishes its notes for notablia.</span></span><button type="button" class="button">Enter</button></li></ul>`,
  ],
  new: () => [
    "Kubernetes basics",
    `<p class="muted">Course · Written by your agent this morning</p><p>Eight short lessons on pods, services and deployments, with 31 items to remember.</p>
    <h3>Lessons</h3><ol class="lesson-list">${["What a cluster is", "Pods", "Deployments", "Services", "Settings and secrets", "Storage", "Health checks", "When things break"].map((title) => `<li><span>${title}</span></li>`).join("")}</ol>
    <div class="row"><button type="button" class="button primary">Add to your library</button><button type="button" class="button">Later</button><button type="button" class="button danger">Discard</button></div>`,
  ],
  changes: () => [
    "Changes in Technical notes",
    `<p class="muted">Your progress is kept.</p><ul class="plain changes">
    <li><span class="badge blue">New</span><strong>Circuit breaker</strong><p class="small muted">A concept, from your note on resilience</p></li>
    <li><span class="badge blue">New</span><strong>Show the last 100 lines of a pod's log</strong><p class="small muted">A command</p></li>
    <li><span class="badge">Changed</span><strong>OWASP Top 10 (2025)</strong><p class="small"><del>Insecure defaults</del></p><p class="small"><ins>Insecure defaults, or error messages that say too much</ins></p></li></ul>
    <div class="row"><button type="button" class="button primary">Update</button><button type="button" class="button">Later</button></div>`,
  ],
  settings: () => [
    "Settings",
    `<h3>Learning</h3>
    ${stepRow("New items per day", "New items you can start each day", 10)}
    ${stepRow("Quotes per day", "Quotes that come back each day", 3)}
    ${stepRow("Cards per session", "Cards before a session offers to keep going", 20)}
    <h3>Agents and repositories</h3>
    <ul class="plain"><li class="option"><span class="source-icon notes">${icon("agent")}</span><span><strong>Claude Code on my laptop</strong><span class="small muted">Last used today, expires 2 March</span></span><button type="button" class="button danger">Revoke</button></li></ul>
    <button type="button" class="button">Connect another</button>
    <h3>Your progress</h3>
    <p class="small muted">All your progress is saved to your account.</p>
    <button type="button" class="button">Download a copy</button>`,
  ],
};

function openPanel(name) {
  const source = byId(name);
  const [title, body] = source ? sourcePanel(source) : PANELS[name]();
  const panel = $("#panel");
  panel.innerHTML = `<div class="panel-head"><h2 id="panel-title">${title}</h2><button type="button" class="button icon-only" data-close aria-label="Close">${icon("close")}</button></div><div class="panel-body">${body}</div>`;
  if (!panel.open) panel.showModal();
  panel.scrollTop = 0;
}

// Search, over the page

let picked = 0;
function search() {
  const words = $("#search").value.trim().toLowerCase();
  const results = $("#results");
  results.hidden = !words;
  if (!words) return;
  const found = window.ITEMS.filter((item) =>
    `${item.title} ${item.source} ${item.kind} ${item.body.replace(/<[^>]*>/g, " ")}`
      .toLowerCase()
      .includes(words),
  );
  picked = Math.min(picked, Math.max(found.length - 1, 0));
  if (found.length === 0) {
    results.innerHTML = `<p class="nothing">Nothing found for “${$("#search").value.replace(/</g, "&lt;")}”.</p>`;
    return;
  }
  const item = found[picked];
  results.innerHTML = `<ul>${found
    .map(
      (one, at) =>
        `<li><button type="button" data-pick="${at}" ${at === picked ? 'aria-current="true"' : ""}><strong>${one.title}</strong><span class="small muted">${one.kind} · ${one.source}</span></button></li>`,
    )
    .join("")}</ul>
    <article><p class="small muted">${item.kind} · ${item.source}</p><h3>${item.title}</h3><div class="content">${item.body}</div><p class="small muted">${item.due}</p></article>`;
}

function closeOver() {
  $("#results").hidden = true;
  $("#menu").hidden = true;
  $("#account").setAttribute("aria-expanded", "false");
}

$("#menu").innerHTML = `<p><strong>Tim</strong><span class="small muted">you@example.com</span></p>
  <button type="button" data-open="settings">Settings</button>
  <button type="button" data-open="settings">Agents and repositories</button>
  <a href="https://docs.notablia.dev">Help</a>
  <button type="button">Sign out</button>`;

document.addEventListener("click", (event) => {
  const target = event.target.closest("button, a");
  if (!event.target.closest(".search, .menu-holder")) closeOver();
  if (event.target === $("#panel")) $("#panel").close();
  if (!target) return;
  const { open, close, find, pick, step, scroll, start, lesson } = target.dataset;
  if (target.dataset.kind) {
    kind = target.dataset.kind;
    $("#library").outerHTML = library();
    $(`[data-kind="${kind}"]`).focus();
  }
  if (target.dataset.course) {
    course = target.dataset.course;
    $("#lessons").outerHTML = lessons();
    showNextLesson();
    $(`[data-course="${course}"]`).focus();
  }
  if (open) {
    closeOver();
    openPanel(open);
  }
  if (close !== undefined) $("#panel").close();
  if (find) {
    $("#panel").close();
    $("#search").value = find;
    $("#search").focus();
    search();
  }
  if (pick) {
    picked = Number(pick);
    search();
  }
  if (step) {
    const output = $("output", target.parentElement);
    output.value = Math.max(0, Number(output.value) + Number(step));
  }
  if (scroll) $("#path").scrollBy({ left: Number(scroll) * 600 });
  if (start !== undefined) {
    states.value = "normal";
    state = "normal";
    render();
  }
  if (lesson) location.href = `session.html?lesson=${Number(lesson) + 1}`;
  if (target.id === "add") openPanel("add");
  if (target.id === "account") {
    const menu = $("#menu");
    menu.hidden = !menu.hidden;
    target.setAttribute("aria-expanded", String(!menu.hidden));
  }
});

$("#search").addEventListener("input", () => {
  picked = 0;
  search();
});
$("#search").addEventListener("focus", search);
document.addEventListener("keydown", (event) => {
  const typing = event.target.matches("input, select, textarea");
  if (event.key === "Escape") closeOver();
  if (event.key === "/" && !typing && !$("#panel").open) {
    event.preventDefault();
    $("#search").focus();
  }
  if (event.key === "Enter" && event.target === document.body && state === "normal") {
    location.href = "session.html";
  }
  if (event.target === $("#search") && ["ArrowDown", "ArrowUp"].includes(event.key)) {
    event.preventDefault();
    picked = Math.max(0, picked + (event.key === "ArrowDown" ? 1 : -1));
    search();
  }
});

// The bar at the top says which part of the page is in view.
addEventListener("scroll", () => {
  const sections = $$("#today, #library, #progress");
  const end = scrollY + innerHeight >= document.documentElement.scrollHeight - 4;
  const current = end
    ? sections.at(-1)
    : sections.findLast((section) => section.getBoundingClientRect().top < innerHeight / 3);
  for (const link of $$("#nav a")) {
    if (link.hash === `#${current?.id ?? "today"}`) link.setAttribute("aria-current", "true");
    else link.removeAttribute("aria-current");
  }
});

const states = control(
  "Day:",
  [
    ["normal", "A normal day"],
    ["done", "Everything done"],
    ["first", "The very first day"],
  ],
  (value) => {
    state = value;
    render();
    scrollTo(0, 0);
  },
);
control(
  "Theme:",
  [
    ["", "Device"],
    ["sunrise", "Sunrise"],
    ["midnight", "Midnight"],
  ],
  (value) => {
    if (value) document.documentElement.dataset.theme = value;
    else delete document.documentElement.dataset.theme;
  },
);
const wanted = new URLSearchParams(location.search);
if (wanted.get("theme")) document.documentElement.dataset.theme = wanted.get("theme");
if (wanted.get("day")) {
  state = wanted.get("day");
  states.value = state;
}
render();
