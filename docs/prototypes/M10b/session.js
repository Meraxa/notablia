// The M10b session with mocked words (docs/architecture/vocabulary.md, VOC-17 to VOC-25).
// The browser's own voice stands in for the sounds of the list.

const CARDS = {
  listen: {
    name: "listen",
    way: "listen",
    word: "thorough",
    translation: "gründlich",
    example: ["He gave the draft a thorough read.", "Er hat den Entwurf gründlich gelesen."],
    intervals: ["1 min", "3 d", "8 d", "20 d"],
  },
  speak: {
    name: "say a word",
    way: "speak",
    word: "board game",
    translation: "Brettspiel",
    misheard: "bored game",
    example: ["Do you know this board game?", "Kennst du dieses Brettspiel?"],
    intervals: ["1 min", "2 d", "4 d", "9 d"],
    next: "4 days",
  },
  phrase: {
    name: "say a phrase",
    way: "speak",
    word: "Nice to meet you.",
    translation: "Schön, dich kennenzulernen.",
    misheard: "nice to meat you",
    intervals: ["1 min", "5 d", "12 d", "28 d"],
    next: "12 days",
  },
  flip: {
    name: "flip card",
    way: "flip",
    word: "sluggish",
    translation: "träge",
    example: ["Business is sluggish in August.", "Im August läuft das Geschäft träge."],
    intervals: ["1 min", "6 min", "10 min", "2 mo"],
  },
};
const ORDER = Object.keys(CARDS);
const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;

const $ = (id) => document.getElementById(id);
const PATHS = {
  play: '<path d="M11 5 6 9H2v6h4l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M19 5a10 10 0 0 1 0 14"/>',
  speak:
    '<path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><path d="M12 19v3"/>',
  right: '<path d="M20 6 9 17l-5-5"/>',
};
const icon = (name) =>
  `<svg class="outcome-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name]}</svg>`;

let id = "listen";
/** The way the shown card is practised; it changes when the user can't listen or speak. */
let way = "listen";
let tries = 0;
let spoken = false;
let stop = () => {};

function element(tag, text, attributes = {}) {
  const made = document.createElement(tag);
  made.textContent = text;
  for (const [name, value] of Object.entries(attributes)) made.setAttribute(name, value);
  return made;
}

function button(text, apply, className = "", iconName = "") {
  const made = element("button", "", { type: "button", class: className });
  if (iconName) made.innerHTML = icon(iconName);
  made.append(text);
  made.addEventListener("click", apply);
  return made;
}

function row(...buttons) {
  const made = element("div", "", { class: "actions" });
  made.append(...buttons);
  return made;
}

/** VOC-17: a new sound stops the one that plays. */
function play() {
  speechSynthesis.cancel();
  const sound = new SpeechSynthesisUtterance(CARDS[id].word);
  sound.lang = "en-US";
  speechSynthesis.speak(sound);
}

/** The English word with its Play button. */
function wordLine(tag) {
  const line = element("div", "", { class: "word-line" });
  const listen = button("", play, "icon-button", "play");
  listen.setAttribute("aria-label", "Play");
  line.append(element(tag, CARDS[id].word, { class: "term", lang: "en" }), listen);
  return line;
}

function message(text) {
  $("message").textContent = text;
  $("message").hidden = !text;
}

const next = () => show(ORDER[(ORDER.indexOf(id) + 1) % ORDER.length]);

function turnOver(first = []) {
  const card = CARDS[id];
  const back = $("back");
  back.replaceChildren(...first);
  if (way === "listen") $("front").replaceChildren(wordLine("h1"));
  back.append(
    card.way === "speak"
      ? wordLine("p")
      : element("p", card.translation, { class: "term", lang: "de" }),
  );
  if (card.example) {
    const example = element("div", "", { class: "content example" });
    example.append(
      element("p", card.example[0], { lang: "en" }),
      element("p", card.example[1], { lang: "de" }),
    );
    back.append(example);
  }
  message("");
  back.hidden = false;
}

function askForRating() {
  const ratings = element("div", "", { class: "ratings" });
  ["Again", "Hard", "Good", "Easy"].forEach((name, index) => {
    const rate = button(`${name} `, next);
    rate.append(element("small", CARDS[id].intervals[index]));
    ratings.append(rate);
  });
  $("actions").replaceChildren(ratings);
  ratings.children[2].focus();
}

function rated(comesBack, first) {
  turnOver(first);
  const line = element("p", `Comes back in ${comesBack}.`, { class: "muted small centered" });
  const go = button("Continue", next, "primary wide");
  $("actions").replaceChildren(line, go);
  go.focus();
}

