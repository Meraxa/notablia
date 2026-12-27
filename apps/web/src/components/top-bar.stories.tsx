import { AccountMenu } from "./account-menu";
import { SearchBox } from "./search-box";
import { BAR_SECTIONS, type BarSection, TopBar } from "./top-bar";

export default { title: "Components / Top bar" };

const noop = () => {};

const search: Omit<Parameters<typeof SearchBox>[0], "open"> = {
  onOpenChange: noop,
  hasSources: true,
  onAddSource: noop,
  query: "undo",
  onQueryChange: noop,
  filter: "all",
  onFilterChange: noop,
  courses: true,
  list: { kind: "results", total: 60 },
  results: Array.from({ length: 24 }, (_, index) => ({
    key: `f1/${index}`,
    headline: `git: undo things ${index + 1}`,
    source: "Security notes",
    policy: "reference",
    content: {
      kind: "concept",
      body: "Commands that take back what you did, from a file to a pushed commit. ".repeat(30),
      image: null,
      accept: [],
    },
    status: [{ id: "item", text: "For reference, never in sessions" }],
    url: "https://docs.notablia.dev/guide/content/reference-items/",
    onOpenLesson: null,
  })),
  more: true,
  onShowMore: noop,
  chosen: null,
  onChoose: noop,
};

function Story({
  sections = BAR_SECTIONS,
  current = "today",
  searching = false,
}: {
  sections?: readonly BarSection[];
  current?: BarSection;
  searching?: boolean;
}) {
  return (
    <TopBar
      sections={sections}
      current={current}
      onGoTo={noop}
      search={<SearchBox {...search} open={searching} />}
      onAdd={noop}
      account={
        <AccountMenu
          email="you@gmail.com"
          sync={{ kind: "saved" }}
          saving={false}
          onSignOut={noop}
          onInstall={null}
          onSettings={noop}
          onAgents={noop}
        />
      }
    />
  );
}

export const Default = () => <Story />;

/** Scrolled to the library. */
export const OnLibrary = () => <Story current="library" />;

/** The first day: no sections yet (HOME-17). */
export const FirstDay = () => <Story sections={[]} />;

/** The results stay inside the window, and scroll in it (HOME-19). */
export const Searching = () => (
  <div className="min-h-dvh">
    <Story searching />
  </div>
);
