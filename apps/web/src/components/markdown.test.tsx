import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { messages } from "@/messages/en";
import { httpsHref, Markdown } from "./markdown";

function html(body: string): HTMLElement {
  const { container } = render(<Markdown>{body}</Markdown>);
  return container.firstElementChild as HTMLElement;
}

describe("FEED-8: the subset that renders", () => {
  it("renders paragraphs, emphasis, strong emphasis and inline code", () => {
    const root = html("One *two* **three** `four`.\n\nFive.");
    expect(root.querySelectorAll("p")).toHaveLength(2);
    expect(root.querySelector("em")?.textContent).toBe("two");
    expect(root.querySelector("strong")?.textContent).toBe("three");
    expect(root.querySelector("code")?.textContent).toBe("four");
  });

  it("renders line breaks", () => {
    expect(html("one  \ntwo").querySelector("p br")).not.toBeNull();
    expect(html("one\\\ntwo").querySelector("p br")).not.toBeNull();
  });

  it("renders code blocks with their whitespace", () => {
    const code = html("```ts\nif (a) {\n  b();\n}\n```").querySelector("pre code");
    expect(code?.textContent).toBe("if (a) {\n  b();\n}");
  });

  it("renders a table with its header row and column alignment", () => {
    const root = html(
      "| Rating | Key | Means |\n| :--- | :---: | ---: |\n| **Again** | `1` | You forgot |\n| Good | 3 | [Ratings](https://example.com/) |",
    );
    const headers = [...root.querySelectorAll("table thead th")];
    expect(headers.map((th) => th.textContent)).toEqual(["Rating", "Key", "Means"]);
    expect(headers.every((th) => th.getAttribute("scope") === "col")).toBe(true);
    const rows = root.querySelectorAll("table tbody tr");
    expect(rows).toHaveLength(2);
    expect(rows[0]?.querySelector("td strong")?.textContent).toBe("Again");
    expect(rows[0]?.querySelector("td code")?.textContent).toBe("1");
    expect(rows[1]?.querySelector("td a")?.getAttribute("href")).toBe("https://example.com/");
    const [left, center, right] = rows[0]?.querySelectorAll("td") ?? [];
    expect(left?.className).toContain("text-left");
    expect(center?.className).toContain("text-center");
    expect(right?.className).toContain("text-right");
  });

  it("keeps a table's cells as text, never as HTML (FEED-9)", () => {
    const root = html('| a |\n| - |\n| <b onclick="x()">b</b> ![i](https://example.com/i.png) |');
    expect(root.querySelector("table b, table img, [onclick]")).toBeNull();
    expect(root.querySelector("td")?.textContent).toBe('<b onclick="x()">b</b> i');
  });

  it("renders bulleted and numbered lists, keeping a list's start", () => {
    const root = html("- a\n- b\n\n3. c\n4. d");
    expect(root.querySelectorAll("ul > li")).toHaveLength(2);
    const ordered = root.querySelector("ol");
    expect(ordered?.getAttribute("start")).toBe("3");
    expect(ordered?.querySelectorAll("li")).toHaveLength(2);
  });

  it("renders block quotes", () => {
    expect(html("> quoted *text*").querySelector("blockquote em")?.textContent).toBe("text");
  });
});

