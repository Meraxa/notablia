// The exercises of M11b with mocked items (docs/architecture/exercises.md, EX-1 to EX-13).

const OWASP = [
  ["Broken Access Control", "Users reach data or functions they have no permission for"],
  [
    "Security Misconfiguration",
    "Insecure defaults, incomplete setups, or error messages that say too much",
  ],
  ["Software Supply Chain Failures", "Vulnerable or manipulated dependencies"],
  ["Cryptographic Failures", "Sensitive data is encrypted weakly, or not at all"],
  ["Injection", "Untrusted input is run as part of a command or a query"],
  ["Insecure Design", "The architecture lacks a control that no code can add later"],
  ["Authentication Failures", "Weak sign-in and sessions"],
  ["Software or Data Integrity Failures", "Updates and data are trusted without a check"],
  ["Security Logging and Alerting Failures", "Nobody notices an attack"],
  ["Mishandling of Exceptional Conditions", "Errors leave the system open or reveal details"],
];
const CARDS = {
  command: {
    name: "type a command",
    way: "type",
    source: "git",
    front: "Undo the last commit, but keep its changes staged",
    label: "Type the command",
    answer: "git reset --soft HEAD~1",
    accept: ["git reset --soft HEAD^"],
    code: true,
    note: "HEAD~1 is the commit before the last one.",
  },
  concept: {
    name: "name a concept",
    way: "type",
    source: "Technical notes",
    front:
      "… is a framework for calling functions on another computer as if they were local. It sends compact binary messages over HTTP/2.",
    label: "What is it called?",
    answer: "gRPC",
    accept: ["google remote procedure call"],
    note: "gRPC is a framework for calling functions on another computer as if they were local. It sends compact binary messages over HTTP/2.",
    text: true,
  },
  order: {
    name: "put in order",
    way: "order",
    source: "Security",
    front: "OWASP Top 10 (2025)",
    ask: "Which one comes first?",
    entries: OWASP,
    from: 5,
    start: [2, 0, 4, 1, 3],
    ordered: true,
  },
  match: {
    name: "match a list",
    way: "match",
    source: "Security",
    front: "OWASP Top 10 (2025)",
    ask: "Which one is this?",
    entries: OWASP,
    from: 0,
    start: [3, 0, 4, 2, 1],
    ordered: true,
  },
  comparison: {
    name: "compare",
    way: "match",
    source: "Domain-driven design",
    front: "Entity or value object?",
    ask: "Which one is this true for?",
    sides: ["Entity", "Value object"],
    entries: [
      ["Entity", "Two with the same attributes are still different"],
      ["Value object", "Can't be changed once it is created"],
      ["Entity", "An order in a shop"],
      ["Value object", "A date range"],
      ["Entity", "Is tracked over a long time"],
      ["Value object", "Belongs to something else and goes with it"],
    ],
    from: 0,
    start: [1, 0, 3, 4, 5, 2],
  },
  flip: {
    name: "a list the first time",
    way: "flip",
    source: "Security",
    front: "OWASP Top 10 (2025)",
    entries: OWASP,
    ordered: true,
  },
};
const ORDER = Object.keys(CARDS);
/** How many entries or statements are asked at once (EX-9). */
const PART = { order: 5, match: 5, comparison: 6 };
const $ = (id) => document.getElementById(id);
let id = "command";
let done = [];
let mistakes = new Set();

function element(tag, text, attributes = {}) {
  const made = document.createElement(tag);
  made.textContent = text;
  for (const [name, value] of Object.entries(attributes)) made.setAttribute(name, value);
  return made;
}

function button(text, apply, className = "") {
  const made = element("button", text, { type: "button", class: className });
  made.addEventListener("click", apply);
  return made;
}

const title = (text) => element("h1", text, { class: "term" });
const next = () => show(ORDER[(ORDER.indexOf(id) + 1) % ORDER.length]);

/** EX-13: what screen readers hear after each answer. */
const say = (text) => {
  $("status").textContent = text;
};

function turnOver(...parts) {
  $("back").hidden = false;
  $("back").replaceChildren(...parts);
}

function continueWith(comesBack) {
  const line = element("p", `Comes back in ${comesBack}.`, { class: "muted small centered" });
  const go = button("Continue", next, "primary wide");
  $("actions").replaceChildren(line, go);
  go.focus();
}

