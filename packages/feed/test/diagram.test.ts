// Diagrams: their fields, their layout and what the check refuses.
// docs/architecture/feed-format.md, "Diagram"; docs/architecture/diagrams.md
import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  askedLabels,
  checkFeed,
  compareVersions,
  type DiagramContent,
  fillRevisions,
  flowRows,
  revision,
  testedWords,
} from "../src/index.ts";

/** Arrows from lines such as "A > B: text". */
const arrows = (...lines: string[]) =>
  lines.map((line) => {
    const [ends = "", text] = line.split(": ");
    const [from = "", to = ""] = ends.split(" > ");
    return { from, to, ...(text === undefined ? {} : { text }) };
  });
const flow = (boxes: string[], lines: string[], hide?: string[]) => ({
  id: "d",
  kind: "diagram" as const,
  policy: "memorize",
  title: "A diagram",
  type: "flow" as const,
  boxes,
  arrows: arrows(...lines),
  ...(hide ? { hide } : {}),
});
const REQUEST = flow(
  ["Browser", "CDN", "Proxy", "App 1", "App 2", "Database"],
  [
    "Browser > CDN: HTTPS",
    "CDN > Proxy: the rest",
    "Proxy > App 1",
    "Proxy > App 2",
    "App 1 > Database",
    "App 2 > Database",
  ],
  ["CDN", "Proxy", "Database"],
);
const HANDSHAKE = {
  ...flow(["Client", "Server"], []),
  type: "sequence" as const,
  arrows: arrows("Client > Server: SYN", "Server > Client: SYN-ACK", "Client > Server: ACK"),
};

async function message(item: Record<string, unknown>, overrides: Record<string, unknown> = {}) {
  const feed = {
    format: 1,
    source: { title: "Notes", language: "en" },
    items: [{ ...item, ...overrides }],
  };
  await fillRevisions(feed);
  const result = await checkFeed(feed);
  if (result.ok) return null;
  return result.problem.kind === "invalid" ? result.problem.message : result.problem.kind;
}

describe("DIA-2, DIA-3: where a flow's boxes stand", () => {
  it("puts a box below the lowest one that leads to it, in the order of boxes", () => {
    expect(flowRows(REQUEST)).toEqual({
      rows: [["Browser"], ["CDN"], ["Proxy"], ["App 1", "App 2"], ["Database"]],
      beside: new Set(),
    });
  });

  it("runs an arrow that skips a row beside the boxes", () => {
    const skips = flow(["A", "B", "C"], ["A > C", "A > B", "B > C"]);
    expect(flowRows(skips)).toEqual({ rows: [["A"], ["B"], ["C"]], beside: new Set([0]) });
  });

  it("follows a circle from the first box, and its last arrow goes back", () => {
    const circle = flow(["Red", "Green", "Blue"], ["Blue > Red", "Red > Green", "Green > Blue"]);
    expect(flowRows(circle)).toEqual({
      rows: [["Red"], ["Green"], ["Blue"]],
      beside: new Set([0]),
    });
  });

  it("starts at the box nothing leads to, wherever it stands in the feed", () => {
    const loop = flow(["B", "C", "A"], ["A > B", "B > C", "C > B"]);
    expect(flowRows(loop)).toEqual({ rows: [["A"], ["B"], ["C"]], beside: new Set([2]) });
  });
});

describe("DIA-7: the labels asked for", () => {
  it("are those of hide, boxes first, or all boxes or messages", () => {
    const asked = (item: DiagramContent) => askedLabels(item);
    expect(asked({ ...REQUEST, hide: ["HTTPS", "Database", "CDN"] })).toEqual([
      "CDN",
      "Database",
      "HTTPS",
    ]);
    expect(asked({ title: "", type: "flow", boxes: REQUEST.boxes, arrows: [] })).toEqual(
      REQUEST.boxes,
    );
    expect(asked(HANDSHAKE)).toEqual(["SYN", "SYN-ACK", "ACK"]);
  });
});

