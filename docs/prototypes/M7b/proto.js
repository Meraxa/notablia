// Prototype controls and mocked data shared by every M7b screen. The real app has none of this.

// Two courses: the sample feed as a short course, and an agent-written course on Hokusai.
const courses = {
  how: {
    title: "How notablia works",
    items: 23,
    lessons: [
      { title: "Why things come back" },
      { title: "How a card comes back" },
      { title: "Your day with notablia" },
      { title: "Where your items come from" },
    ],
  },
  hokusai: {
    title: "Hokusai",
    items: 41,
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
  },
};

// The steps of the lessons the prototype can show. Others show one mocked text step.
const flip = (term, body, interval) => ({
  type: "practice",
  kind: "concept",
  term,
  body,
  interval,
});
const steps = {
  "how-1": [
    {
      type: "text",
      body: "<p>notablia brings back what you learn <strong>just before you would forget it</strong>.</p><p>Each time you remember, the next review moves further away: days, then weeks, then months.</p>",
    },
    flip(
      "Spaced repetition",
      "<p>Reviewing something <strong>just before you would forget it</strong>, at intervals that grow each time you remember it.</p>",
      ["1 min", "6 min", "10 min", "2 mo"],
    ),
    {
      type: "text",
      body: "<p>What makes a memory last is the effort of <strong>recalling</strong> it.</p><p>So in each exercise, try to answer before you turn the card over.</p>",
    },
    flip(
      "Retrieval practice",
      "<p>Recalling an answer from memory instead of rereading it.</p><p>The effort of recalling is what makes a memory last.</p>",
      ["1 min", "6 min", "10 min", "2 mo"],
    ),
    {
      type: "text",
      body: "<p>The idea is old. Hermann Ebbinghaus, who measured forgetting on himself in the 1880s, already wrote:</p>",
    },
    {
      type: "practice",
      kind: "quote",
      text: "…<em>with any considerable number of repetitions</em> a suitable distribution of them over a space of time is decidedly more advantageous than the massing of them at a single time.",
      by: "Hermann Ebbinghaus, Memory: A Contribution to Experimental Psychology",
    },
  ],
  "how-2": [
    {
      type: "text",
      body: "<p>After you turn a card over, you <strong>rate</strong> how well you remembered it. The rating decides when the card comes back.</p>",
    },
    flip(
      "The four ratings",
      "<ul><li><strong>Again</strong>: you forgot</li><li><strong>Hard</strong>: you remembered with real effort</li><li><strong>Good</strong>: you remembered after a moment's thought</li><li><strong>Easy</strong>: you knew it at once</li></ul>",
      ["1 min", "6 min", "10 min", "2 mo"],
    ),
    {
      type: "text",
      body: "<p>notablia turns your ratings into the next review with an algorithm called FSRS.</p>",
    },
    flip(
      "FSRS",
      "<p>The <em>Free Spaced Repetition Scheduler</em>: the algorithm notablia uses to estimate how long you will remember each card, and to schedule its next review just before that.</p>",
      ["1 min", "6 min", "10 min", "2 mo"],
    ),
  ],
  "hokusai-3": [
    {
      type: "text",
      body: "<p>Hokusai changed his artist's name <strong>more than thirty times</strong>, often when he began a new period of his work.</p>",
    },
    flip(
      "Hokusai's names",
      "<p>He used more than thirty artist's names. A late one, <em>Gakyō Rōjin Manji</em>, means <strong>“old man mad about painting”</strong>.</p>",
      ["1 min", "6 min", "10 min", "2 mo"],
    ),
  ],
  "hokusai-5": [
    {
      type: "text",
      body: "<p>Around 1830, when he was about seventy, Hokusai began a series of woodblock prints of <strong>Mount Fuji</strong>, seen from many places and in every season.</p>",
    },
    flip(
      "Thirty-six Views of Mount Fuji",
      "<p>A series of woodblock prints by Hokusai, published from around <strong>1830 to 1832</strong>, that show Mount Fuji from different places and seasons.</p>",
      ["1 min", "6 min", "10 min", "2 mo"],
    ),
    {
      type: "text",
      body: "<p>The best known of them shows a huge wave about to break over three boats, with Fuji small in the distance.</p>",
    },
    flip(
      "The Great Wave off Kanagawa",
      "<p>Hokusai's best-known print, from <em>Thirty-six Views of Mount Fuji</em>: a huge wave about to break over <strong>three boats</strong>, with Mount Fuji small in the distance.</p>",
      ["1 min", "6 min", "10 min", "2 mo"],
    ),
  ],
};
const stepsOf = (course, number) =>
  steps[`${course}-${number}`] ?? [
    {
      type: "text",
      body: "<p>Mocked: this lesson's steps aren't part of the prototype. Lesson 1 and 2 of <em>How notablia works</em> and lesson 3 and 5 of <em>Hokusai</em> are.</p>",
    },
  ];

// The prototype's state, kept while the tab is open, so screens agree with each other.
const proto = (() => {
  const KEY = "proto-m7b";
  const initial = () => ({
    finished: { how: [], hokusai: [1, 2, 3, 4] },
    updated: { hokusai: [3] },
    last: "hokusai",
    budgetUsed: false,
    noCards: false,
    paused: false,
  });
  let state;
  try {
    state = { ...initial(), ...JSON.parse(sessionStorage.getItem(KEY) ?? "{}") };
  } catch {
    state = initial();
  }
  const save = () => sessionStorage.setItem(KEY, JSON.stringify(state));
  return {
    courses,
    stepsOf,
    get: () => state,
    set(change) {
      state = { ...state, ...change };
      save();
    },
    reset() {
      state = initial();
      sessionStorage.removeItem(KEY);
    },
    // CRS-2: the next lesson is the first one that isn't finished.
    next(course) {
      const done = state.finished[course];
      const index = courses[course].lessons.findIndex((_, i) => !done.includes(i + 1));
      return index === -1 ? null : index + 1;
    },
    stateOf(course, number) {
      if (state.finished[course].includes(number)) {
        return state.updated[course]?.includes(number) ? "Updated" : "Finished";
      }
      return this.next(course) === number ? "Next" : "Locked";
    },
    finish(course, number) {
      if (!state.finished[course].includes(number)) state.finished[course].push(number);
      state.last = course;
      save();
    },
    readAgain(course, number) {
      state.updated[course] = (state.updated[course] ?? []).filter((n) => n !== number);
      save();
    },
  };
})();

(() => {
  const bar = document.querySelector(".proto");
  if (!bar) return;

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

  for (const [key, text] of [
    ["budgetUsed", "New items used up"],
    ["noCards", "No cards left"],
    ["paused", "Hokusai paused"],
  ]) {
    const control = document.createElement("label");
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = proto.get()[key];
    box.addEventListener("change", () => {
      proto.set({ [key]: box.checked });
      location.reload();
    });
    control.append(box, ` ${text}`);
    bar.append(control);
  }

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
