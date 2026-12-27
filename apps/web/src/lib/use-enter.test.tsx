import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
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
