import { describe, expect, it } from "vitest";
import type { QuoteContent } from ".";
import { isAnswer, type QuoteQuestion, questionFor } from "./questions";

const book = (title: string, author: string | null = null) =>
  ({ type: "book", title, author }) as const;
const WALDEN = book("Walden", "Henry David Thoreau");
const OTHERS = ["Emma", "Meditations", "The Republic", "Ulysses"].map((title) => book(title));
const quote = (more: Partial<QuoteContent> = {}): QuoteContent => ({
  text: "Our life is frittered away by detail.",
  work: WALDEN,
  note: null,
  phrase: "frittered away",
  clip: null,
  ...more,
});

/** What the quote asks each of the first `count` times. */
const asked = (content: QuoteContent, works = OTHERS, count = 40): (QuoteQuestion | null)[] =>
  Array.from({ length: count }, (_, feedback) =>
    questionFor(content, "f/q/resurface", feedback, works),
  );
const kinds = (questions: (QuoteQuestion | null)[]) =>
  [...new Set(questions.map((question) => question?.ask ?? "read"))].sort();

describe("QUO-1: the way a quote comes back", () => {
  it("is to read the first time, then each that fits about as often, the same every time", () => {
    const all = asked(quote(), OTHERS, 600);
    expect(all[0]).toBeNull();
    for (const ask of ["work", "phrase", undefined]) {
      const times = all.filter((question) => question?.ask === ask).length;
      expect(times).toBeGreaterThan(150);
      expect(times).toBeLessThan(250);
    }
    expect(asked(quote(), [...OTHERS].reverse())).toEqual(asked(quote()));
  });

  it("only has a gap with a phrase (QUO-3)", () => {
    expect(kinds(asked(quote({ phrase: null })))).toEqual(["read", "work"]);
    expect(kinds(asked(quote({ phrase: null }), []))).toEqual(["read"]);
  });
});

describe("QUO-3: which quotes have a gap", () => {
  const ways = (more: Partial<QuoteContent>) => kinds(asked(quote(more), []));

  it("not when the title or the author below it gives the phrase away", () => {
    const text = "The mind works fast and slow.";
    const phrase = "fast and slow";
    expect(ways({ text, phrase, work: book("Thinking, Fast and Slow") })).toEqual(["read"]);
    expect(ways({ text, phrase, work: book("Fastness") })).toEqual(["phrase", "read"]);
    expect(
      ways({ text: "Be a Müller.", phrase: "Müller", work: book("X", "Karl Muller") }),
    ).toEqual(["read"]);
  });

  it.each([
    ["an entity", "Q&amp;A sessions help.", "Q&amp;A sessions"],
    ["a heading", "# We forget to remember", "forget to remember"],
    ["the number of a list", "1986. A great year for wine.", "1986. A great"],
  ])("not when the app can't find it because of %s", (_, text, phrase) => {
    expect(ways({ text, phrase })).toEqual(["read"]);
  });
});

describe("QUO-2: which quotes can be guessed", () => {
  it.each<[string, Partial<QuoteContent>, (typeof OTHERS)[number][]]>([
    ["with one other book", {}, [book("Emma")]],
    ["with one other book, written in two ways", {}, [book("Emma"), book("EMMA"), book("walden")]],
    ["when it names its title", { text: "In *Walden*, he says little of detail." }, OTHERS],
    ["when it names its author", { text: "Henry David **Thoreau** knew that." }, OTHERS],
    ["when it names its title in the possessive", { text: "Walden's shores are still." }, OTHERS],
    ["when it names the author's last name", { text: "Simplify, says Thoreau." }, OTHERS],
    [
      "when an entity writes its author",
      { work: book("X", "Karl Müller"), text: "Karl M&uuml;ller." },
      OTHERS,
    ],
    [
      "when it names the title without its subtitle",
      { work: book("Deep Work: Rules"), text: "Deep work is rare." },
      OTHERS,
    ],
    [
      "when it names a title in a script without spaces",
      { work: book("瓦尔登湖"), text: "我在瓦尔登湖边生活" },
      OTHERS,
    ],
    ["when it links to its work by address", { text: "See <https://e.org/walden>." }, OTHERS],
  ])("not %s", (_, more, works) => {
    expect(kinds(asked(quote(more), works))).not.toContain("work");
  });

  it("not among works of the other type", () => {
    const work = { ...WALDEN, type: "podcast" as const };
    expect(kinds(asked(quote({ work })))).toEqual(["phrase", "read"]);
  });

  it("when a longer word only holds the title", () => {
    const content = quote({ work: book("Emma"), text: "Emmanuel said so." });
    expect(kinds(asked(content, [...OTHERS, WALDEN]))).toContain("work");
  });
});

describe("QUO-5, QUO-6: the answers", () => {
  it("offers the right work and up to three others, in alphabetical order", () => {
    const offers = asked(quote()).flatMap((question) =>
      question?.ask === "work" ? [question.works] : [],
    );
    for (const works of offers) {
      expect(works).toHaveLength(4);
      expect(works).toContain("Walden");
      expect(works).toEqual([...works].sort());
    }
    expect(new Set(offers.map(String)).size).toBeGreaterThan(1);
    expect(isAnswer({ ask: "work", works: [] }, WALDEN, "Walden")).toBe(true);
    expect(isAnswer({ ask: "work", works: [] }, WALDEN, "Emma")).toBe(false);
  });

  it("compares a phrase without capitals and punctuation (EX-7)", () => {
    const question = { ask: "phrase", phrase: "don't overlook" } as const;
    expect(isAnswer(question, WALDEN, " Dont Overlook! ")).toBe(true);
    expect(isAnswer(question, WALDEN, "don't look")).toBe(false);
  });
});
