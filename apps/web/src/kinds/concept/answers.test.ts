import { toString as plainText } from "mdast-util-to-string";
import { describe, expect, it } from "vitest";
import { parseMarkdown } from "@/lib/markdown";
import { canName, hideNames, isNamed } from "./answers";

describe("EX-4: which concepts can be named", () => {
  const body = "Something that is explained here.";

  it.each(["gRPC", "Reverse proxy", "Cross-site scripting (a kind of attack)", "CI/CD", ".NET"])(
    "asks for %s",
    (term) => expect(canName(term, body, [])).toBe(true),
  );
  // "C" would count as right for "C#".
  it.each([
    "Principles for a review",
    "Donaudampfschifffahrtsgesellschaftskapitän ABC",
    "???",
    "C#",
  ])("never asks for %s", (term) => expect(canName(term, body, [])).toBe(false));

  it("never asks with an explanation that says nothing without the names", () => {
    expect(canName("The Great Wave", "*The Great Wave*, a print", ["a print"])).toBe(false);
    expect(canName("The Great Wave", "*The Great Wave*, a print by Hokusai", [])).toBe(true);
  });
});

describe("EX-7: comparing a typed term", () => {
  it.each([
    ["grpc", ["gRPC"]],
    ["cross site scripting", ["Cross-site scripting (XSS)"]],
    ["Cross-site scripting (XSS)", ["Cross-site scripting (XSS)"]],
    ["xss", ["Cross-site scripting", "XSS"]],
    ["moores law", ["Moore's law"]],
    ["cafe", ["Café"]],
  ])("counts %s as right", (typed, names) => expect(isNamed(typed, names)).toBe(true));

  it.each([
    ["rpc", ["gRPC"]],
    // Without a language, no article is left out (EX-7).
    ["the proxy", ["Proxy"]],
  ])("counts %s as different", (typed, names) => expect(isNamed(typed, names)).toBe(false));
});

describe("EX-5: an explanation without the names it asks for", () => {
  const hidden = (body: string, ...names: string[]) => {
    const root = parseMarkdown(body);
    hideNames(root, names);
    return root.children.map((node) => plainText(node)).join("|");
  };

  it("shows … for each name, whatever its capitals and hyphens", () => {
    expect(hidden("**gRPC** is fast. Use GRPC!", "gRPC")).toBe("… is fast. Use …!");
    expect(hidden("Cross site  scripting (XSS) is bad", "Cross-site scripting", "XSS")).toBe(
      "… (…) is bad",
    );
  });

  it("hides what the term has in parentheses, and the term without it", () => {
    expect(hidden("CSP stops it. A content security policy", "Content Security Policy (CSP)")).toBe(
      "… stops it. A …",
    );
  });

  it("hides a name with an s at its end or one that belongs to it", () => {
    expect(hidden("gRPC's calls and two proxies, one proxy, 'proxy'", "gRPC", "proxy")).toBe(
      "… calls and two proxies, one …, '…'",
    );
  });

  it("keeps longer words, and parts of a name", () => {
    expect(hidden("A gateway is no gate", "gate")).toBe("A gateway is no …");
    expect(hidden("Scripting on a site", "Cross-site scripting")).toBe("Scripting on a site");
  });

  it("hides a name that runs across emphasis, in code, lists and tables", () => {
    expect(hidden("A **reverse** proxy, `reverse proxy`", "Reverse proxy")).toBe("A …, …");
    expect(hidden("- a proxy\n\n```\nproxy\n```\n\n| proxy |\n| --- |\n| a |", "proxy")).toBe(
      "a …|…|…a",
    );
  });

  it("hides a name before a line break, and one that runs across it", () => {
    expect(hidden("**gRPC**  \nA framework", "gRPC")).toBe("…A framework");
    expect(hidden("A reverse\\\nproxy", "Reverse proxy")).toBe("A …");
    expect(hidden("gRPC![](x.png)is fast", "gRPC")).toBe("…is fast");
  });

  it("hides the signs that belong to a name, but not a full stop after it", () => {
    expect(hidden("C++ is fast. Use C++.", "C++")).toBe("… is fast. Use ….");
    expect(hidden("The .NET runtime, or NET", ".NET")).toBe("The … runtime, or …");
  });

  it("takes the address from links and the name from a picture's description", () => {
    const root = parseMarkdown(
      "See [gRPC](https://grpc.io), <https://grpc.io> ![gRPC logo](x.png)",
    );
    hideNames(root, ["gRPC"]);
    expect(JSON.stringify(root).toLowerCase()).not.toContain("grpc");
  });
});