function askForRating() {
  const ratings = element("div", "", { class: "ratings" });
  for (const [name, interval] of [
    ["Again", "1 min"],
    ["Hard", "2 d"],
    ["Good", "4 d"],
    ["Easy", "9 d"],
  ]) {
    const rate = button(`${name} `, next);
    rate.append(element("small", interval));
    ratings.append(rate);
  }
  $("actions").replaceChildren(ratings);
  ratings.children[2].focus();
}

/** A list or a comparison, whole or only the part that was asked, with its mistakes (EX-12). */
function whole(card, from = 0, to = card.entries.length) {
  const part = card.entries.slice(from, to).map(([text, more], at) => ({
    text,
    more,
    wrong: mistakes.has(from + at),
  }));
  const mark = (parent, wrong) => {
    if (!wrong) return;
    parent.append(
      element("span", " ✗", { class: "outcome-mark", "aria-hidden": "true" }),
      element("span", " Wrong", { class: "visually-hidden" }),
    );
  };
  if (card.sides) {
    const box = element("div", "", { class: "sides" });
    for (const side of card.sides) {
      const list = element("ul", "", { class: "entries" });
      for (const { text, more, wrong } of part) {
        if (text !== side) continue;
        const entry = element("li", more);
        mark(entry, wrong);
        list.append(entry);
      }
      const column = element("div", "");
      column.append(element("p", side, { class: "asked" }), list);
      box.append(column);
    }
    return box;
  }
  const list = element(card.ordered ? "ol" : "ul", "", { class: "entries", start: from + 1 });
  for (const { text, more, wrong } of part) {
    const entry = element("li", "");
    entry.append(element("span", text, { class: "asked" }));
    mark(entry, wrong);
    entry.append(element("br", ""), element("span", more, { class: "detail small" }));
    list.append(entry);
  }
  return list;
}

/** EX-12: how it went, and the rating that follows from it. */
function finish(card) {
  const count = mistakes.size;
  const words = count === 0 ? "No mistakes" : count === 1 ? "1 mistake" : `${count} mistakes`;
  const outcome = element("p", words, { class: `outcome ${count === 0 ? "right" : "wrong"}` });
  $("ask").replaceChildren();
  turnOver(outcome, whole(card, card.from, card.from + PART[id]));
  continueWith(count === 0 ? "4 days" : count === 1 ? "2 days" : "1 minute");
}

/** EX-6 and EX-7, roughly. */
function prepare(text, code) {
  const plain = text.trim().replace(/^\$ /, "").replace(/\s+/g, " ").replace(/'/g, '"');
  return code ? plain : plain.toLowerCase().replace(/[^a-z0-9 ]/g, "");
}

function typing(card) {
  const box = element("div", "");
  const attributes = { type: "text", id: "typed", autocomplete: "off", autocapitalize: "off" };
  const field = element("input", "", { ...attributes, spellcheck: "false" });
  if (card.code) field.className = "code";
  box.append(element("label", card.label, { for: "typed" }), field);
  $("ask").replaceChildren(box);
  const answer = () => {
    const shown = card.text
      ? title(card.answer)
      : element("p", card.answer, { class: "code asked" });
    return [shown, element("p", card.note, { class: "content" })];
  };
  const check = () => {
    const typed = field.value;
    if (!typed.trim()) return;
    $("ask").replaceChildren();
    const right = [card.answer, ...card.accept].some(
      (one) => prepare(one, card.code) === prepare(typed, card.code),
    );
    if (right) {
      turnOver(element("p", "Right", { class: "outcome right" }), ...answer());
      return continueWith("4 days");
    }
    const said = element("p", "You typed: ", { class: "muted" });
    said.append(element("span", typed, card.code ? { class: "code" } : {}));
    turnOver(
      said,
      ...answer(),
      element("p", "Is it the same? Rate yourself.", { class: "muted small" }),
    );
    askForRating();
  };
  field.addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    // Otherwise the same key press would select what gets the focus next.
    event.preventDefault();
    check();
  });
  const go = button("Check", check, "primary");
  go.disabled = true;
  field.addEventListener("input", () => {
    go.disabled = !field.value.trim();
  });
  const row = element("div", "", { class: "actions" });
  const giveUp = () => {
    $("ask").replaceChildren();
    turnOver(...answer());
    continueWith("1 minute");
  };
  row.append(button("I don't know", giveUp), go);
  $("actions").replaceChildren(row);
  field.focus();
}