describe("FEED-19: a diagram's names", () => {
  it("accepts a flow and a sequence, also with other spaces", async () => {
    expect(await message(REQUEST)).toBeNull();
    expect(await message(HANDSHAKE, { note: "It opens a connection." })).toBeNull();
    expect(await message(REQUEST, { hide: [" CDN", "Proxy ", "Database"] })).toBeNull();
  });

  it.each<[string, Record<string, unknown>, Record<string, unknown>, string]>([
    [
      "an unknown box",
      REQUEST,
      { arrows: arrows("Browser > Cache", "CDN > Proxy") },
      '.arrows[0].to names no box, "Cache".',
    ],
    [
      "an arrow to itself",
      REQUEST,
      { arrows: arrows("CDN > CDN", "CDN > Proxy") },
      '.arrows[0] leads from "CDN" to itself.',
    ],
    ["a box twice", REQUEST, { boxes: ["CDN", "CDN "] }, '.boxes[1] repeats boxes[0], "CDN".'],
    [
      "a box of only spaces",
      REQUEST,
      { boxes: [...REQUEST.boxes, " "], arrows: [...REQUEST.arrows, ...arrows("Database >  ")] },
      ".boxes[6] is empty.",
    ],
    [
      "a text of only spaces",
      HANDSHAKE,
      { arrows: [...HANDSHAKE.arrows, { from: "Client", to: "Server", text: " " }] },
      ".arrows[3].text is empty.",
    ],
    [
      "a box without an arrow",
      REQUEST,
      { boxes: [...REQUEST.boxes, "Cache"] },
      '.boxes[6] has no arrow, "Cache".',
    ],
    [
      "an arrow twice",
      REQUEST,
      { arrows: [...REQUEST.arrows, ...arrows("Browser > CDN: again")] },
      '.arrows[6] leads from "Browser" to "CDN" again, like arrows[0]. Write both texts on one arrow.',
    ],
    [
      "a message without a text",
      HANDSHAKE,
      { arrows: arrows("Client > Server: SYN", "Server > Client") },
      ".arrows[1].text is missing.",
    ],
    [
      "an unknown label",
      REQUEST,
      { hide: ["CDN", "Proxy", "Cache"] },
      '.hide[2] names neither a box nor a text on an arrow, "Cache".',
    ],
    [
      "a label twice in hide",
      REQUEST,
      { hide: ["CDN", "Proxy", "CDN"] },
      '.hide[2] repeats hide[0], "CDN".',
    ],
    [
      "a label with two places",
      HANDSHAKE,
      {
        arrows: arrows("Client > Server: Hello", "Server > Client: Hello", "Client > Server: Bye"),
      },
      ': "Hello" stands in the diagram more than once, so it can\'t be asked for. Name other labels in hide.',
    ],
    [
      "too few labels",
      HANDSHAKE,
      { arrows: arrows("Client > Server: SYN", "Server > Client: ACK") },
      ": the exercise asks for 2 labels. It needs at least 3.",
    ],
  ])("refuses %s", async (_, item, overrides, sentence) => {
    expect(await message(item, overrides)).toBe(`items[0]${sentence}`);
  });

  it("asks nothing of a diagram that is only looked up", async () => {
    const small = { arrows: arrows("Client > Server: Hello", "Server > Client: Hello") };
    expect(await message(HANDSHAKE, { ...small, policy: "reference" })).toBeNull();
  });
});

describe("FEED-20: a diagram fits on a card", () => {
  const chain = (count: number) => {
    const boxes = Array.from({ length: count }, (_, at) => `Box ${at + 1}`);
    return flow(
      boxes,
      boxes.slice(1).map((box, at) => `${boxes[at]} > ${box}`),
    );
  };

  it("allows 8 rows, and 4 boxes in a row", async () => {
    expect(await message(chain(8))).toBeNull();
    expect(await message(chain(9))).toBe(
      "items[0]: 9 rows of boxes stand below each other. At most 8 fit on a card. Split it into two diagrams.",
    );
    const fan = (...names: string[]) =>
      flow(
        ["Queue", ...names],
        names.map((name) => `Queue > ${name}: to ${name}`),
      );
    expect(await message(fan("A", "B", "C", "D"))).toBeNull();
    expect(await message(fan("A", "B", "C", "D", "E"))).toBe(
      "items[0]: 5 boxes stand next to each other (A, B, C, D, E). At most 4 fit on a card.",
    );
  });

  it("allows 3 arrows beside the boxes", async () => {
    const back = (count: number) => {
      const base = chain(6);
      const more = [2, 3, 4, 5].slice(0, count).map((at) => `Box ${at + 1} > Box ${at - 1}`);
      return { ...base, arrows: [...base.arrows, ...arrows(...more)] };
    };
    expect(await message(back(3))).toBeNull();
    expect(await message(back(4))).toBe(
      "items[0]: 4 arrows go back or skip a row (Box 3 to Box 1, Box 4 to Box 2, Box 5 to Box 3, Box 6 to Box 4). At most 3 fit on a card.",
    );
  });

  it("allows 4 sides and 12 messages in a sequence", async () => {
    const talk = (sides: number, messages: number) => ({
      ...HANDSHAKE,
      boxes: Array.from({ length: sides }, (_, at) => `Side ${at + 1}`),
      arrows: Array.from({ length: messages }, (_, at) => ({
        from: `Side ${(at % sides) + 1}`,
        to: `Side ${((at + 1) % sides) + 1}`,
        text: `Message ${at + 1}`,
      })),
    });
    expect(await message(talk(4, 12))).toBeNull();
    expect(await message(talk(5, 6))).toBe(
      "items[0]: 5 sides stand next to each other. At most 4 fit on a card.",
    );
    expect(await message(talk(2, 13))).toBe(
      "items[0]: a sequence has at most 12 arrows, this one has 13. Split it into two diagrams.",
    );
  });
});

