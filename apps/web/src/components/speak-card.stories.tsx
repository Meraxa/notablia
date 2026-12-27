import { type ComponentProps, useRef } from "react";
import { WORD_PICTURE } from "./picture.sample";
import { SpeakCard } from "./speak-card";

export default { title: "Components / Speak card" };

const noop = () => {};

function Story(props: Partial<ComponentProps<typeof SpeakCard>>) {
  const button = useRef<HTMLButtonElement>(null);
  return (
    <div className="grid max-w-xl gap-6">
      <SpeakCard
        source="English vocabulary"
        word={{
          word: "board game",
          translation: "Brettspiel",
          language: "en",
          translationLanguage: "de",
          accept: [],
          example: "Do you know this board game?",
          exampleTranslation: "Kennst du dieses Brettspiel?",
          note: null,
          sound: null,
          image: null,
        }}
        url={null}
        status={null}
        firstTime={false}
        heard={null}
        outcome={null}
        intervals={{
          1: { amount: 1, unit: "min" },
          2: { amount: 2, unit: "d" },
          3: { amount: 4, unit: "d" },
          4: { amount: 9, unit: "d" },
        }}
        busy={false}
        onSpeak={noop}
        onStop={noop}
        onGiveUp={noop}
        onCantSpeak={noop}
        onRate={noop}
        onContinue={noop}
        speakRef={button}
        stopRef={button}
        goodRef={button}
        continueRef={button}
        {...props}
      />
    </div>
  );
}

/** Until the user has spoken once, the card says who turns the voice into text (VOC-21). */
export const FirstTime = () => <Story firstTime />;

/** Every time after that. */
export const Asking = () => <Story />;

/** While the browser listens. */
export const Listening = () => <Story status={{ kind: "listening" }} />;

/** With a picture above the translation (VOC-29). */
export const WithPicture = () => <Story picture={WORD_PICTURE} />;

/** Silence doesn't count as a try (VOC-25). */
export const HeardNothing = () => <Story status={{ kind: "nothing" }} />;

/** Something else was heard: nothing is rated (VOC-24). */
export const HeardSomethingElse = () => (
  <Story status={{ kind: "misheard", heard: "bored game" }} />
);

/** Another word of the list fits too (VOC-12). */
export const AnotherWord = () => (
  <Story status={{ kind: "other", other: { word: "parlor game", startsWith: "b" } }} />
);

/** Something else again: the user rates (VOC-24). */
export const RateYourself = () => <Story heard="bored game" onPlay={noop} />;

/** Right, rated Good (VOC-23). */
export const Right = () => (
  <Story outcome={{ right: true, typed: null, comesBack: { amount: 4, unit: "d" } }} />
);

/** After I don't know: the word without a verdict. */
export const GivenUp = () => (
  <Story outcome={{ right: false, typed: null, comesBack: { amount: 1, unit: "min" } }} />
);

/** While something is being stored. */
export const Storing = () => <Story busy />;