function prepare(text) {
  return text
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .replace(/^(to|an?|the) /, "");
}

/** Resolves to what was heard, [] for silence, or null when recognition isn't available. */
function hear() {
  const pretend = (heard) =>
    new Promise((resolve) => {
      const timer = setTimeout(resolve, 1200, heard);
      stop = () => {
        clearTimeout(timer);
        resolve([]);
      };
    });
  const { word, misheard } = CARDS[id];
  if (recognition.value === "right") return pretend([word]);
  if (recognition.value === "misheard") return pretend([misheard]);
  if (recognition.value === "nothing") return pretend([]);
  if (recognition.value === "unavailable" || !Recognition) return pretend(null);
  return new Promise((resolve) => {
    const listener = new Recognition();
    listener.lang = "en-US";
    listener.maxAlternatives = 5;
    let heard = [];
    const timer = setTimeout(() => listener.abort(), 8000);
    stop = () => listener.stop();
    listener.onresult = ({ results }) => {
      heard = [...results[0]].map(({ transcript }) => transcript.trim());
    };
    listener.onerror = ({ error }) => {
      if (error !== "no-speech" && error !== "aborted") heard = null;
    };
    listener.onend = () => {
      clearTimeout(timer);
      resolve(heard);
    };
    listener.start();
  });
}

async function speak() {
  const asked = id;
  message("Listening…");
  $("actions").replaceChildren(button("Stop", () => stop(), "primary wide"));
  const heard = await hear();
  if (id !== asked) return;
  spoken = true;
  if (heard === null) {
    way = "flip";
    showFront();
    message("Speech recognition isn't available right now.");
    return;
  }
  if (heard.length === 0) {
    showFront();
    message("notablia heard nothing. Try again.");
    return;
  }
  if (heard.some((text) => prepare(text) === prepare(CARDS[id].word))) {
    const line = element("p", "", { class: "outcome right" });
    line.innerHTML = `${icon("right")}<span>Right</span>`;
    return rated(CARDS[id].next, [line]);
  }
  tries++;
  if (tries === 1) {
    showFront();
    message(`notablia heard: ${heard[0]}. Try once more.`);
    return;
  }
  turnOver([element("p", `notablia heard: ${heard[0]}`, { class: "muted" })]);
  askForRating();
}

function another() {
  way = "flip";
  showFront();
}

/** The card before it is turned over, in the way it is practised. */
function showFront() {
  const card = CARDS[id];
  message("");
  $("back").hidden = true;
  if (way === "speak") {
    $("front").replaceChildren(
      element("h1", card.translation, { class: "term", lang: "de" }),
      element("p", "Say it in English", { class: "muted" }),
    );
    if (!spoken) {
      $("front").append(
        element(
          "p",
          "Your browser turns your voice into text. Chrome sends it to Google for that. notablia only gets the text.",
          { class: "muted small" },
        ),
      );
    }
    const go = button("Speak", speak, "primary", "speak");
    $("actions").replaceChildren(
      row(
        button("I don't know", () => rated("1 minute")),
        go,
      ),
      button("Can't speak now", another, "quiet wide"),
    );
    go.focus();
    return;
  }
  const reveal = button(
    "Show answer",
    () => {
      turnOver();
      askForRating();
    },
    "primary wide",
  );
  if (way === "listen") {
    $("front").replaceChildren(button("Play", play, "wide", "play"));
    $("actions").replaceChildren(reveal, button("Can't listen now", another, "quiet wide"));
    play();
  } else {
    $("front").replaceChildren(
      card.way === "speak"
        ? element("h1", card.translation, { class: "term", lang: "de" })
        : wordLine("h1"),
    );
    $("actions").replaceChildren(reveal);
  }
  reveal.focus();
}

function show(card) {
  speechSynthesis.cancel();
  stop();
  id = card;
  way = CARDS[card].way;
  tries = 0;
  picker.value = card;
  $("left").textContent = `${ORDER.length - ORDER.indexOf(card)} left`;
  $("direction").textContent = way === "speak" ? "German to English" : "English to German";
  showFront();
}

const picker = window.proto.control(
  "Card:",
  ORDER.map((card) => [card, CARDS[card].name]),
  "listen",
  show,
);
const recognition = window.proto.control(
  "notablia hears:",
  [
    ...(Recognition ? [["real", "your voice"]] : []),
    ["right", "the right word"],
    ["misheard", "something else"],
    ["nothing", "nothing"],
    ["unavailable", "not available"],
  ],
  Recognition ? "real" : "right",
  () => {},
);
const asked = new URLSearchParams(location.search).get("card");
show(Object.hasOwn(CARDS, asked ?? "") ? asked : "listen");
