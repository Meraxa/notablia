// Cards with pictures and mocked content (docs/architecture/vocabulary.md, VOC-29 and VOC-30).

const CARDS = {
  produce: {
    name: "German to English",
    word: "board game",
    translation: "Brettspiel",
    picture: "board-game",
    example: ["Do you know this board game?", "Kennst du dieses Brettspiel?"],
  },
  understand: {
    name: "English to German",
    word: "lighthouse",
    translation: "Leuchtturm",
    picture: "lighthouse",
    example: ["The lighthouse guides the ships.", "Der Leuchtturm leitet die Schiffe."],
  },
  type: {
    name: "type the word",
    word: "umbrella",
    translation: "Regenschirm",
    picture: "umbrella",
    example: ["Take an umbrella with you.", "Nimm einen Regenschirm mit."],
  },
  listen: {
    name: "listen",
    word: "kettle",
    translation: "Wasserkocher",
    picture: "kettle",
    example: ["Put the kettle on.", "Mach den Wasserkocher an."],
  },
  concept: {
    name: "a concept",
    term: "The Great Wave off Kanagawa",
    body: "Hokusai's best-known print, from the series Thirty-Six Views of Mount Fuji.",
    picture: "great-wave",
    alt: "A huge wave with claws of foam towers over a boat, with Mount Fuji small in the distance.",
  },
};
const ORDER = Object.keys(CARDS);
const $ = (id) => document.getElementById(id);
let id = "produce";
/** Whether the shown card is turned over, and what was typed on a typing card. */
let turned = false;
let typed = "";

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

function play() {
  speechSynthesis.cancel();
  const sound = new SpeechSynthesisUtterance(CARDS[id].word);
  sound.lang = "en-US";
  speechSynthesis.speak(sound);
}

const english = (tag) => element(tag, CARDS[id].word, { class: "term", lang: "en" });
const german = (tag) => element(tag, CARDS[id].translation, { class: "term", lang: "de" });
const picture = (size = "") => window.pictures.show(CARDS[id].picture, CARDS[id].alt, size);

function example() {
  const made = element("div", "", { class: "content example" });
  made.append(
    element("p", CARDS[id].example[0], { lang: "en" }),
    element("p", CARDS[id].example[1], { lang: "de" }),
  );
  return made;
}

function front() {
  if (id === "concept") return [element("h1", CARDS[id].term, { class: "term" })];
  if (id === "understand") return [english("h1")];
  if (id === "listen") return [turned ? english("h1") : button("Play", play, "wide")];
  if (id === "produce" || turned) return [...picture(), german("h1")];
  const label = element("label", "Type it in English", { for: "typed" });
  const field = element("input", "", {
    type: "text",
    id: "typed",
    autocomplete: "off",
    lang: "en",
  });
  field.addEventListener("keydown", (event) => {
    if (event.key === "Enter") check();
  });
  const box = element("div", "");
  box.append(label, field);
  return [...picture("small"), german("h1"), box];
}

function back() {
  if (id === "concept") {
    const body = element("div", "", { class: "content" });
    body.append(element("p", CARDS[id].body));
    return [...picture("large"), body];
  }
  if (id === "understand" || id === "listen") return [...picture(), german("p"), example()];
  if (id === "produce") return [english("p"), example()];
  const right = typed.trim().toLowerCase() === CARDS[id].word;
  const outcome = element("p", right ? "Right" : "Not quite", {
    class: `outcome ${right ? "right" : "wrong"}`,
  });
  const said = right || !typed ? [] : [element("p", `You typed: ${typed}`, { class: "muted" })];
  return [...(typed ? [outcome] : []), ...said, english("p"), example()];
}

const next = () => show(ORDER[(ORDER.indexOf(id) + 1) % ORDER.length]);

function check() {
  typed = $("typed").value;
  if (typed.trim()) turnOver();
}

function turnOver() {
  turned = true;
  draw();
}

function actions() {
  if (!turned && id === "type") {
    const row = element("div", "", { class: "actions" });
    const go = button("Check", check, "primary");
    go.disabled = true;
    $("typed").addEventListener("input", () => {
      go.disabled = !$("typed").value.trim();
    });
    row.append(button("I don't know", turnOver), go);
    return [row];
  }
  if (!turned) return [button("Show answer", turnOver, "primary wide")];
  if (id === "type") {
    const line = element("p", "Comes back in 4 days.", { class: "muted small centered" });
    return [line, button("Continue", next, "primary wide")];
  }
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
  return [ratings];
}

function draw() {
  $("source").textContent = id === "concept" ? "Hokusai" : "English vocabulary";
  $("direction").textContent =
    id === "concept"
      ? ""
      : id === "understand" || id === "listen"
        ? "English to German"
        : "German to English";
  $("left").textContent = `${ORDER.length - ORDER.indexOf(id)} left`;
  $("front").replaceChildren(...front());
  $("back").hidden = !turned;
  $("back").replaceChildren(...(turned ? back() : []));
  $("actions").replaceChildren(...actions());
}

function show(card) {
  id = card;
  turned = false;
  typed = "";
  picker.value = card;
  draw();
}

const picker = window.proto.control(
  "Card:",
  ORDER.map((card) => [card, CARDS[card].name]),
  "produce",
  show,
);
window.pictures.control(draw);
const asked = new URLSearchParams(location.search).get("card");
show(Object.hasOwn(CARDS, asked ?? "") ? asked : "produce");
