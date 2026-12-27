import { useState } from "react";
import type { PolicyFilter } from "@/lib/search";
import { type ResultView, SearchBox, type SearchList } from "./search-box";

export default { title: "Components / Search box" };

const noop = () => {};
const url = "https://docs.notablia.dev/guide/content/reference-items/";

const GIT: ResultView = {
  key: "a/git-undo",
  headline: "git: undo things",
  source: "Security notes",
  policy: "reference",
  content: {
    kind: "concept",
    accept: [],
    image: null,
    body: "| Command | Does |\n| --- | --- |\n| `git restore <file>` | Discard changes in a file |\n| `git reset --soft HEAD~1` | Undo the last commit, keep its changes staged |\n| `git revert <commit>` | Undo a pushed commit with a new commit |\n| `git commit --amend` | Change the last commit |",
  },
  status: [{ id: "item", text: "For reference, never in sessions" }],
  url,
  onOpenLesson: null,
};

const HTTP: ResultView = {
  key: "a/http",
  headline: "HTTP status codes",
  source: "Security notes",
  policy: "reference",
  content: {
    kind: "concept",
    accept: [],
    image: null,
    body: "| Code | Means |\n| --- | --- |\n| 401 | Unauthorized: not signed in |\n| 403 | Forbidden: signed in, not allowed |\n| 429 | Too Many Requests |",
  },
  status: [{ id: "item", text: "For reference, never in sessions" }],
  url: null,
  onOpenLesson: null,
};

const SPACED: ResultView = {
  key: "s/spaced-repetition",
  headline: "Spaced repetition",
  source: "How notablia works",
  policy: "memorize",
  content: {
    kind: "concept",
    accept: [],
    image: null,
    body: "Reviewing something **just before you would forget it**, at intervals that grow each time you remember it.",
  },
  status: [{ id: "item", text: "Next review in 8 days" }],
  url,
  onOpenLesson: null,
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
    phrase: null,
    clip: null,
  },
  status: [{ id: "item", text: "Hasn't come back yet" }],
  url,
  onOpenLesson: null,
};

const LESSON: ResultView = {
  key: "c/sessions",
  headline: "Sessions and ratings",
  source: "How notablia works",
  policy: "study",
  content: {
    kind: "lesson",
    unit: "Learning",
    texts: [{ body: "A session shows your due cards.", image: null }],
  },
  status: [{ id: "item", text: "Lesson 3 of 4 · Next" }],
  url: null,
  onOpenLesson: noop,
};

const LOCKED: ResultView = {
  ...LESSON,
  key: "c/quotes",
  headline: "Quotes come back",
  status: [{ id: "item", text: "Lesson 4 of 4 · Later" }],
  onOpenLesson: null,
};

const GATED: ResultView = {
  ...SPACED,
  key: "c/rating",
  headline: "Rating",
  status: [{ id: "item", text: "Comes with the lesson Sessions and ratings" }],
};

type StoryProps = {
  query?: string;
  filter?: PolicyFilter;
  list: SearchList;
  results: ResultView[];
  open?: string | null;
  more?: boolean;
  hasSources?: boolean;
  courses?: boolean;
};

function Story({
  query = "",
  filter = "all",
  list,
  results,
  open = null,
  more = false,
  hasSources = true,
  courses = false,
}: StoryProps) {
  const [openKey, setOpenKey] = useState(open);
  const [chosen, setChosen] = useState(filter);
  return (
    // Room for the results, clear of the page's end, where a shadow isn't drawn alike each time.
    <div className="min-h-160">
      {/* The field stands at the end of the bar, so its results open to the left, right below it. */}
      <div className="relative flex justify-end">
        <div className="w-full max-w-md">
          <SearchBox
            open
            onOpenChange={noop}
            hasSources={hasSources}
            onAddSource={noop}
            query={query}
            onQueryChange={noop}
            filter={chosen}
            courses={courses}
            onFilterChange={setChosen}
            list={list}
            results={results}
            more={more}
            onShowMore={noop}
            chosen={openKey}
            onChoose={(key) => setOpenKey(key)}
          />
        </div>
      </div>
    </div>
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
  <Story
    query="friends"
    list={{ kind: "results", total: 2 }}
    results={[SENECA, SPACED]}
    open={SENECA.key}
  />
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

/** With a course, the filter offers Lessons; an opened lesson shows its unit, status and Open lesson (SEARCH-4, SEARCH-11). */
export const Lessons = () => (
  <Story
    filter="study"
    courses
    list={{ kind: "policy", policy: "study", total: 2 }}
    results={[LESSON, LOCKED]}
    open={LESSON.key}
  />
);

/** A locked lesson can't be opened, and an item waiting for a lesson says which (SEARCH-13). */
export const Locked = () => (
  <Story
    query="rating"
    courses
    list={{ kind: "results", total: 2 }}
    results={[GATED, LOCKED]}
    open={LOCKED.key}
  />
);

/** Closed, as it stands in the bar: the key that reaches it shows (HOME-20). */
export const Closed = () => (
  <SearchBox
    open={false}
    onOpenChange={noop}
    hasSources
    onAddSource={noop}
    query=""
    onQueryChange={noop}
    filter="all"
    courses={false}
    onFilterChange={noop}
    list={null}
    results={[]}
    more={false}
    onShowMore={noop}
    chosen={null}
    onChoose={noop}
  />
);
