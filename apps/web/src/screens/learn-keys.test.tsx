import { fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import { MatchCard } from "@/components/match-card";
import { LIST } from "@/components/note-content.sample";
import { messages } from "@/messages/en";
import { Lesson, type LessonShown } from "./lesson";

const enter = (at: Element, repeat = false) => fireEvent.keyDown(at, { key: "Enter", repeat });

const title = "The wave";

function lesson(shown: LessonShown, covered = false) {
  return (
    <Lesson
      title={title}
      step={0}
      number={1}
      lessons={2}
      done={0}
      steps={3}
      repeat={false}
      reading={false}
      shown={shown}
      busy={false}
      covered={covered}
      onLeave={vi.fn()}
    />
  );
}

describe("HOME-20: Enter does what its button says, wherever the focus is", () => {
  it("shows how a match exercise went after a wrong last text, not the next card (EX-12)", () => {
    const onContinue = vi.fn();
    const props = {
      source: "Security",
      ...LIST,
      url: null,
      asked: { part: 1, parts: 1, places: [0, 1, 2], drawn: [0] },
      busy: false,
      onAnswered: vi.fn(),
      onContinue,
      choiceRef: createRef<HTMLButtonElement>(),
      continueRef: createRef<HTMLButtonElement>(),
    };
    const { rerender } = render(<MatchCard {...props} outcome={null} />);
    // The text drawn is the first entry's detail.
    fireEvent.click(screen.getByRole("button", { name: "Security Misconfiguration" }));
    const outcome = { mistakes: new Set([0]), comesBack: { amount: 2, unit: "d" as const } };
    rerender(<MatchCard {...props} outcome={outcome} />);
    expect(
      screen.queryByText(messages.exercise.mistakes(1), { ignore: "[role=status]" }),
    ).toBeNull();
    // Taken here, so the session's own Enter stays out.
    expect(enter(document.body)).toBe(false);
    expect(
      screen.getAllByText(messages.exercise.mistakes(1), { ignore: "[role=status]" }).length,
    ).toBe(1);
    expect(onContinue).not.toHaveBeenCalled();
  });

  it("goes on after a text step, once for a held key, and not behind a dialog (CRS-7)", () => {
    const onContinue = vi.fn();
    const shown: LessonShown = { kind: "text", body: "Around 1831.", image: null, onContinue };
    const { rerender } = render(lesson(shown));
    const button = screen.getByRole("button", { name: messages.lesson.continue });
    // Otherwise a held key would click it again with each repeat.
    expect(enter(button, true)).toBe(false);
    enter(document.body);
    expect(onContinue).toHaveBeenCalledTimes(1);
    rerender(lesson(shown, true));
    enter(document.body);
    expect(onContinue).toHaveBeenCalledTimes(1);
  });

  it("rates nothing behind the question before leaving", () => {
    const onFeedback = vi.fn();
    const shown: LessonShown = {
      kind: "quote",
      quote: {
        source: "Hokusai",
        text: "At a hundred, I shall be marvellous.",
        work: { type: "book", title: "One hundred views", author: null },
        note: null,
        url: null,
      },
      onFeedback,
    };
    const { rerender } = render(lesson(shown, true));
    fireEvent.keyDown(document.body, { key: "2" });
    expect(onFeedback).not.toHaveBeenCalled();
    rerender(lesson(shown));
    fireEvent.keyDown(document.body, { key: "2" });
    expect(onFeedback).toHaveBeenCalledWith("fine");
  });
});
