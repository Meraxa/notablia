import type { Definition, Nodes, PhrasingContent, Root, RootContent } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { toString as plainText } from "mdast-util-to-string";
import type { ReactNode } from "react";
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
    <a
      key={key}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="text-accent-2 underline underline-offset-2 hover:no-underline"
    >
      {children}
      <span className="sr-only">{messages.nav.opensInNewTab}</span>
    </a>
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
      case "html":
        return <p key={key}>{node.value}</p>;
      // Definitions only give reference links their address.
      case "definition":
      case "thematicBreak":
        return null;
      // Headings, tables and anything else show their plain text (FEED-9).
      default: {
        const text = plainText(node);
        return text ? <p key={key}>{text}</p> : null;
      }
    }
  });
}

/**
 * Learning content written in Markdown, such as a concept's explanation, in
 * the content serif (FEED-8 to FEED-10). Links open in a new tab and sit
 * inside sentences, so they are exempt from the 44-pixel target size (DS-13).
 */
export function Markdown({ children }: { children: string }) {
  const root = fromMarkdown(children);
  return (
    <div
      data-markdown=""
      className="grid gap-3 font-content leading-relaxed text-foreground wrap-anywhere"
    >
      {blocks(root.children, definitions(root))}
    </div>
  );
}
