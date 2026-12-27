import type { ReactNode } from "react";
import { Card } from "./card";
import { Picture } from "./picture";
import { PRINT_ALT, PRINT_PICTURE, WORD_PICTURE } from "./picture.sample";

export default { title: "Components / Picture" };

const Frame = ({ children }: { children: ReactNode }) => (
  <div className="max-w-md">
    <Card>{children}</Card>
  </div>
);

/** With a word: its translation says what it shows (VOC-29). */
export const WithWord = () => (
  <Frame>
    <Picture picture={WORD_PICTURE} alt="" size="word" />
  </Frame>
);

/** On a typing card, above a phone's keyboard (VOC-30). */
export const Small = () => (
  <Frame>
    <Picture picture={WORD_PICTURE} alt="" size="small" />
  </Frame>
);

/** With a concept's explanation or a lesson's text. */
export const WithText = () => (
  <Frame>
    <Picture picture={PRINT_PICTURE} alt={PRINT_ALT} size="large" />
  </Frame>
);

/** Not on the device yet: its description (MEDIA-10). */
export const NotThere = () => (
  <Frame>
    <Picture picture={null} alt={PRINT_ALT} size="large" />
  </Frame>
);
