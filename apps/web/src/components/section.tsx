import type { ReactNode } from "react";
import { Heading } from "@/components/heading";

type SectionProps = {
  /** Where a link in the bar leads (HOME-2). */
  id: string;
  title: string;
  /** The ID of a notice about what just happened in it (HOME-6). */
  describedBy?: string | undefined;
  /** Beside the title, such as a choice. */
  beside?: ReactNode;
  /** At the end of the line, such as buttons or a count. */
  end?: ReactNode;
  children: ReactNode;
};

/** A part of the home page (HOME-1): its name, what belongs beside it, and its content. */
export function Section({ id, title, describedBy, beside, end, children }: SectionProps) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="grid min-w-0 gap-4">
      <div className="flex min-h-11 flex-wrap items-center gap-x-4 gap-y-2">
        <Heading id={`${id}-title`} variant="display" describedBy={describedBy}>
          {title}
        </Heading>
        {beside}
        {end && <div className="ml-auto flex flex-wrap items-center gap-2">{end}</div>}
      </div>
      {children}
    </section>
  );
}
