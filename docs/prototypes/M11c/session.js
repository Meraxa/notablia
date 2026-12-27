// The exercises of M11c with mocked items (docs/architecture/diagrams.md, DIA-1 to DIA-13).

const CARDS = {
  flow: {
    name: "fill in boxes",
    source: "Technical notes",
    title: "A request to a web application",
    type: "flow",
    boxes: ["Browser", "CDN", "Reverse proxy", "App server 1", "App server 2", "Database"],
    arrows: [
      { from: "Browser", to: "CDN", text: "HTTPS" },
      { from: "CDN", to: "Reverse proxy", text: "only what it doesn't have" },
      { from: "Reverse proxy", to: "App server 1" },
      { from: "Reverse proxy", to: "App server 2" },
      { from: "App server 1", to: "Database" },
      { from: "App server 2", to: "Database" },
    ],
    hide: ["CDN", "Reverse proxy", "Database"],
    start: [1, 0, 2],
    note: "The reverse proxy spreads the requests over the servers.",
  },
  sequence: {
    name: "fill in messages",
    source: "Technical notes",
    title: "TCP three-way handshake",
    type: "sequence",
    boxes: ["Client", "Server"],
    arrows: [
      { from: "Client", to: "Server", text: "SYN" },
      { from: "Server", to: "Client", text: "SYN-ACK" },
      { from: "Client", to: "Server", text: "ACK" },
    ],
    hide: ["SYN", "SYN-ACK", "ACK"],
    start: [2, 0, 1],
  },
  circle: {
    name: "a circle",
    source: "Technical notes",
    title: "The cycle of test-driven development",
    type: "flow",
    boxes: ["Red", "Green", "Refactor"],
    arrows: [
      { from: "Red", to: "Green", text: "write just enough code" },
      { from: "Green", to: "Refactor", text: "clean up" },
      { from: "Refactor", to: "Red", text: "write the next failing test" },
    ],
    hide: ["Red", "Green", "Refactor"],
    start: [1, 2, 0],
  },
  long: {
    name: "a long one, in parts",
    source: "Security",
    title: "Sign in with OAuth 2.0 (authorization code)",
    type: "sequence",
    boxes: ["Browser", "App", "Auth server", "API"],
    arrows: [
      { from: "Browser", to: "App", text: "Sign in" },
      { from: "App", to: "Browser", text: "Redirect to the auth server" },
      { from: "Browser", to: "Auth server", text: "Password and consent" },
      { from: "Auth server", to: "Browser", text: "Redirect with a code" },
      { from: "Browser", to: "App", text: "Code" },
      { from: "App", to: "Auth server", text: "Code and client secret" },
      { from: "Auth server", to: "App", text: "Access token" },
      { from: "App", to: "API", text: "Request with the token" },
    ],
    hide: ["Redirect with a code", "Code", "Code and client secret", "Access token"],
    part: "Part 2 of 2",
    start: [2, 0, 3, 1],
  },
  wide: {
    name: "the widest flow",
    source: "Technical notes",
    title: "What an event sets off",
    type: "flow",
    boxes: ["Order placed", "Message queue", "Payment", "Warehouse", "Shipping", "Archive"],
    arrows: [
      { from: "Order placed", to: "Message queue", text: "event" },
      { from: "Message queue", to: "Payment", text: "charge" },
      { from: "Message queue", to: "Warehouse", text: "pack" },
      { from: "Payment", to: "Shipping", text: "paid" },
      { from: "Warehouse", to: "Shipping", text: "packed" },
      { from: "Payment", to: "Message queue", text: "try again" },
      { from: "Message queue", to: "Archive", text: "every event" },
    ],
    hide: ["Message queue", "Payment", "Warehouse", "Shipping"],
    start: [3, 1, 0, 2],
  },
  flip: {
    name: "the first time",
    way: "flip",
    source: "Technical notes",
    title: "A request to a web application",
    note: "The reverse proxy spreads the requests over the servers.",
  },
};
CARDS.flip = { ...CARDS.flow, ...CARDS.flip };
const ORDER = Object.keys(CARDS);
const $ = (id) => document.getElementById(id);
let id = "flow";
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

/** The diagram with its note, and what went wrong marked (DIA-11). */
function whole(card, look) {
  const holder = element("div", "", { id: "whole" });
  const note = element("p", card.note ?? "", { class: "content" });
  const named = new Set();
  const nameOf = (text) => {
    if (!mistakes.has(text) || named.has(text)) return text;
    named.add(text);
    return `${text} (Wrong)`;
  };
  return {
    parts: card.note ? [holder, note] : [holder],
    draw: () => window.drawDiagram(holder, card, look, nameOf),
  };
}

