// The browser's speech recognition (docs/architecture/vocabulary.md, VOC-21 to
// VOC-26). What it hears is only compared: it isn't stored, sent or logged.

/** The part of the Web Speech API the app uses; TypeScript doesn't know it. */
interface Recognition extends EventTarget {
  lang: string;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  abort(): void;
}

type ResultEvent = Event & { results: ArrayLike<ArrayLike<{ transcript: string }>> };

function recognitionClass(): (new () => Recognition) | undefined {
  const { SpeechRecognition, webkitSpeechRecognition } = window as unknown as Record<
    string,
    (new () => Recognition) | undefined
  >;
  return SpeechRecognition ?? webkitSpeechRecognition;
}

/** Whether the user has allowed the microphone; null in a browser that doesn't tell. */
async function microphone(): Promise<PermissionState | null> {
  try {
    return (await navigator.permissions.query({ name: "microphone" })).state;
  } catch {
    return null;
  }
}

/** Whether speech can be recognized now: by this browser, online, and with the microphone not refused (VOC-22). */
export async function canRecognizeSpeech(): Promise<boolean> {
  return recognitionClass() !== undefined && navigator.onLine && (await microphone()) !== "denied";
}

/** What came of listening: what the user may have said, silence, or no recognition at all. */
export type Heard =
  | { kind: "words"; alternatives: readonly [string, ...string[]] }
  | { kind: "nothing" }
  | { kind: "unavailable" };

export interface Listening {
  /** Listens no longer; what was said so far still counts. */
  stop: () => void;
  /** Stops without an answer, such as when the user leaves the card. */
  cancel: () => void;
}

/** How long nothing may come from the browser (VOC-22, VOC-25). */
const SILENCE_MS = 8000;
/** How long the browser may take to end after it said all it had to say. */
const END_MS = 1000;
/** Signs that the browser is still at work. */
const SIGNS = [
  "start",
  "audiostart",
  "soundstart",
  "speechstart",
  "speechend",
  "soundend",
  "audioend",
];

/** Listens once for something in `language`, and answers once with what was heard (VOC-21). */
export function listenFor(language: string, onHeard: (heard: Heard) => void): Listening {
  let heard: Heard = { kind: "nothing" };
  let answered = false;
  let started = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let recognition: Recognition | undefined;

  const finish = () => {
    clearTimeout(timer);
    if (answered) return;
    answered = true;
    onHeard(heard);
  };
  const giveUp = () => {
    finish();
    recognition?.abort();
  };
  const wait = (ms: number) => {
    clearTimeout(timer);
    if (!answered) timer = setTimeout(giveUp, ms);
  };

  try {
    const Recognition = recognitionClass();
    if (!Recognition) throw new Error("no speech recognition");
    recognition = new Recognition();
    recognition.lang = /^en$/i.test(language) ? "en-US" : language;
    recognition.maxAlternatives = 5;
    for (const sign of SIGNS) {
      recognition.addEventListener(sign, () => {
        // The first one comes once the user has allowed the microphone.
        started = true;
        wait(heard.kind === "words" ? END_MS : SILENCE_MS);
      });
    }
    recognition.addEventListener("result", (event) => {
      const [first, ...others] = Array.from((event as ResultEvent).results[0] ?? [])
        .map(({ transcript }) => transcript.trim())
        .filter((transcript) => transcript !== "");
      if (first !== undefined) heard = { kind: "words", alternatives: [first, ...others] };
      wait(END_MS);
    });
    recognition.addEventListener("error", (event) => {
      const { error } = event as Event & { error: string };
      const silence = error === "no-speech" || error === "aborted";
      if (!silence && heard.kind === "nothing") heard = { kind: "unavailable" };
      wait(END_MS);
    });
    recognition.addEventListener("end", finish);
    recognition.start();
    // Some browsers have the recognition but never start it, without an error.
    // Before the microphone is allowed, the browser may still be asking for it.
    void microphone().then((state) => {
      if (state !== "granted" || answered || timer !== undefined) return;
      timer = setTimeout(() => {
        heard = { kind: "unavailable" };
        giveUp();
      }, SILENCE_MS);
    });
  } catch {
    heard = { kind: "unavailable" };
    finish();
  }

  return {
    stop: () => {
      if (!started) return giveUp();
      recognition?.stop();
      wait(SILENCE_MS);
    },
    cancel: () => {
      answered = true;
      giveUp();
    },
  };
}
