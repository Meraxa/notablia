import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { messages } from "@/messages/en";
import { LessonPath, type PathLesson } from "./lesson-path";

const lessons: PathLesson[] = [
  { itemId: "one", number: 1, title: "First topic", unit: null, state: "finished" },
  { itemId: "two", number: 2, title: "Second topic", unit: null, state: "updated" },
  { itemId: "three", number: 3, title: "Third topic", unit: null, state: "next" },
  { itemId: "four", number: 4, title: "Fourth topic", unit: null, state: "locked" },
];

it("HOME-11: starts the row one lesson before next and opens only available lessons", () => {
  const offset = vi.spyOn(HTMLElement.prototype, "offsetLeft", "get").mockImplementation(function (
    this: HTMLElement,
  ) {
    return 40 + [...(this.parentElement?.children ?? [])].indexOf(this) * 200;
  });
  try {
    const onOpen = vi.fn();
    const { rerender } = render(
      <LessonPath
        course="course-a"
        lessons={lessons}
        finished={2}
        paused={false}
        onOpen={onOpen}
      />,
    );
    const path = screen.getByRole("list");
    expect(path.scrollLeft).toBe(200);
    const rows = within(path).getAllByRole("listitem");
    expect(rows.map((row) => within(row).getByRole("heading").textContent)).toEqual(
      lessons.map(({ title }) => title),
    );
    for (const [index, row] of rows.entries()) {
      const lesson = lessons[index];
      within(row).getByText(messages.lessons.states[lesson.state]);
      if (lesson.state === "locked") expect(within(row).queryByRole("button")).toBeNull();
      else fireEvent.click(within(row).getByRole("button"));
    }
    expect(onOpen.mock.calls).toEqual([["one"], ["two"], ["three"]]);

    path.scrollLeft = 125;
    rerender(
      <LessonPath course="course-a" lessons={lessons} finished={2} paused onOpen={onOpen} />,
    );
    expect(path.scrollLeft).toBe(125);
    screen.getByText(messages.lessons.paused);
    expect(within(rows[2]).queryByRole("button")).toBeNull();
    expect(within(rows[0]).getByRole("button")).toBeDefined();
    expect(within(rows[1]).getByRole("button")).toBeDefined();

    rerender(
      <LessonPath
        course="course-b"
        lessons={lessons}
        finished={2}
        paused={false}
        onOpen={onOpen}
      />,
    );
    expect(screen.getByRole("list").scrollLeft).toBe(200);
  } finally {
    offset.mockRestore();
  }
});

it("HOME-11: a paused, finished course does not ask anyone to resume it", () => {
  const finished = lessons.slice(0, 2);
  render(
    <LessonPath
      course="course-a"
      lessons={finished}
      finished={finished.length}
      paused
      onOpen={vi.fn()}
    />,
  );
  screen.getByText(messages.lessons.progress(2, 2));
  expect(screen.queryByText(messages.lessons.paused)).toBeNull();
  expect(within(screen.getByRole("list")).getAllByRole("button")).toHaveLength(2);
});
