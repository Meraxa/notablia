// Mocked data of the prototype. Numbers add up: 12 to review, 10 new, 3 quotes.

const LESSONS = [
  ["A boy from Edo", "Life"],
  ["Learning to carve", "Life"],
  ["The Great Wave", "Works"],
  ["Thirty-six views", "Works"],
  ["How a print is made", "Technique"],
  ["Blue from Berlin", "Technique"],
  ["Sketches for everyone", "Works"],
  ["Thirty names", "Life"],
  ["Old man, mad about painting", "Life"],
  ["Ghosts", "Works"],
  ["What Europe saw", "Influence"],
  ["Hokusai today", "Influence"],
];

window.SOURCES = [
  {
    id: "hokusai",
    kind: "Course",
    icon: "course",
    title: "Hokusai's life and work",
    from: "Written by your agent",
    lessons: LESSONS.map(([title, unit]) => ({ title, unit })),
    finished: 2,
    items: [6, 9, 33],
    today: 2,
    about:
      "Twelve short lessons on the printmaker: his life, his best-known works and how they were made.",
  },
  {
    id: "vocabulary",
    kind: "Vocabulary",
    icon: "words",
    title: "English vocabulary",
    from: "Uploaded by your repository",
    items: [412, 96, 732],
    today: 13,
    about: "English words and phrases with their German translations, sounds and pictures.",
  },
  {
    id: "notes",
    kind: "Notes",
    icon: "notes",
    title: "Technical notes",
    from: "Written by your agent",
    items: [41, 18, 27],
    today: 7,
    update: "3 changes",
    about: "Security, networking and git, from your own notes.",
  },
  {
    id: "books",
    kind: "Quotes",
    icon: "quotes",
    title: "Book notes",
    from: "From a file",
    quotes: 212,
    today: 3,
    about: "Passages worth meeting again. Three come back each day.",
  },
  {
    id: "learning",
    kind: "Course",
    icon: "course",
    title: "Learning science basics",
    from: "By notablia",
    lessons: ["Forgetting", "Testing yourself", "Spacing", "Mixing topics"].map((title) => ({
      title,
      unit: "Learning",
    })),
    finished: 4,
    items: [19, 3, 0],
    today: 0,
    about: "How memory works, and which ways of studying make learning last.",
  },
];

window.READY = [
  {
    title: "How notablia works",
    kind: "Course · 4 lessons",
    about: "Spaced repetition, ratings, sessions and sources.",
  },
  {
    title: "Learning science basics",
    kind: "Course · 4 lessons",
    about: "Which ways of studying make learning last.",
  },
];

/** What Search finds. */
window.ITEMS = [
  {
    title: "Undo the last commit, but keep its changes staged",
    source: "Technical notes",
    kind: "Command",
    due: "Next review in 4 days",
    body: "<p class='code'>git reset --soft HEAD~1</p><p><span class='code'>HEAD~1</span> is the commit before the last one.</p>",
  },
  {
    title: "git: undo things",
    source: "Technical notes",
    kind: "For reference",
    due: "Never in a session",
    body: "<table><tr><th>Command</th><th>Does</th></tr><tr><td class='code'>git restore &lt;file&gt;</td><td>Discard changes in a file</td></tr><tr><td class='code'>git revert &lt;commit&gt;</td><td>Undo a pushed commit with a new one</td></tr><tr><td class='code'>git commit --amend</td><td>Change the last commit</td></tr></table>",
  },
  {
    title: "OWASP Top 10 (2025)",
    source: "Technical notes",
    kind: "List",
    due: "Next review tomorrow",
    body: "<ol><li>Broken Access Control</li><li>Security Misconfiguration</li><li>Software Supply Chain Failures</li><li>Cryptographic Failures</li><li>Injection</li></ol><p class='muted'>and 5 more</p>",
  },
  {
    title: "gRPC",
    source: "Technical notes",
    kind: "Concept",
    due: "Next review in 9 days",
    body: "<p><strong>gRPC</strong> is a framework for calling functions on another computer as if they were local. It sends compact binary messages over HTTP/2.</p>",
  },
  {
    title: "thorough",
    source: "English vocabulary",
    kind: "Word",
    due: "Next review today",
    body: "<p><strong>gründlich</strong></p><p>He gave the draft a <strong>thorough</strong> read.</p>",
  },
  {
    title: "board game",
    source: "English vocabulary",
    kind: "Word",
    due: "Next review in 12 days",
    body: "<p><strong>Brettspiel</strong></p><p>Do you know this <strong>board game</strong>?</p>",
  },
  {
    title: "The Great Wave off Kanagawa",
    source: "Hokusai's life and work",
    kind: "Concept",
    due: "Comes with lesson 3",
    body: "<img src='great-wave.svg' alt='A huge wave towers over a boat, with Mount Fuji small in the distance'><p>Hokusai's best-known print, from the series <em>Thirty-Six Views of Mount Fuji</em>.</p>",
  },
  {
    title: "The Principles of Psychology",
    source: "Book notes",
    kind: "Quote",
    due: "Last seen 8 days ago",
    body: "<blockquote>The art of being wise is the art of knowing what to overlook.</blockquote><p class='muted'>William James</p>",
  },
];

window.HISTORY = [
  18, 22, 0, 31, 27, 25, 34, 29, 12, 0, 38, 33, 30, 26, 41, 28, 24, 36, 32, 19, 27, 35, 44, 30, 22,
  0, 37, 31, 28, 16,
];
window.FORECAST = [
  ["Mon", 21],
  ["Tue", 26],
  ["Wed", 18],
  ["Thu", 31],
  ["Fri", 17],
  ["Sat", 14],
  ["Sun", 23],
];
