import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { messages } from "@/messages/en";
import { Done } from "@/screens/done";
import { LessonFinished } from "@/screens/lesson-finished";

describe("HOME-20: Enter on the screens that end learning", () => {
  it("keeps going, or goes back once the day is done", () => {
    const onKeepGoing = vi.fn();
    const onBack = vi.fn();
    const done = { shown: 20, next: null, onKeepGoing, onBack };
    const { rerender } = render(<Done {...done} waiting={12} />);
    fireEvent.keyDown(screen.getByRole("heading", { level: 1 }), { key: "Enter" });
    expect([onKeepGoing.mock.calls.length, onBack.mock.calls.length]).toEqual([1, 0]);
    rerender(<Done {...done} waiting={null} />);
    fireEvent.keyDown(document.body, { key: "Enter" });
    expect([onKeepGoing.mock.calls.length, onBack.mock.calls.length]).toEqual([1, 1]);
  });

  it("leaves a held key and a focused button alone", () => {
    const onKeepGoing = vi.fn();
    render(<Done shown={20} next={null} waiting={12} onKeepGoing={onKeepGoing} onBack={vi.fn()} />);
    fireEvent.keyDown(document.body, { key: "Enter", repeat: true });
    for (const button of screen.getAllByRole("button")) fireEvent.keyDown(button, { key: "Enter" });
    expect(onKeepGoing).not.toHaveBeenCalled();
  });

  it("SCH-13, SCH-23: goes back rather than accepting an extra offer after a zero-card start", () => {
    const onBack = vi.fn();
    const onExtra = vi.fn();
    render(
      <Done
        shown={0}
        waiting={null}
        next={null}
        scope={{
          source: { feedId: "words", title: "English vocabulary", sort: "vocabulary" },
          other: 0,
          offered: 1,
          onExtra,
        }}
        onKeepGoing={vi.fn()}
        onBack={onBack}
      />,
    );
    expect(screen.queryByText(messages.done.wentThrough(0))).toBeNull();
    expect(screen.queryByText(messages.sourceLearning.otherWaiting(0))).toBeNull();
    expect(screen.queryByText(messages.sourceLearning.nothing)).toBeNull();
    screen.getByText(messages.sourceLearning.extraNote);
    const [back, extra] = screen.getAllByRole("button");
    expect(back).toBe(screen.getByRole("button", { name: messages.done.backToHome }));
    fireEvent.keyDown(document.body, { key: "Enter" });
    expect(onBack).toHaveBeenCalledOnce();
    expect(onExtra).not.toHaveBeenCalled();
    if (!extra) throw new Error("expected an extra offer");
    fireEvent.click(extra);
    expect(onExtra).toHaveBeenCalledWith(1);
  });

  it("opens the next lesson, or leaves without one", () => {
    const onNext = vi.fn();
    const onDone = vi.fn();
    const lesson = { course: "Hokusai", joined: 5, onDone };
    const { rerender } = render(<LessonFinished {...lesson} end="lesson" onNext={onNext} />);
    fireEvent.keyDown(document.body, { key: "Enter" });
    expect([onNext.mock.calls.length, onDone.mock.calls.length]).toEqual([1, 0]);
    rerender(<LessonFinished {...lesson} end="course" onNext={null} />);
    fireEvent.keyDown(document.body, { key: "Enter" });
    expect([onNext.mock.calls.length, onDone.mock.calls.length]).toEqual([1, 1]);
  });
});
