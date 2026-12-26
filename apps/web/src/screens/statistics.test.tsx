import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Statistics } from "./statistics";
import { firstDays, months, nothingDue, returning } from "./statistics.sample";

const headings = () =>
  screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent);
const card = (title: string) => {
  const section = screen.getByRole("heading", { name: title }).closest("section");
  if (!section) throw new Error(`no card ${title}`);
  return within(section);
};

describe("the Statistics screen", () => {
  it("STAT-2: shows its five cards in order", () => {
    render(<Statistics statistics={months} />);
    expect(headings()).toEqual(["Remembered", "History", "Forecast", "By source", "Quotes"]);
  });

  it("STAT-2: says before the first session that nothing is there yet", () => {
    render(<Statistics statistics={null} />);
    screen.getByText("Nothing to show yet. Your statistics start with your first session.");
    expect(screen.queryAllByRole("heading", { level: 2 })).toEqual([]);
  });

  it("STAT-6: shows the share remembered in whole percent", () => {
    render(<Statistics statistics={months} />);
    card("Remembered").getByText("91%");
    card("Remembered").getByText(/^You remembered 193 of 212 cards when they came back/);
  });

  it("STAT-6: shows no share below 20 cards, and one from 20 on", () => {
    const { rerender } = render(<Statistics statistics={firstDays} />);
    card("Remembered").getByText(
      "Not enough reviews yet. Your share shows after 20 cards have come back, 7 so far.",
    );
    expect(card("Remembered").queryByText(/%$/)).toBeNull();
    rerender(<Statistics statistics={{ ...firstDays, recalls: { total: 20, remembered: 19 } }} />);
    card("Remembered").getByText("95%");
  });

  it("STAT-7, STAT-9: sums up the history and the forecast", () => {
    render(<Statistics statistics={firstDays} />);
    card("History").getByText("46 cards on 3 of the last 30 days.");
    card("Forecast").getByText("6 cards tomorrow, 15 in the next 7 days.");
    card("Forecast").getByText("New items, and cards you forget, come on top.");
  });

  it("STAT-7, STAT-9: shows no bars without a card", () => {
    const { container } = render(<Statistics statistics={returning} />);
    card("History").getByText("No cards in the last 30 days.");
    card("Forecast").getByText("No reviews due in the next 14 days.");
    expect(card("History").queryAllByRole("listitem")).toEqual([]);
    expect(card("Forecast").queryAllByRole("listitem")).toEqual([]);
    expect(container.innerHTML).not.toContain("NaN");
  });

  it("STAT-14: gives screen readers each chart's days with their numbers", () => {
    render(<Statistics statistics={months} />);
    const past = card("History").getAllByRole("listitem");
    expect(past).toHaveLength(30);
    expect(past[0].textContent).toBe("24 November: 22 cards");
    expect(past[2].textContent).toBe("26 November: 0 cards");
    const coming = card("Forecast").getAllByRole("listitem");
    expect(coming).toHaveLength(14);
    expect(coming[13].textContent).toBe("6 January: 15 cards");
  });

  it("STAT-11: says each source's known, learning and not started items", () => {
    render(<Statistics statistics={months} />);
    expect(
      card("By source")
        .getAllByRole("listitem")
        .slice(3, 6)
        .map((part) => part.textContent),
    ).toEqual(["6 known", "11 learning", "9 not started"]);
  });

  it("STAT-11, STAT-12: leaves out By source and Quotes without any", () => {
    render(<Statistics statistics={{ ...nothingDue, sources: [], quotes: null }} />);
    expect(headings()).toEqual(["Remembered", "History", "Forecast"]);
  });
});
