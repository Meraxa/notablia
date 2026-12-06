import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { deviceDb } from "./lib/db";
import { clearAccountData } from "./lib/device-data";
import { messages } from "./messages/en";
import { SignedInApp } from "./signed-in-app";

const m = messages.session;

async function addSource(items: number) {
  await deviceDb().sources.put({
    feedId: "f1",
    url: "https://example.com/learn.json",
    versionId: "v1",
    title: "How notablia works",
    author: null,
    homepage: null,
    itemCount: items,
    addedAt: new Date(),
  });
  await deviceDb().items.bulkPut(
    Array.from({ length: items }, (_, position) => ({
      feedId: "f1",
      itemId: `i${position}`,
      position,
      revision: `sha256:${position}`,
      kind: "concept" as const,
      term: `Term ${position}`,
      body: `Body **${position}**`,
      url: `https://example.com/${position}`,
    })),
  );
}

function renderApp() {
  render(
    <SignedInApp
      user={{ id: "u1", name: "You", email: "you@gmail.com" }}
      onSignOut={() => {}}
      onInstall={null}
    />,
  );
}

async function learn() {
  fireEvent.click(await screen.findByRole("button", { name: messages.start.learn }));
  await screen.findByRole("heading", { level: 1, name: "Term 0" });
}

const key = (name: string) => fireEvent.keyDown(window, { key: name });

/** Goes back through the browser's history, as Back to start and End session do. */
async function leave(button: HTMLElement) {
  await act(async () => {
    fireEvent.click(button);
    await new Promise((resolve) => window.addEventListener("popstate", resolve, { once: true }));
  });
}

beforeEach(async () => {
  await clearAccountData();
  history.replaceState(null, "");
});

describe("a session", () => {
  it("shows the term, then the explanation with Open in source, and the ratings with their intervals (SCH-1, SCH-2)", async () => {
    await addSource(2);
    renderApp();
    await learn();
    expect(screen.getByText("How notablia works")).toBeDefined();
    expect(screen.getByText(m.left(2))).toBeDefined();
    expect(screen.queryByText("Body")).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: m.showAnswer }));

    key(" ");
    expect(screen.getByText("0", { selector: "strong" })).toBeDefined();
    expect(
      screen.getByRole("link", { name: new RegExp(m.openInSource) }).getAttribute("href"),
    ).toBe("https://example.com/0");
    expect(screen.getByRole("button", { name: "Again 1 min" })).toBeDefined();
    expect(screen.getByRole("button", { name: "Hard 6 min" })).toBeDefined();
    const good = screen.getByRole("button", { name: "Good 10 min" });
    expect(document.activeElement).toBe(good);
  });

  it("rates with the keys 1 to 4, and a card rated Good comes back in the same session", async () => {
    await addSource(1);
    renderApp();
    await learn();
    key(" ");
    key("3");
    // Good on a new card: back in 10 minutes, shown early when nothing else is left (SCH-11).
    const show = await screen.findByRole("button", { name: m.showAnswer });
    expect(screen.getByRole("heading", { level: 1, name: "Term 0" })).toBeDefined();
    expect(screen.getByText(m.left(1))).toBeDefined();
    expect(await deviceDb().reviews.count()).toBe(1);
    expect(document.activeElement).toBe(show);
  });

  it("ends with the done screen: how many cards were rated and when the next review is (SCH-13)", async () => {
    await addSource(2);
    renderApp();
    await learn();
    key(" ");
    key("4");
    await screen.findByRole("heading", { level: 1, name: "Term 1" });
    key(" ");
    fireEvent.click(screen.getByRole("button", { name: /^Easy/ }));

    const title = await screen.findByRole("heading", { level: 1, name: messages.done.title });
    expect(document.activeElement).toBe(title);
    expect(screen.getByText(messages.done.rated(2))).toBeDefined();
    expect(screen.getByText(/^Next review in \d+ days\.$/)).toBeDefined();

    await leave(screen.getByRole("button", { name: messages.done.backToStart }));
    expect(screen.getByText(messages.start.nothingNow)).toBeDefined();
  });

  it("keeps every rating when ended early (SCH-14)", async () => {
    await addSource(3);
    renderApp();
    await learn();
    key(" ");
    key("4");
    await screen.findByRole("heading", { level: 1, name: "Term 1" });

    await leave(screen.getByRole("button", { name: m.endSession }));
    expect(await deviceDb().reviews.count()).toBe(1);
    expect(await screen.findByText(messages.start.new)).toBeDefined();
    expect(screen.getByText("2")).toBeDefined();
  });

  it("ignores the space bar on End session, which ends the session instead", async () => {
    await addSource(1);
    renderApp();
    await learn();
    const end = screen.getByRole("button", { name: m.endSession });
    fireEvent.keyDown(end, { key: " " });
    expect(screen.queryByRole("button", { name: /^Good/ })).toBeNull();
  });
});
