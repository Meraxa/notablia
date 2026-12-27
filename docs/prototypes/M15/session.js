// A session on a laptop: a wide card, and the key for every button on it.

const CARDS = [
  {
    source: "Technical notes",
    front: "gRPC",
    back: "A framework for calling functions on another computer as if they were local. It sends compact binary messages over HTTP/2.",
  },
  {
    source: "English vocabulary · English to German",
    front: "thorough",
    back: "gründlich",
    more: "He gave the draft a thorough read.",
  },
  {
    source: "Technical notes",
    front: "Undo the last commit, but keep its changes staged",
    back: "git reset --soft HEAD~1",
    code: true,
  },
];
const RATINGS = [
  ["Again", "1 min"],
  ["Hard", "2 d"],
  ["Good", "4 d"],
  ["Easy", "9 d"],
];
const $ = (id) => document.getElementById(id);
const lesson = new URLSearchParams(location.search).get("lesson");
let at = 0;
let turned = false;

function show() {
  const { source, front, back, more, code } = CARDS[at % CARDS.length];
  $("left").textContent = `${20 - at} left`;
  $("bar").style.width = `${(at / 20) * 100}%`;
  $("card").innerHTML = `<p class="muted small">${source}</p><h1>${front}</h1>${
    turned
      ? `<div class="back"><p class="${code ? "code" : ""}">${back}</p>${more ? `<p class="muted">${more}</p>` : ""}</div>`
      : ""
  }`;
  $("answers").innerHTML = turned
    ? RATINGS.map(
        ([name, when], index) =>
          `<button type="button" class="button rate" data-rate><span>${name}<small>${when}</small></span><kbd>${index + 1}</kbd></button>`,
      ).join("")
    : '<button type="button" class="button primary big" data-turn>Show answer <kbd>Space</kbd></button>';
}

function showLesson() {
  $("left").textContent = `Lesson ${lesson} of 12`;
  $("bar").style.width = "25%";
  $("card").classList.add("reading");
  $("card").innerHTML =
    `<img src="great-wave.svg" alt="A huge wave towers over a boat, with Mount Fuji small in the distance">
    <div><p class="muted small">Hokusai's life and work</p><h1>The Great Wave</h1>
    <p>Around 1831, Hokusai was past seventy when he began a series on Japan's highest mountain.</p>
    <p>In its best-known print, <strong>Mount Fuji</strong> is the smallest thing in the picture. The eye goes to the wave first, and finds the mountain in its hollow.</p></div>`;
  $("answers").innerHTML =
    '<a class="button primary big" href="index.html">Continue <kbd>Enter</kbd></a>';
}

function turn() {
  turned = true;
  show();
}
function rate() {
  at++;
  turned = false;
  if (at === 20) location.href = "index.html?day=done";
  else show();
}
document.addEventListener("click", (event) => {
  if (event.target.closest("[data-turn]")) turn();
  if (event.target.closest("[data-rate]")) rate();
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") location.href = "index.html";
  if (lesson) {
    if (event.key === "Enter") location.href = "index.html";
    return;
  }
  if (event.key === " " && !turned) {
    event.preventDefault();
    turn();
  } else if (turned && ["1", "2", "3", "4"].includes(event.key)) rate();
});
if (lesson) showLesson();
else show();
