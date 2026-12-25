// Tries the browser's speech recognition the way M10b would use it: one word
// at a time, several in a row, with sounds in between. Before iOS 27, installed
// apps may have no recognition at all (WebKit bug 225298); in iOS 27, only the
// first word of a session may be heard (WebKit bug 326069).

const WORDS = [
  "board game",
  "thorough",
  "mistake",
  "advice",
  "to optimize",
  "sluggish",
  "by and large",
  "chef",
  "receipt",
  "neighbour",
];
/** From this word on, a tone plays before the word is shown. */
const TONES_FROM = 5;
/** Without speech or a result for this long, the attempt is over. */
const PATIENCE = 8000;

const $ = (id) => document.getElementById(id);
const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;
const installed = navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
const results = [];
let position = 0;

function prepare(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z]+/g, " ")
    .trim()
    .replace(/^(to|an?|the) /, "")
    .replace("neighbor", "neighbour")
    .replaceAll(" ", "");
}

/** Half a second of a 660 Hz tone, as a WAV file. */
function tone() {
  const rate = 8000;
  const length = rate / 2;
  const data = new DataView(new ArrayBuffer(44 + length));
  const text = (at, value) => {
    for (let i = 0; i < value.length; i++) data.setUint8(at + i, value.charCodeAt(i));
  };
  text(0, "RIFF");
  data.setUint32(4, 36 + length, true);
  text(8, "WAVEfmt ");
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, 1, true);
  data.setUint32(24, rate, true);
  data.setUint32(28, rate, true);
  data.setUint16(32, 1, true);
  data.setUint16(34, 8, true);
  text(36, "data");
  data.setUint32(40, length, true);
  for (let i = 0; i < length; i++) {
    data.setUint8(44 + i, 128 + Math.round(60 * Math.sin((2 * Math.PI * 660 * i) / rate)));
  }
  return new Audio(URL.createObjectURL(new Blob([data], { type: "audio/wav" })));
}
const sound = tone();

/** Listens once and resolves to what happened, whatever the browser does. */
function listen() {
  return new Promise((resolve) => {
    const began = performance.now();
    const events = [];
    const heard = [];
    let error = "";
    let timer;
    const note = (name) =>
      events.push(`${name} ${((performance.now() - began) / 1000).toFixed(1)}`);
    let recognition;
    const finish = () => {
      clearTimeout(timer);
      resolve({ heard, error, events });
    };
    // Some browsers never send "end": stop first, then stop waiting.
    const wait = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        note("gave up");
        error ||= "silent";
        try {
          recognition.abort();
        } catch {}
        timer = setTimeout(finish, 1500);
      }, PATIENCE);
    };
    try {
      recognition = new Recognition();
      recognition.lang = "en-US";
      recognition.maxAlternatives = 5;
      for (const name of ["start", "audiostart", "speechstart", "speechend"]) {
        recognition.addEventListener(name, () => {
          note(name);
          wait();
        });
      }
      recognition.addEventListener("result", (event) => {
        note("result");
        for (const alternative of event.results[0]) heard.push(alternative.transcript.trim());
      });
      recognition.addEventListener("error", (event) => {
        note("error");
        error ||= event.error;
      });
      recognition.addEventListener("end", () => {
        note("end");
        finish();
      });
      wait();
      recognition.start();
    } catch (thrown) {
      error = `threw ${thrown.name}`;
      finish();
    }
  });
}

function report() {
  const tones = document.querySelector("[name=tones]:checked")?.value ?? "not answered";
  const right = results.filter((result) => result.right).length;
  return [
    `Speech test 1: ${right} of ${results.length} right`,
    `Installed: ${installed ? "yes" : "no"}, recognition: ${Recognition ? "yes" : "no"}, tones heard: ${tones}`,
    navigator.userAgent,
    ...results.map(
      ({ word, right, heard, error, events }, index) =>
        `${index + 1}. ${word}: ${right ? "right" : "not right"}; heard: ${heard.join(" | ") || "nothing"}${error ? `; error: ${error}` : ""}; ${events.join(", ")}`,
    ),
  ].join("\n");
}

function show(id) {
  for (const section of ["start", "test", "end"]) $(section).hidden = section !== id;
}

function showWord() {
  show("test");
  $("count").textContent = `Word ${position + 1} of ${WORDS.length}`;
  $("word").textContent = WORDS[position];
  $("status").textContent = "";
  $("action").textContent = "Speak";
  $("action").onclick = speak;
}

function showEnd() {
  show("end");
  $("report").textContent = report();
}

async function speak() {
  const word = WORDS[position];
  $("action").disabled = true;
  $("status").textContent = "Listening. Say the word now.";
  const result = await listen();
  const right = result.heard.some((text) => prepare(text) === prepare(word));
  results.push({ word, right, ...result });
  $("status").textContent = result.heard.length
    ? `${right ? "Right" : "Not right"}. Understood: ${result.heard.join(", ")}`
    : `Nothing understood${result.error ? ` (${result.error})` : ""}.`;
  position++;
  $("action").disabled = false;
  $("action").textContent = position < WORDS.length ? "Next word" : "Show the result";
  $("action").onclick = () => {
    if (position >= WORDS.length) return showEnd();
    if (position >= TONES_FROM) {
      sound.currentTime = 0;
      sound.play().catch((thrown) => results.at(-1).events.push(`tone failed ${thrown.name}`));
    }
    showWord();
  };
}

$("install").hidden = installed;
$("missing").hidden = Recognition !== undefined;
if (!Recognition) $("begin").textContent = "Show the result";
$("begin").onclick = () => (Recognition ? showWord() : showEnd());
for (const input of document.querySelectorAll("[name=tones]")) {
  input.addEventListener("change", () => {
    $("report").textContent = report();
  });
}
$("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText(report());
    $("copied").textContent = "Copied. Paste it into the chat.";
  } catch {
    $("copied").textContent = "Copying didn't work. Select the text above and copy it.";
  }
};
