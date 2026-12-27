// A quote's key phrase in its text: a blank to fill in, or marked once the
// user has answered (docs/architecture/quotes.md, QUO-6, QUO-7).
import { phrasePattern } from "@notablia/feed/quote";
import type { Nodes, Root } from "mdast";

declare module "mdast" {
  interface StrongData {
    /** The place of a quote's key phrase, not the author's own emphasis. */
    phrase?: "marked" | "gap";
  }
}

/**
 * Marks the phrase in the quote's tree, or leaves a gap there. False when it
 * doesn't stand within one text the app shows with its parts: then the quote
 * can't ask for it (QUO-3).
 */
export function placePhrase(root: Root, phrase: string, as: "marked" | "gap"): boolean {
  const find = phrasePattern(phrase);
  const visit = (node: Nodes): boolean => {
    // A heading shows as plain text (FEED-9).
    if (!("children" in node) || node.type === "heading") return false;
    const children = node.children as Nodes[];
    return children.some((child, index) => {
      if (child.type !== "text") return visit(child);
      const value = child.value.normalize("NFC");
      const found = find.exec(value);
      if (!found) return false;
      const text = (part: string) => ({ type: "text" as const, value: part });
      children.splice(
        index,
        1,
        text(value.slice(0, found.index)),
        {
          type: "strong",
          data: { phrase: as },
          children: as === "gap" ? [] : [text(found[0])],
          position: child.position,
        },
        text(value.slice(found.index + found[0].length)),
      );
      return true;
    });
  };
  return visit(root);
}
