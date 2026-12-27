import { ClipButton } from "./clip-button";

export default { title: "Components / Clip button" };

const noop = () => {};

export const Play = () => <ClipButton playing={false} onPlay={noop} onStop={noop} />;

/** While the clip plays (QUO-10). */
export const Playing = () => <ClipButton playing onPlay={noop} onStop={noop} />;
