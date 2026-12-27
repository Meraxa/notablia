import { Card } from "@/components/card";
import { Heading } from "@/components/heading";
import { Screen } from "@/components/screen";
import type { StatusLine } from "@/components/search-result";
import { SearchResult } from "@/components/search-result";
import { Text } from "@/components/text";
import { TextField } from "@/components/text-field";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import type { ShownContent } from "@/kinds";
import type { LoadedPicture } from "@/lib/pictures";
import type { PolicyFilter } from "@/lib/search";
import { messages } from "@/messages/en";

/** A result as the Search screen shows it. */
export type ResultView = {
  key: string;
  headline: string;
  source: string;
  policy: "memorize" | "resurface" | "reference" | "study";
  content: ShownContent;
  /** One line, or one for each direction of a word (SEARCH-13). */
  status: readonly StatusLine[];
  url: string | null;
  /** Opens a lesson that is finished or next (SEARCH-11, CRS-11); null otherwise. */
  onOpenLesson: (() => void) | null;
  /** Plays a word; null while it has no sound on the device (VOC-17). */
  onPlay?: (() => void) | null;
  /** The picture of the open result; undefined while it is read, null while it isn't on the device. */
  picture?: LoadedPicture | null | undefined;
};

/** Which list the screen shows (SEARCH-7 to SEARCH-9). */
export type SearchList =
  /** A query's results, with how many there are. */
  | { kind: "results"; total: number }
  /** The recently opened items. */
  | { kind: "recent" }
  /** Nothing opened yet: a hint and the reference items. */
  | { kind: "first" }
  /** One policy's items, with how many there are. */
  | { kind: "policy"; policy: Exclude<PolicyFilter, "all">; total: number };

type SearchProps = {
  /** False before the first source: Search offers Add a source instead (SEARCH-10). */
  hasSources: boolean;
  onAddSource: () => void;
  query: string;
  onQueryChange: (query: string) => void;
  filter: PolicyFilter;
  onFilterChange: (filter: PolicyFilter) => void;
  /** The user has a course: the filter offers Lessons (SEARCH-4). */
  courses: boolean;
  list: SearchList;
  /** The results shown, at most 50 more than before each Show more (SEARCH-7). */
  results: readonly ResultView[];
  more: boolean;
  onShowMore: () => void;
  /** The one open result (SEARCH-11). */
  openKey: string | null;
  onOpenChange: (key: string, open: boolean) => void;
};

const filters = (courses: boolean) =>
  (["all", "study", "memorize", "resurface", "reference"] as const)
    .filter((value) => courses || value !== "study")
    .map((value) => ({ value, label: messages.search.filters[value] }));

function title(list: SearchList): string {
  const m = messages.search;
  switch (list.kind) {
    case "results":
      return m.results;
    case "recent":
      return m.recent;
    case "first":
      return m.referenceItems;
    case "policy":
      return m.filters[list.policy];
  }
}

/** How many results there are, announced as it changes (SEARCH-7); empty for the lists without a count. */
function count(list: SearchList): string {
  if (list.kind !== "results" && list.kind !== "policy") return "";
  return list.total > 0 ? messages.search.count(list.total) : messages.search.nothing;
}

/**
 * The Search screen (SEARCH-1 to SEARCH-15): the search field, the policy
 * filter, and the results or, before a query, the recently opened items, the
 * reference items or one policy's items. Each result opens in place.
 */
export function Search(props: SearchProps) {
  const m = messages.search;
  if (!props.hasSources) {
    return (
      <Screen title={messages.nav.search}>
        <Card>
          <Text>{m.noSources}</Text>
          <Button variant="primary" className="w-full" onClick={props.onAddSource}>
            {m.addSource}
          </Button>
        </Card>
      </Screen>
    );
  }
  const { list, results } = props;
  return (
    <Screen title={messages.nav.search}>
      <TextField
        label={m.field}
        type="search"
        autoComplete="off"
        spellCheck={false}
        value={props.query}
        onChange={(event) => props.onQueryChange(event.target.value)}
      />
      <SegmentedControl
        label={m.filter}
        options={filters(props.courses)}
        value={props.filter}
        onValueChange={props.onFilterChange}
      />
      <Card className="gap-2 px-6 py-6">
        {(results.length > 0 || list.kind !== "first") && <Heading>{title(list)}</Heading>}
        {list.kind === "first" && <Text tone="muted">{m.hint}</Text>}
        <div aria-live="polite">
          {count(list) && (
            <Text tone="muted" size="sm">
              {count(list)}
            </Text>
          )}
        </div>
        {results.length > 0 && (
          <ul className="grid divide-y divide-line">
            {results.map((result) => (
              <li key={result.key} className="group/item">
                <SearchResult
                  headline={result.headline}
                  source={result.source}
                  policy={result.policy}
                  content={result.content}
                  status={result.status}
                  url={result.url}
                  onOpenLesson={result.onOpenLesson}
                  onPlay={result.onPlay}
                  picture={result.picture}
                  open={props.openKey === result.key}
                  onOpenChange={(open) => props.onOpenChange(result.key, open)}
                />
              </li>
            ))}
          </ul>
        )}
        {props.more && (
          <Button className="w-full" onClick={props.onShowMore}>
            {m.showMore}
          </Button>
        )}
      </Card>
    </Screen>
  );
}
