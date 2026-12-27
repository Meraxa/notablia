import type { Definition, Nodes, PhrasingContent, Root, RootContent, Table } from "mdast";
import { toString as plainText } from "mdast-util-to-string";
import type { ReactNode } from "react";
import { ExternalLink } from "@/components/external-link";
import { hideNames } from "@/kinds/concept/answers";
import { parseMarkdown } from "@/lib/markdown";
import { messages } from "@/messages/en";

// A body's Markdown, as React elements (FEED-8 to FEED-10). The body is
// parsed into a syntax tree, and only the nodes FEED-8 lists become elements;
// everything else becomes its plain text. Nothing is ever inserted as HTML.

/** The address of a link that uses https, decided by parsing it (FEED-10); null otherwise. */
export function httpsHref(address: string): string | null {
  try {
    const url = new URL(address);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

type Definitions = ReadonlyMap<string, Definition>;

/** A node's place in the body: a key that stays the same for the same body. */
function at(node: Nodes): number {
  return node.position?.start.offset ?? 0;
}

function definitions(root: Root): Definitions {
  const found = new Map<string, Definition>();
  const visit = (node: Nodes) => {
    if (node.type === "definition" && !found.has(node.identifier)) found.set(node.identifier, node);
    if ("children" in node) for (const child of node.children) visit(child);
  };
  visit(root);
  return found;
}

function link(href: string | null, children: ReactNode, key: number): ReactNode {
  if (!href) return <span key={key}>{children}</span>;
  return (
    <ExternalLink key={key} href={href} inline>
      {children}
    </ExternalLink>
  );
}

function inline(nodes: readonly PhrasingContent[], defs: Definitions): ReactNode[] {
  return nodes.map((node) => {
    const key = at(node);
    switch (node.type) {
      case "text":
        return node.value;
      case "emphasis":
        return <em key={key}>{inline(node.children, defs)}</em>;
      case "strong":
        if (node.data?.phrase === "gap") {
          return (
            <span key={key} className="inline-block w-24 border-b-2 border-accent">
              <span className="sr-only">{messages.quote.blank}</span>
            </span>
          );
        }
        if (node.data?.phrase === "marked") {
          return (
            <mark key={key} className="rounded-sm bg-accent-soft px-1 text-foreground">
              {inline(node.children, defs)}
            </mark>
          );
        }
        return (
          <strong key={key} className="font-semibold">
            {inline(node.children, defs)}
          </strong>
        );
      case "inlineCode":
        return (
          <code key={key} className="rounded-sm bg-background px-1 text-sm">
            {node.value}
          </code>
        );
      case "break":
        return <br key={key} />;
      case "link":
        return link(httpsHref(node.url), inline(node.children, defs), key);
      case "linkReference": {
        const definition = defs.get(node.identifier);
        return link(
          definition ? httpsHref(definition.url) : null,
          inline(node.children, defs),
          key,
        );
      }
      // Raw HTML shows as the text it is (FEED-9).
      case "html":
        return node.value;
      // Images and anything else show their plain text (FEED-9).
      case "image":
      case "imageReference":
        return node.alt ?? "";
      default:
        return plainText(node);
    }
  });
}

const ALIGN = { left: "text-left", center: "text-center", right: "text-right" } as const;

/**
 * A pipe table (FEED-8): as wide as the card at most, its cells wrapping like
 * a code block instead of scrolling. The first row is the header. Cells break
 * between words, and inside a word only when it is wider than the table, so a
 * narrow column keeps its words whole.
 */
function table(node: Table, defs: Definitions, key: number): ReactNode {
  const [head, ...body] = node.children;
  const cell = (column: number) =>
    `border-b border-line py-1.5 pr-4 align-top wrap-break-word last:pr-0 ${ALIGN[node.align?.[column] ?? "left"]}`;
  return (
    <table key={key} className="w-full border-collapse text-sm leading-normal">
      {head ? (
        <thead>
          <tr>
            {head.children.map((c, column) => (
              <th key={at(c)} scope="col" className={`font-semibold ${cell(column)}`}>
                {inline(c.children, defs)}
              </th>
            ))}
          </tr>
        </thead>
      ) : null}
      <tbody>
        {body.map((r) => (
          <tr key={at(r)}>
            {r.children.map((c, column) => (
              <td key={at(c)} className={cell(column)}>
                {inline(c.children, defs)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function blocks(nodes: readonly RootContent[], defs: Definitions): ReactNode[] {
  return nodes.map((node) => {
    const key = at(node);
    switch (node.type) {
      case "paragraph":
        return <p key={key}>{inline(node.children, defs)}</p>;
      case "code":
        // Wraps instead of scrolling, and keeps its whitespace.
        return (
          <pre
            key={key}
            className="rounded-md bg-background px-3 py-2 text-sm whitespace-pre-wrap wrap-anywhere"
          >
            <code>{node.value}</code>
          </pre>
        );
      case "list": {
        const items = node.children.map((item) => (
          <li key={at(item)} className="space-y-1">
            {blocks(item.children, defs)}
          </li>
        ));
        return node.ordered ? (
          <ol key={key} start={node.start ?? undefined} className="list-decimal space-y-1 pl-6">
            {items}
          </ol>
        ) : (
          <ul key={key} className="list-disc space-y-1 pl-6">
            {items}
          </ul>
        );
      }
      case "blockquote":
        return (
          <blockquote key={key} className="grid gap-3 border-l-2 border-line-strong pl-4">
            {blocks(node.children, defs)}
          </blockquote>
        );
      case "table":
        return table(node, defs, key);
      case "html":
        return <p key={key}>{node.value}</p>;
      // Definitions only give reference links their address.
      case "definition":
      case "thematicBreak":
        return null;
      // Headings and anything else show their plain text (FEED-9).
      default: {
        const text = plainText(node);
        return text ? <p key={key}>{text}</p> : null;
      }
    }
  });
}

declare module "mdast" {
  interface StrongData {
    /** The place of a quote's key phrase, not the author's own emphasis. */
    phrase?: "marked" | "gap";
  }
}

/** Marks the first place where `phrase` stands within one text, spaces and line breaks alike, or leaves a gap there. */
function placePhrase(root: Root, phrase: string, as: "marked" | "gap") {
  const words = phrase
    .trim()
    .split(/\s+/)
    .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const find = new RegExp(`(?<![\\p{L}\\p{N}])${words.join("\\s+")}(?![\\p{L}\\p{N}])`, "u");
  const visit = (node: Nodes): boolean => {
    if (!("children" in node)) return false;
    const children = node.children as Nodes[];
    return children.some((child, index) => {
      if (child.type !== "text") return visit(child);
      const found = find.exec(child.value);
      if (!found) return false;
      const { value, position } = child;
      const text = (part: string) => ({ type: "text" as const, value: part });
      children.splice(
        index,
        1,
        text(value.slice(0, found.index)),
        {
          type: "strong",
          data: { phrase: as },
          children: as === "gap" ? [] : [text(found[0])],
          position,
        },
        text(value.slice(found.index + found[0].length)),
      );
      return true;
    });
  };
  visit(root);
}

/**
 * Learning content written in Markdown, such as a concept's explanation, in
 * the content serif (FEED-8 to FEED-10). Links open in a new tab and sit
 * inside sentences, so they are exempt from the 44-pixel target size (DS-13).
 * `muted` is for text that only accompanies another, such as the translation
 * of an example. `hide` takes a concept's names out of its explanation, which
 * then asks for them (EX-5), `gap`
 * leaves a blank where a phrase stands (QUO-6), and `mark` marks it (QUO-7).
 */
export function Markdown({
  children,
  muted = false,
  hide,
  gap,
  mark,
}: {
  children: string;
  muted?: boolean;
  hide?: readonly string[];
  gap?: string | undefined;
  mark?: string | null | undefined;
}) {
  const root = parseMarkdown(children);
  if (mark) placePhrase(root, mark, "marked");
  if (gap) placePhrase(root, gap, "gap");
  // The phrase with other capitals, elsewhere in the quote, would give it away.
  const names = gap ? [gap] : hide;
  if (names) hideNames(root, names);
  return (
    <div
      data-markdown=""
      className={`grid gap-3 font-content leading-relaxed wrap-anywhere ${muted ? "text-muted" : "text-foreground"}`}
    >
      {blocks(root.children, definitions(root))}
    </div>
  );
}
