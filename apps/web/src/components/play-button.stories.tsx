import { PlayButton } from "./play-button";

export default { title: "Components / Play button" };

/** Next to a word with a sound on the device (VOC-17). */
export const Default = () => <PlayButton word="thorough" onPlay={() => {}} />;

/** In a search result, below the word. */
export const Labelled = () => <PlayButton word="thorough" labelled onPlay={() => {}} />;
