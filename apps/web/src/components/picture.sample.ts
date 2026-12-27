// Pictures for stories, drawn for notablia: with a word, and with a text.
import type { LoadedPicture } from "@/lib/pictures";
import print from "./picture.sample-print.webp";
import word from "./picture.sample-word.webp";

export const WORD_PICTURE: LoadedPicture = { url: word, width: 320, height: 240 };
export const PRINT_PICTURE: LoadedPicture = { url: print, width: 480, height: 320 };
export const PRINT_ALT =
  "A huge wave with claws of foam towers over a boat, with Mount Fuji small in the distance.";
