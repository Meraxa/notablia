import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { messages } from "@/messages/en";
import { ProgressFigures } from "./progress-figures";
import { firstDays, months, returning } from "./statistics.sample";

const m = messages.statistics;
const card = (name: string) => {
  const section = screen.getByRole("heading", { name }).closest("section");
  if (!section) throw new Error(`Missing card: ${name}`);
  return within(section);
};

describe("Progress figures", () => {
  it("HOME-16, STAT-2: shows the three cards in order", () => {
    render(<ProgressFigures statistics={firstDays} states={null} />);
    expect(screen.getAllByRole("heading", { level: 3 }).map((part) => part.textContent)).toEqual([
      m.remembered,
      m.history,
      m.forecast,
    ]);
  });

  it("STAT-6: shows the share remembered in whole percent", () => {
    render(<ProgressFigures statistics={months} states={null} />);
    card(m.remembered).getByText(m.share(0.91));
    card(m.remembered).getByText(m.rememberedOf(193, 212));
  });

  it("STAT-6: shows no share below 20 cards, and one from 20 on", () => {
    const { rerender } = render(<ProgressFigures statistics={firstDays} states={null} />);
    card(m.remembered).getByText(m.notEnough(20, 7));
    expect(card(m.remembered).queryByText(/%$/)).toBeNull();
    rerender(
      <ProgressFigures
        statistics={{ ...firstDays, recalls: { total: 20, remembered: 19 } }}
        states={null}
      />,
    );
    card(m.remembered).getByText(m.share(0.95));
  });

  it("STAT-7, STAT-9: sums up the history and the forecast", () => {
    render(<ProgressFigures statistics={firstDays} states={null} />);
    card(m.history).getByText(m.historyTotal(46, 3));
    card(m.forecast).getByText(m.forecastTotal(6, 15));
    card(m.forecast).getByText(m.forecastHint);
  });

  it("STAT-7, STAT-9: shows no bars without a card", () => {
    const { container } = render(<ProgressFigures statistics={returning} states={null} />);
    card(m.history).getByText(m.historyEmpty);
    card(m.forecast).getByText(m.forecastEmpty);
    expect(card(m.history).queryAllByRole("listitem")).toEqual([]);
    expect(card(m.forecast).queryAllByRole("listitem")).toEqual([]);
    expect(container.innerHTML).not.toContain("NaN");
  });

  it("STAT-14: gives screen readers each chart's days with their numbers", () => {
    render(<ProgressFigures statistics={months} states={null} />);
    const past = card(m.history).getAllByRole("listitem");
    expect(past).toHaveLength(30);
    expect(past[0].textContent).toBe(m.dayCount("2026-11-24", 22));
    expect(past[2].textContent).toBe(m.dayCount("2026-11-26", 0));
    const coming = card(m.forecast).getAllByRole("listitem");
    expect(coming).toHaveLength(14);
    expect(coming[13].textContent).toBe(m.dayCount("2027-01-06", 15));
  });

  it("STAT-11, STAT-12: shows item states and quotes only when there are any", () => {
    const { rerender } = render(
      <ProgressFigures statistics={months} states={{ known: 6, learning: 11, notStarted: 9 }} />,
    );
    expect(
      card(m.remembered)
        .getAllByRole("listitem")
        .map((part) => part.textContent),
    ).toEqual([m.known(6), m.learning(11), m.notStarted(9)]);
    card(m.history).getByRole("heading", { name: m.quotes });
    rerender(<ProgressFigures statistics={firstDays} states={null} />);
    expect(screen.queryByRole("heading", { name: m.everything })).toBeNull();
    expect(screen.queryByRole("heading", { name: m.quotes })).toBeNull();
  });
});
