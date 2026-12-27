import { type ComponentProps, useRef } from "react";
import { WORD_PICTURE } from "./picture.sample";
import { TypeCard } from "./type-card";

export default { title: "Components / Type card" };

const noop = () => {};

function Story(props: Partial<ComponentProps<typeof TypeCard>>) {
  const field = useRef<HTMLInputElement>(null);
  const next = useRef<HTMLButtonElement>(null);
  return (
    <div className="grid max-w-xl gap-6">
      <TypeCard
        source="English vocabulary"
        word={{
          word: "mistake",
          translation: "Fehler",
          language: "en",
          translationLanguage: "de",
          accept: [],
          example: "Everybody makes a mistake now and then.",
          exampleTranslation: "Jeder macht mal einen Fehler.",
          note: null,
          sound: null,
          image: null,
        }}
        url={null}
        other={null}
        outcome={null}
        busy={false}
        onCheck={() => true}
        onGiveUp={noop}
        onContinue={noop}
        fieldRef={field}
        continueRef={next}
        {...props}
      />
    </div>
  );
}

/** The translation, with an empty field: Check waits for an answer (VOC-9). */
export const Asking = () => <Story />;

/** Another word of the list fits too: nothing is rated (VOC-12). */
export const AnotherWord = () => <Story other={{ word: "fault", startsWith: "m" }} />;

/** The word was to be said, but speech can't be recognized (VOC-22). */
export const InsteadOfSpeaking = () => <Story speechFailed />;

/** While the rating is being stored. */
export const Storing = () => <Story busy />;

/** Right, rated Good (VOC-11). */
export const Right = () => (
  <Story outcome={{ right: true, typed: "mistake", comesBack: { amount: 6, unit: "d" } }} />
);

/** Wrong, rated Again, with what was typed (VOC-11). */
export const Wrong = () => (
  <Story outcome={{ right: false, typed: "mistakes", comesBack: { amount: 1, unit: "min" } }} />
);

/** With a sound on the device: Play comes with the word (VOC-17). */
export const RightWithSound = () => (
  <Story
    outcome={{ right: true, typed: "mistake", comesBack: { amount: 6, unit: "d" } }}
    onPlay={noop}
  />
);

/** With a small picture, above a phone's keyboard (VOC-30). */
export const WithPicture = () => <Story picture={WORD_PICTURE} />;

/** Once the answer is checked, the picture has its full size (VOC-30). */
export const RightWithPicture = () => (
  <Story
    outcome={{ right: true, typed: "mistake", comesBack: { amount: 6, unit: "d" } }}
    picture={WORD_PICTURE}
  />
);

/** After I don't know: the word without a verdict (VOC-11). */
export const GivenUp = () => (
  <Story outcome={{ right: false, typed: null, comesBack: { amount: 10, unit: "min" } }} />
);
