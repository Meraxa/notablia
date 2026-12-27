import { Plus } from "lucide-react";
import type { ReactNode } from "react";
import { BarLink } from "@/components/ui/bar-link";
import { Button } from "@/components/ui/button";
import { messages } from "@/messages/en";

/** The sections the bar leads to (HOME-2). */
export const BAR_SECTIONS = ["today", "library", "progress"] as const;
export type BarSection = (typeof BAR_SECTIONS)[number];

type TopBarProps = {
  /** The sections on the page, in order; empty on the first day (HOME-17). */
  sections: readonly BarSection[];
  /** The section in view. */
  current: BarSection;
  onGoTo: (section: BarSection) => void;
  /** The search field with its results. */
  search: ReactNode;
  onAdd: () => void;
  /** The account's button and menu. */
  account: ReactNode;
};

/** The bar at the top of the home page (HOME-2), which stays in view. */
export function TopBar({ sections, current, onGoTo, search, onAdd, account }: TopBarProps) {
  const m = messages.home;
  return (
    <header className="z-10 border-b border-line bg-surface lg:sticky lg:top-0">
      <div className="relative mx-auto flex w-full max-w-page flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3 lg:flex-nowrap lg:px-8">
        <p className="font-content text-2xl leading-tight font-semibold text-accent">
          {messages.app.name}
        </p>
        {sections.length > 0 && (
          <nav
            aria-label={m.onThisPage}
            className="flex flex-wrap gap-1 lg:shrink-0 lg:flex-nowrap"
          >
            {sections.map((section) => (
              <BarLink
                key={section}
                href={`#${section}`}
                current={section === current}
                onClick={(event) => {
                  // The sections are one page: going to one adds nothing to the history (HOME-5).
                  event.preventDefault();
                  onGoTo(section);
                }}
              >
                {m.sections[section]}
              </BarLink>
            ))}
          </nav>
        )}
        <div className="order-last w-full lg:order-none lg:ml-auto lg:max-w-md lg:min-w-0">
          {search}
        </div>
        <Button className="ml-auto lg:ml-0" onClick={onAdd}>
          <Plus aria-hidden="true" className="size-5" />
          {m.add}
        </Button>
        {account}
      </div>
    </header>
  );
}
