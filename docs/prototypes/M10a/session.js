// The M10a session with mocked words (docs/architecture/vocabulary.md, VOC-8 to VOC-12).

const CARDS = {
  flip: {
    name: "a new word",
    typed: false,
    front: { text: "thorough", lang: "en" },
    back: { text: "gründlich", lang: "de" },
    example: ["He gave the draft a thorough read.", "Er hat den Entwurf gründlich gelesen."],
    note: "Say it like “THUH-ruh”. Not to be confused with “through”.",
    intervals: ["1 min", "6 min", "10 min", "2 mo"],
  },
  type: {
    name: "type a word",
    typed: true,
    front: { text: "Brettspiel", lang: "de" },
    back: { text: "board game", lang: "en" },
    example: ["Do you know this board game?", "Kennst du dieses Brettspiel?"],
    next: "4 days",
  },
  accept: {
    name: "two spellings",
    typed: true,
    front: { text: "Farbe", lang: "de" },
    back: { text: "colour", lang: "en" },
    accept: ["color"],
    note: "“Color” in American English.",
    next: "12 days",
  },
  other: {
    name: "several words fit",
    typed: true,
    front: { text: "Fehler", lang: "de" },
    back: { text: "mistake", lang: "en" },
    others: ["fault"],
    example: ["Everybody makes a mistake now and then.", "Jeder macht mal einen Fehler."],
    next: "6 days",
  },
  sentence: {
    name: "a sentence",
    typed: false,
    front: { text: "Schön dich kennenzulernen.", lang: "de" },
    back: { text: "Nice to meet you.", lang: "en" },
    intervals: ["10 min", "5 d", "9 d", "16 d"],
  },
};
const LANGUAGES = { en: "English", de: "German" };
const ORDER = Object.keys(CARDS);

const $ = (id) => document.getElementById(id);
const icon = (path) =>
  `<svg class="outcome-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;

// VOC-10: what a typed answer and the word are compared as.
function prepare(text) {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/^(to|an?|the) /, "");
}
const matches = (typed, words) => words.some((word) => prepare(word) === prepare(typed));

let id = "flip";

function element(tag, text, attributes = {}) {
  const made = document.createElement(tag);
  made.textContent = text;
  for (const [name, value] of Object.entries(attributes)) made.setAttribute(name, value);
  return made;
}

function turnOver(outcome) {
  const card = CARDS[id];
  const back = $("back");
  back.replaceChildren();
  // Giving up shows the word without a verdict.
  if (outcome && (outcome.typed || outcome.rating === "Good")) {
    const right = outcome.rating === "Good";
    const line = element("p", "", { class: `outcome ${right ? "right" : "wrong"}` });
    line.innerHTML = `${icon(right ? '<path d="M20 6 9 17l-5-5"/>' : '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>')}<span>${right ? "Right" : "Not quite"}</span>`;
    back.append(line);
    if (!right) {
      back.append(element("p", `You typed: ${outcome.typed}`, { class: "muted" }));
    }
  }
  back.append(element("p", card.back.text, { class: "term", lang: card.back.lang }));
  if (card.example) {
    const example = element("div", "", { class: "content example" });
    example.append(element("p", card.example[0], { lang: "en" }));
    example.append(element("p", card.example[1], { lang: "de" }));
    back.append(example);
  }
  if (card.note) back.append(element("p", card.note, { class: "content" }));
  $("typing").hidden = true;
  back.hidden = false;
}

function button(text, apply, className = "") {
  const made = element("button", text, { type: "button", class: className });
  made.addEventListener("click", apply);
  return made;
}

function row(...buttons) {
  const made = element("div", "", { class: "actions" });
  made.append(...buttons);
  return made;
}

const next = () => show(ORDER[(ORDER.indexOf(id) + 1) % ORDER.length]);

function rated(outcome) {
  turnOver(outcome);
  const comesBack = outcome.rating === "Good" ? CARDS[id].next : "1 minute";
  const line = element("p", `Comes back in ${comesBack}.`, { class: "muted small" });
  line.style.cssText = "text-align: center; margin-bottom: 0.5rem";
  const go = button("Continue", next, "primary wide");
  $("actions").replaceChildren(line, go);
  go.focus();
}

function check() {
  const card = CARDS[id];
  const typed = $("answer").value.trim();
  if (!prepare(typed)) return;
  if (matches(typed, [card.back.text, ...(card.accept ?? [])])) return rated({ rating: "Good" });
  if (matches(typed, card.others ?? [])) {
    // VOC-12: nothing is rated.
    $("other").textContent =
      `“${typed}” is right too, but another word is asked here. It starts with ${card.back.text[0]}.`;
    $("other").hidden = false;
    $("answer").value = "";
    $("answer").dispatchEvent(new Event("input"));
    $("answer").focus();
    return;
  }
  rated({ rating: "Again", typed });
}

function show(card) {
  id = card;
  picker.value = card;
  const { front, back, typed, intervals } = CARDS[card];
  $("left").textContent = `${ORDER.length - ORDER.indexOf(card)} left`;
  $("direction").textContent = `${LANGUAGES[front.lang]} to ${LANGUAGES[back.lang]}`;
  $("front").textContent = front.text;
  $("front").lang = front.lang;
  $("back").hidden = true;
  $("other").hidden = true;
  $("typing").hidden = !typed;
  if (typed) {
    $("answer-label").textContent = `Type it in ${LANGUAGES[back.lang]}`;
    $("answer").lang = back.lang;
    $("answer").value = "";
    const go = button("Check", check, "primary");
    go.disabled = true;
    $("answer").oninput = () => {
      go.disabled = !prepare($("answer").value);
    };
    $("actions").replaceChildren(
      row(
        button("I don't know", () => rated({ rating: "Again" })),
        go,
      ),
    );
    $("answer").focus();
    return;
  }
  const reveal = button(
    "Show answer",
    () => {
      turnOver();
      const ratings = element("div", "", { class: "ratings" });
      ["Again", "Hard", "Good", "Easy"].forEach((name, index) => {
        const rate = button(`${name} `, next);
        rate.append(element("small", intervals[index]));
        ratings.append(rate);
      });
      $("actions").replaceChildren(ratings);
      ratings.children[2].focus();
    },
    "primary wide",
  );
  $("actions").replaceChildren(reveal);
  reveal.focus();
}

$("form").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!$("typing").hidden) check();
});

const asked = new URLSearchParams(location.search).get("card");
const picker = window.proto.control(
  "Card:",
  ORDER.map((card) => [card, CARDS[card].name]),
  "flip",
  show,
);
show(Object.hasOwn(CARDS, asked ?? "") ? asked : "flip");