describe("FEED-21: each label asked for has one right place", () => {
  const cannotTell = (names: string) =>
    `items[0]: nobody can tell where ${names} belong. Leave them out of hide, or give their arrows texts.`;

  it("refuses two equal servers, unless only one of them is asked for", async () => {
    const servers = REQUEST.boxes;
    expect(await message(REQUEST, { hide: servers })).toBe(cannotTell("App 1 and App 2"));
    expect(await message(REQUEST, { hide: ["CDN", "Proxy", "App 1"] })).toBeNull();
  });

  it("refuses a circle that could start anywhere, and accepts it with a text", async () => {
    const boxes = ["Red", "Green", "Blue"];
    const circle = ["Red > Green", "Green > Blue", "Blue > Red"];
    expect(await message(flow(boxes, circle))).toBe(cannotTell("Red, Green and Blue"));
    expect(await message(flow(boxes, ["Red > Green: code", ...circle.slice(1)]))).toBeNull();
  });

  it("follows what is further away: two branches that end differently", async () => {
    const branches = (left: string, right: string) =>
      flow(
        ["Start", "Left", "Right", left, right],
        ["Start > Left", "Start > Right", `Left > ${left}`, `Right > ${right}`],
        ["Start", "Left", "Right"],
      );
    // The ends show, so the boxes before them can be told apart.
    expect(await message(branches("Yes", "No"))).toBeNull();
    const hidden = { hide: ["Left", "Right", "Yes", "No"] };
    expect(await message(branches("Yes", "No"), hidden)).toBe(cannotTell("Left and Right"));
  });

  it("refuses texts on arrows between places that look the same", async () => {
    const item = flow(
      ["Queue", "A", "B"],
      ["Queue > A: pay", "Queue > B: pack"],
      ["A", "pay", "pack"],
    );
    // B shows, so the arrow to it is told from the one to the empty place.
    expect(await message(item)).toBeNull();
    expect(await message(item, { hide: ["A", "B", "pay"] })).toBeNull();
    expect(await message(item, { hide: ["A", "B", "pay", "pack"] })).toBe(cannotTell("A and B"));
  });
});

describe("FEED-6, UPD-9: a diagram's revision and words", () => {
  it("covers its type, arrows, hide and note, and no x- field", async () => {
    const expected = createHash("sha256")
      .update(
        JSON.stringify([
          "diagram",
          "A diagram",
          "sequence",
          ["Client", "Server"],
          [
            ["Client", "Server", "SYN"],
            ["Server", "Client", "SYN-ACK"],
            ["Client", "Server", "ACK"],
          ],
          [],
          "",
        ]),
      )
      .digest("hex");
    expect(await revision(HANDSHAKE)).toBe(`sha256:${expected}`);
    const base = await revision(REQUEST);
    expect(await revision({ ...REQUEST, title: " A  diagram " })).toBe(base);
    expect(await revision({ ...REQUEST, hide: ["CDN", "Proxy", "App 1"] })).not.toBe(base);
  });

  it("compares the words of its boxes and arrows, not of its note", () => {
    const content = { ...HANDSHAKE, note: "Not this" };
    const item = { id: "d", kind: "diagram", policy: "memorize", revision: "r", content };
    const words = testedWords(item);
    expect(words).toEqual(expect.arrayContaining(["client", "server", "syn", "ack"]));
    expect(words).not.toContain("not");
    const changed = compareVersions(
      [item],
      [{ ...item, revision: "s", content: { ...content, type: "flow" } }],
    );
    expect(changed.changed[0]?.fields.map(({ field }) => field)).toEqual(["type"]);
  });
});