describe("FEED-10: links", () => {
  it("opens an https link in a new tab, without access to this page", () => {
    const link = html("See [the docs](https://docs.notablia.dev/guide/).").querySelector("a");
    expect(link?.getAttribute("href")).toBe("https://docs.notablia.dev/guide/");
    expect(link?.getAttribute("target")).toBe("_blank");
    expect(link?.getAttribute("rel")).toBe("noopener noreferrer");
    expect(link?.textContent).toContain("the docs");
  });

  it("renders reference links and autolinks that use https", () => {
    const root = html(
      "See [docs][d] and <https://example.com/>.\n\n[d]: https://docs.notablia.dev/",
    );
    const links = [...root.querySelectorAll("a")].map((a) => a.getAttribute("href"));
    expect(links).toEqual(["https://docs.notablia.dev/", "https://example.com/"]);
    expect(root.textContent).not.toContain("[d]:");
  });

  it.each([
    ["http", "[x](http://example.com/)"],
    ["a relative address", "[x](/guide/)"],
    ["javascript:", "[x](javascript:alert(1))"],
    ["JavaScript: in capitals", "[x](JavaScript:alert(1))"],
    ["a tab as a character reference", "[x](java&#9;script:alert(1))"],
    ["a scheme as character references", "[x](&#106;avascript:alert(1))"],
    ["whitespace around it", "[x]( javascript:alert(1) )"],
    ["an autolink", "<javascript:alert(1)>"],
    ["data:", "[x](data:text/html,<script>alert(1)</script>)"],
    ["a reference", "[x][y]\n\n[y]: javascript:alert(1)"],
  ])("shows a link with %s as plain text", (_name, body) => {
    const root = html(body);
    expect(root.querySelector("a")).toBeNull();
    expect(root.textContent).not.toBe("");
  });

  it("decides by parsing the address", () => {
    expect(httpsHref("https://example.com/a b")).toBe("https://example.com/a%20b");
    expect(httpsHref("HTTPS://example.com/")).toBe("https://example.com/");
    expect(httpsHref("java\tscript:alert(1)")).toBeNull();
    expect(httpsHref("https:")).toBeNull();
  });
});

describe("FEED-9: everything else is plain text", () => {
  it("shows raw HTML as its text, never as elements", () => {
    const root = html(
      '<script>alert(1)</script>\n\nA <b onclick="x()">bold</b> word.\n\n<img src="x" onerror="alert(1)">',
    );
    expect(root.querySelector("script, b, img")).toBeNull();
    expect(root.textContent).toContain("<script>alert(1)</script>");
    expect(root.textContent).toContain('<b onclick="x()">bold</b>');
  });

  it("shows an image as its description, loading nothing", () => {
    const root = html("Look: ![a diagram](https://example.com/d.png)");
    expect(root.querySelector("img")).toBeNull();
    expect(root.textContent).toBe("Look: a diagram");
  });

  it("shows headings as their text", () => {
    const root = html("# A *heading*");
    expect(root.querySelector("h1, h2")).toBeNull();
    expect(root.textContent).toContain("A heading");
  });

  it("puts no attribute from the body on any element", () => {
    const root = html('[x](https://example.com/ "a title") {style="color:red"}');
    expect(root.querySelector("[title], [style]")).toBeNull();
  });
});

describe("QUO-7: marking a quote's phrase", () => {
  const marked = (body: string, phrase: string) =>
    [...render(<Markdown mark={phrase}>{body}</Markdown>).container.querySelectorAll("mark")].map(
      (mark) => mark.textContent,
    );

  it("marks it as whole words, once, also in emphasis, a link and across lines", () => {
    expect(marked("An artist needs art.", "art")).toEqual(["art"]);
    expect(marked("Be **truly wise** now.", "wise")).toEqual(["wise"]);
    expect(marked("Read [the good book](https://e.org) today.", "good book")).toEqual([
      "good book",
    ]);
    expect(marked("The art of\nknowing it.", "of knowing")).toEqual(["of\nknowing"]);
    expect(marked("Use C++ (or Rust), he said.", "C++ (or Rust)")).toEqual(["C++ (or Rust)"]);
    expect(marked("Nothing here.", "elsewhere")).toEqual([]);
  });

  it("leaves a blank instead, also where it stands with other capitals (QUO-6)", () => {
    const body = "Wise is who knows *how* to be **wise**.";
    const { container } = render(<Markdown gap="wise">{body}</Markdown>);
    expect(container.textContent).toBe(`… is who knows how to be ${messages.quote.blank}.`);
  });

  it("changes nothing else of the text", () => {
    const body = "One **two** three.\n\nFour.";
    const { container } = render(<Markdown mark="two">{body}</Markdown>);
    expect(container.textContent).toBe("One two three.Four.");
    expect(container.querySelector("strong mark")).not.toBeNull();
  });
});
