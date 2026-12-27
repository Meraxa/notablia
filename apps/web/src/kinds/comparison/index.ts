// The comparison in the app: two or three sides, with statements that are true
// for one of them.
// docs/architecture/exercises.md and search.md.

// Types only: the package's index also loads the feed check, whose schema
// compiler needs eval, which the app's CSP forbids (APP-9).
import type { Statement } from "@notablia/feed";
import { markdownText } from "@/lib/markdown";
import type { AppKind } from "../kind";
import { objects, text, texts } from "../read";

/** What a comparison shows under its title: each side's statements, and its note. */
export interface ComparisonShown {
  kind: "comparison";
  sides: readonly string[];
  statements: readonly Statement[];
  note: string | null;
}

export interface ComparisonContent extends ComparisonShown {
  title: string;
}

/** The statements of a comparison's `statements` field. */
export const comparisonStatements = (value: unknown): Statement[] =>
  objects(value).flatMap(({ text, side }) =>
    typeof text === "string" && typeof side === "string" ? [{ text, side }] : [],
  );

export const comparison: AppKind<ComparisonContent, ComparisonShown> = {
  kind: "comparison",
  policies: ["memorize", "reference"],
  markdownFields: ["note"],
  read({ title, sides, statements, note }) {
    if (typeof title !== "string" || !Array.isArray(sides) || !Array.isArray(statements)) {
      return null;
    }
    return {
      kind: "comparison",
      title,
      sides: texts(sides),
      statements: comparisonStatements(statements),
      note: text(note),
    };
  },
  headline: ({ title }) => title,
  searchable: ({ title, sides, statements, note }) => ({
    name: title,
    text: [
      title,
      ...sides,
      ...statements.map(({ text }) => text),
      ...(note ? [markdownText(note)] : []),
    ],
  }),
  shown: ({ title: _, ...shown }) => shown,
};
