import type { ReactNode } from "react";
import { LessonFinished } from "./lesson-finished";

export default { title: "Screens / Lesson finished" };

const noop = () => {};

// As in the app, the screen is centered in the height of the page.
const Page = ({ children }: { children: ReactNode }) => (
  <div className="grid min-h-dvh">{children}</div>
);

/** A lesson finished, with Next lesson and Done (CRS-9). */
export const Finished = () => (
  <Page>
    <LessonFinished
      end="lesson"
      course="How notablia works"
      joined={5}
      onNext={noop}
      onDone={noop}
    />
  </Page>
);

/** The next lesson can't be started, such as on a paused source (CRS-19). */
export const NoNext = () => (
  <Page>
    <LessonFinished
      end="lesson"
      course="How notablia works"
      joined={1}
      onNext={null}
      onDone={noop}
    />
  </Page>
);

/** The course's last lesson (CRS-9). */
export const CourseFinished = () => (
  <Page>
    <LessonFinished
      end="course"
      course="How notablia works"
      joined={4}
      onNext={null}
      onDone={noop}
    />
  </Page>
);

/** A lesson read again to its end (CRS-11). */
export const ReadAgain = () => (
  <Page>
    <LessonFinished end="read" course="How notablia works" joined={0} onNext={null} onDone={noop} />
  </Page>
);
