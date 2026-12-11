import { useState } from "react";
import { Navigation } from "@/components/navigation";
import type { PolicyFilter } from "@/lib/search";
import { type ResultView, Search, type SearchList } from "./search";

export default { title: "Screens / Search" };

const noop = () => {};
const url = "https://docs.notablia.dev/guide/content/reference-items/";

const GIT: ResultView = {
  key: "a/git-undo",
  headline: "git: undo things",
  source: "Security notes",
  policy: "reference",
  content: {
    kind: "concept",
    body: "| Command | Does |\n| --- | --- |\n| `git restore <file>` | Discard changes in a file |\n| `git reset --soft HEAD~1` | Undo the last commit, keep its changes staged |\n| `git revert <commit>` | Undo a pushed commit with a new commit |\n| `git commit --amend` | Change the last commit |",
  },
  status: "For reference, never in sessions",
  url,
};

const HTTP: ResultView = {
  key: "a/http",
  headline: "HTTP status codes",
  source: "Security notes",
  policy: "reference",
  content: {
    kind: "concept",
    body: "| Code | Means |\n| --- | --- |\n| 401 | Unauthorized: not signed in |\n| 403 | Forbidden: signed in, not allowed |\n| 429 | Too Many Requests |",
  },
  status: "For reference, never in sessions",
  url: null,
};

const SPACED: ResultView = {
  key: "s/spaced-repetition",
  headline: "Spaced repetition",
  source: "How notablia works",
  policy: "memorize",
  content: {
    kind: "concept",
    body: "Reviewing something **just before you would forget it**, at intervals that grow each time you remember it.",
  },
  status: "Next review in 8 days",
  url,
};

const SENECA: ResultView = {
  key: "s/seneca",
  headline:
    "Everywhere means nowhere. When a person spends all his time in foreign travel, he ends by having many acquaintances, but no friends.",
  source: "How notablia works",
  policy: "resurface",
  content: {
    kind: "quote",
    text: "Everywhere means nowhere. When a person spends all his time in foreign travel, he ends by having many acquaintances, but no friends.",
    work: { type: "book", title: "Moral Letters to Lucilius", author: "Seneca" },
    note: "Letter 2. A few sources read well beat many skimmed.",
  },
  status: "Hasn't come back yet",
  url,
};

type StoryProps = {
  query?: string;
  filter?: PolicyFilter;
  list: SearchList;
  results: ResultView[];
  open?: string | null;
  more?: boolean;
  hasSources?: boolean;
};

function Story({
  query = "",
  filter = "all",
  list,
  results,
  open = null,
  more = false,
  hasSources = true,
}: StoryProps) {
  const [openKey, setOpenKey] = useState(open);
  const [chosen, setChosen] = useState(filter);
  return (
    <Navigation current="search" onSelect={noop}>
      <Search
        hasSources={hasSources}
        onAddSource={noop}
        query={query}
        onQueryChange={noop}
        filter={chosen}
        onFilterChange={setChosen}
        list={list}
        results={results}
        more={more}
        onShowMore={noop}
        openKey={openKey}
        onOpenChange={(key, isOpen) => setOpenKey(isOpen ? key : null)}
      />
    </Navigation>
  );
}

/** Before a query: the recently opened items, newest first (SEARCH-8). */
export const Recent = () => <Story list={{ kind: "recent" }} results={[GIT, SPACED, SENECA]} />;

/** Nothing opened yet: a hint and the reference items (SEARCH-8). */
export const FirstVisit = () => <Story list={{ kind: "first" }} results={[GIT, HTTP]} />;

/** A first visit without reference items: only the hint. */
export const FirstVisitNoReference = () => <Story list={{ kind: "first" }} results={[]} />;

/** A query's results, the first one opened (SEARCH-5, SEARCH-11). */
export const Results = () => (
  <Story
    query="git"
    list={{ kind: "results", total: 2 }}
    results={[GIT, { ...SPACED, key: "x", headline: "Broken access control" }]}
    open={GIT.key}
  />
);

/** An opened quote among the results. */
export const OpenQuote = () => (
  <Story query="seneca" list={{ kind: "results", total: 1 }} results={[SENECA]} open={SENECA.key} />
);

/** Nothing matches (SEARCH-7). */
export const NothingMatches = () => (
  <Story query="kubernetes" list={{ kind: "results", total: 0 }} results={[]} />
);

/** A policy chosen with nothing typed: its items by name (SEARCH-9). */
export const Policy = () => (
  <Story
    filter="reference"
    list={{ kind: "policy", policy: "reference", total: 2 }}
    results={[GIT, HTTP]}
  />
);

/** More results than shown: Show more (SEARCH-7). */
export const ShowMore = () => (
  <Story
    query="s"
    list={{ kind: "results", total: 64 }}
    results={[GIT, HTTP, SPACED, SENECA]}
    more
  />
);

/** No sources yet (SEARCH-10). */
export const NoSources = () => <Story hasSources={false} list={{ kind: "recent" }} results={[]} />;
