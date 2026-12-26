import { ChartColumn, CircleUserRound, Library, Search, Sun } from "lucide-react";
import type { ReactNode } from "react";
import { NavItem } from "@/components/ui/nav-item";
import { messages } from "@/messages/en";

/** The app's destinations (docs/architecture/design-system.md). */
export type Destination = "today" | "search" | "sources" | "statistics" | "account";

// The two used every day first (design-system.md).
const DESTINATIONS = [
  { id: "today", icon: Sun },
  { id: "search", icon: Search },
  { id: "sources", icon: Library },
  { id: "statistics", icon: ChartColumn },
  { id: "account", icon: CircleUserRound },
] as const;

type NavigationProps = {
  current: Destination;
  onSelect: (destination: Destination) => void;
  /** Sources has an update or a new source from an agent waiting (UPD-18). */
  sourcesMarked?: boolean;
  /** The screen of the current destination. */
  children: ReactNode;
};

/**
 * The frame of the signed-in screens: the screen, and the destinations in a
 * tab bar at the bottom on phones or a narrow rail on the left from `md`.
 */
export function Navigation({
  current,
  onSelect,
  sourcesMarked = false,
  children,
}: NavigationProps) {
  return (
    // The rail comes first, as on screen from md; on phones the tab bar is
    // fixed at the bottom, so the order on screen is the same for both.
    <div className="md:-ml-4 md:flex md:gap-6">
      <nav
        aria-label={messages.nav.main}
        className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface px-2 md:sticky md:top-0 md:h-dvh md:w-24 md:shrink-0 md:border-t-0 md:border-r md:py-4"
      >
        <ul className="mx-auto flex max-w-md md:flex-col md:gap-2">
          {DESTINATIONS.map(({ id, icon }) => (
            <li key={id} className="flex-1 md:flex-none">
              <NavItem
                icon={icon}
                label={messages.nav[id]}
                current={id === current}
                {...(id === "sources" && sourcesMarked
                  ? { marked: messages.nav.sourcesMarked }
                  : {})}
                onClick={() => onSelect(id)}
              />
            </li>
          ))}
        </ul>
      </nav>
      <div className="pb-20 md:flex-1 md:pb-0">{children}</div>
    </div>
  );
}
