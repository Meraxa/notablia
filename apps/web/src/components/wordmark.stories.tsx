import { Wordmark } from "./wordmark";

export default { title: "Components / Wordmark" };

export const Default = () => <Wordmark />;

/** On a standalone page such as the first load. */
export const Small = () => <Wordmark size="sm" />;