/** EX-9: which part of a longer list or comparison is asked. */
function partOf(card) {
  const size = PART[id];
  const all = card.entries.length;
  if (all <= size) return "";
  if (card.ordered) return `Places ${card.from + 1} to ${card.from + size} of ${all}`;
  return `Part ${card.from / size + 1} of ${Math.ceil(all / size)}`;
}

/** EX-10: the entries of the part, selected one after another. */
function ordering(card, message = "") {
  const part = PART.order;
  const list = element("ol", "", { class: "entries", start: card.from + 1 });
  for (const index of done) list.append(element("li", card.entries[index][0], { class: "asked" }));
  const choices = element("div", "", { class: "choices" });
  for (const offset of card.start) {
    const index = card.from + offset;
    if (done.includes(index)) continue;
    const choose = () => {
      if (index === card.from + done.length) {
        done.push(index);
        say(`Right. ${card.entries[index][0]} has place ${index + 1}.`);
        return done.length === part ? finish(card) : ordering(card);
      }
      mistakes.add(card.from + done.length);
      ordering(card, "Not yet. Something else comes before it.");
    };
    choices.append(button(card.entries[index][0], choose));
  }
  if (message) say(message);
  const status = element("p", message, { class: "note small" });
  status.hidden = !message;
  const asked = done.length === 0 ? card.ask : "Which one comes next?";
  $("ask").replaceChildren(
    element("p", partOf(card), { class: "muted small" }),
    ...(done.length ? [list] : []),
    element("p", asked),
    status,
    choices,
  );
  $("actions").replaceChildren();
  choices.firstChild?.focus();
}

/** EX-11: one detail or statement at a time. */
function matching(card) {
  const part = Math.min(PART[id], card.entries.length);
  if (done.length === part) return finish(card);
  const index = card.from + card.start[done.length];
  const [right, text] = card.entries[index];
  const options =
    card.sides ?? card.entries.slice(card.from, card.from + part).map(([entry]) => entry);
  const choices = element("div", "", { class: "choices" });
  for (const option of options) {
    const choose = () => {
      if (option === right) {
        done.push(index);
        const following = card.entries[card.from + card.start[done.length]]?.[1];
        say(done.length < part ? `Right. ${following}` : "Right");
        return matching(card);
      }
      mistakes.add(index);
      say(`Not quite: ${right}`);
      for (const other of choices.children) {
        other.disabled = true;
        if (other.textContent === right) other.className = "right-one";
        if (other.textContent === option) other.className = "wrong-one";
      }
      status.hidden = false;
      const go = button(
        "Continue",
        () => {
          done.push(index);
          matching(card);
        },
        "primary wide",
      );
      $("actions").replaceChildren(go);
      go.focus();
    };
    choices.append(button(option, choose));
  }
  const status = element("p", `Not quite: ${right}`, { class: "outcome wrong" });
  status.hidden = true;
  $("ask").replaceChildren(
    element("p", [partOf(card), `${done.length + 1} of ${part}`].filter(Boolean).join(" · "), {
      class: "muted small",
    }),
    element("p", text, { class: "content asked" }),
    element("p", card.ask, { class: "muted" }),
    choices,
    status,
  );
  $("actions").replaceChildren();
  choices.firstChild.focus();
}

function show(card) {
  id = card;
  done = [];
  mistakes = new Set();
  picker.value = card;
  const shown = CARDS[card];
  $("source").textContent = shown.source;
  $("direction").textContent = "";
  $("left").textContent = `${ORDER.length - ORDER.indexOf(card)} left`;
  const front = shown.text ? element("p", shown.front, { class: "content" }) : title(shown.front);
  $("front").replaceChildren(front, element("div", "", { class: "stack", id: "ask" }));
  $("back").hidden = true;
  if (shown.way === "type") return typing(shown);
  if (shown.way === "order") return ordering(shown);
  if (shown.way === "match") return matching(shown);
  const reveal = () => {
    const link = element("a", "Open in source", { class: "small", href: "index.html" });
    turnOver(whole(shown), link);
    askForRating();
  };
  const go = button("Show answer", reveal, "primary wide");
  $("actions").replaceChildren(go);
  go.focus();
}

const picker = window.proto.control(
  "Card:",
  ORDER.map((card) => [card, CARDS[card].name]),
  "command",
  show,
);
const asked = new URLSearchParams(location.search).get("card");
show(Object.hasOwn(CARDS, asked ?? "") ? asked : "command");