/** EX-12: how it went, and the rating that follows from it. */
function finish(card) {
  const count = mistakes.size;
  const words = count === 0 ? "No mistakes" : count === 1 ? "1 mistake" : `${count} mistakes`;
  const outcome = element("p", words, { class: `outcome ${count === 0 ? "right" : "wrong"}` });
  $("ask").replaceChildren();
  const { parts, draw } = whole(card, (text) => (mistakes.has(text) ? "missed" : ""));
  turnOver(outcome, ...parts);
  draw();
  continueWith(count === 0 ? "4 days" : count === 1 ? "2 days" : "1 minute");
}

/** DIA-12: the number of a place that is still empty, or the label that is there. */
const nameIn = (card) => (text) =>
  card.hide.includes(text) && !done.includes(text) ? `place ${card.hide.indexOf(text) + 1}` : text;

/** DIA-12: the question for a marked place, with what leads to it and from it. */
function questionFor(card, label) {
  const nameOf = nameIn(card);
  const lines = card.arrows.flatMap(({ from, to, text }, at) => {
    if (text === label) return [`Arrow ${at + 1}, ${nameOf(from)} to ${nameOf(to)}.`];
    if (from !== label && to !== label) return [];
    return [`${nameOf(from)} to ${nameOf(to)}${text ? `: ${nameOf(text)}` : ""}.`];
  });
  return `What belongs in ${nameOf(label)}? ${lines.join(" ")}`;
}

/** DIA-8 to DIA-10 and DIA-13: one hidden label after the other. */
function filling(card, wrong = "") {
  if (done.length === card.hide.length) return finish(card);
  const right = card.hide[card.start[done.length]];
  const holder = element("div", "", { id: "drawing" });
  const look = (text) => {
    if (wrong && text === right) return "found";
    if (!card.hide.includes(text) || done.includes(text)) return "";
    return text === right ? "hidden current" : "hidden";
  };
  const goOn = () => {
    done.push(right);
    filling(card);
  };
  const question = element("p", "What belongs in the marked place?", { "aria-hidden": "true" });
  const spoken = element("p", questionFor(card, right), {
    class: "visually-hidden",
    id: "question",
  });
  const choices = element("div", "", {
    class: "choices chips",
    role: "group",
    "aria-labelledby": "question",
  });
  for (const option of [...card.hide].sort()) {
    if (done.includes(option)) continue;
    const choose = () => {
      if (option === right) {
        goOn();
        const following = card.hide[card.start[done.length]];
        return say(`Right. ${right}. ${following ? questionFor(card, following) : ""}`);
      }
      mistakes.add(right);
      say(`Not quite: ${right}`);
      filling(card, option);
    };
    const choice = button(option, choose);
    if (wrong) {
      choice.disabled = true;
      if (option === right) choice.className = "right-one";
      if (option === wrong) choice.className = "wrong-one";
    }
    choices.append(choice);
  }
  const status = element("p", `Not quite: ${right}`, { class: "outcome wrong" });
  const panel = element("div", "", { class: "stack panel" });
  panel.append(question, spoken, choices, ...(wrong ? [status] : []));
  $("ask").replaceChildren(
    ...(card.part ? [element("p", card.part, { class: "muted small" })] : []),
    holder,
    panel,
  );
  window.drawDiagram(
    holder,
    card,
    look,
    wrong ? (text) => (text === right ? right : nameIn(card)(text)) : nameIn(card),
  );
  holder.querySelector(".current, .found")?.scrollIntoView({ block: "nearest" });
  if (!wrong) {
    $("actions").replaceChildren();
    return choices.firstChild.focus({ preventScroll: true });
  }
  const go = button("Continue", goOn, "primary wide");
  $("actions").replaceChildren(go);
  go.focus({ preventScroll: true });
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
  $("front").replaceChildren(title(shown.title), element("div", "", { class: "stack", id: "ask" }));
  $("back").hidden = true;
  if (shown.way !== "flip") return filling(shown);
  const reveal = () => {
    const { parts, draw } = whole(shown);
    turnOver(...parts, element("a", "Open in source", { class: "small", href: "index.html" }));
    draw();
    askForRating();
  };
  const go = button("Show answer", reveal, "primary wide");
  $("actions").replaceChildren(go);
  go.focus();
}

const picker = window.proto.control(
  "Card:",
  ORDER.map((card) => [card, CARDS[card].name]),
  "flow",
  show,
);
const asked = new URLSearchParams(location.search).get("card");
show(Object.hasOwn(CARDS, asked ?? "") ? asked : "flow");
