import { NextLessonCard } from "./next-lesson-card";
import { PRINT_PICTURE } from "./picture.sample";

export default { title: "Components / Next lesson card" };

const lesson = {
  course: "Hokusai's life and work",
  title: "The Great Wave",
  number: 3,
  lessons: 12,
  first: false,
  picture: PRINT_PICTURE,
  newUsedUp: false,
  main: false,
  onOpen: () => {},
};

export const Default = () => <NextLessonCard {...lesson} />;

/** No cards are left: the lesson is the page's main action (CRS-16). */
export const Main = () => <NextLessonCard {...lesson} main />;

/** The first lesson, without a picture. */
export const First = () => (
  <NextLessonCard {...lesson} title="A boy from Edo" number={1} first picture={null} />
);

/** Today's new items are used up (CRS-15). */
export const NewUsedUp = () => <NextLessonCard {...lesson} newUsedUp />;
