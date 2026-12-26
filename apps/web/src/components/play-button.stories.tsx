import { PlayButton } from "./play-button";

export default { title: "Components / Play button" };

/** Next to a word with a sound on the device (VOC-17). */
export const Default = () => <PlayButton word="thorough" onPlay={() => {}} />;

/** In a search result, below the word. */
export const Labelled = () => <PlayButton word="thorough" labelled onPlay={() => {}} />;

/** On a listening card, which doesn't give the word away (VOC-18). */
export const Listening = () => (
  <div className="max-w-sm">
    <PlayButton word={null} onPlay={() => {}} />
  </div>
);
