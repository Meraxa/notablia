import { describe, expect, it } from "vitest";
import { messages } from "./en";

describe("SRC-6: the preview's count", () => {
  it("splits the items by policy, in the order study, memorize, resurface, reference", () => {
    expect(messages.preview.items(19, { reference: 3, memorize: 13, resurface: 3 })).toBe(
      "19 items: 13 to memorize, 3 to resurface, 3 for reference.",
    );
  });

  it("counts lessons first", () => {
    expect(messages.preview.items(23, { memorize: 13, study: 4, resurface: 3, reference: 3 })).toBe(
      "23 items: 4 lessons, 13 to memorize, 3 to resurface, 3 for reference.",
    );
    expect(messages.preview.items(2, { study: 1, memorize: 1 })).toBe(
      "2 items: 1 lesson, 1 to memorize.",
    );
  });

  it("leaves out policies without items", () => {
    expect(messages.preview.items(1, { memorize: 0, reference: 1 })).toBe(
      "1 item: 1 for reference.",
    );
  });

  it("counts items that can't be learned yet in the total only", () => {
    expect(messages.preview.items(2, {})).toBe("2 items.");
  });
});

describe("CRS-18: a course's lesson count in Library", () => {
  it("says how many lessons are finished, or that the course is", () => {
    expect(
      messages.library.detail(
        { finished: 3, total: 12 },
        { known: 412, learning: 96, all: 1240 },
        1240,
      ),
    ).toBe("3 of 12 lessons · 412 of 1,240 known, 96 learning");
    expect(
      messages.library.detail(
        { finished: 12, total: 12 },
        { known: 1240, learning: 0, all: 1240 },
        1240,
      ),
    ).toBe("Course finished · 1,240 of 1,240 known");
  });
});
