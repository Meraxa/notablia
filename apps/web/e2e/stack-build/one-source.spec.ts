import { createClient } from "@aws-amplifygen3/backend-client-js";
import { expect, type Page, test } from "@playwright/test";
import { messages } from "../../src/messages/en";
import { testUser } from "../client";
import {
  accountPopover,
  homeSection,
  openAccountMenu,
  openAdd,
  openSource,
  ratingButton,
  startLearning,
} from "../home";
import { admin, must } from "./days";
import { eventsOnDevice, readyOffline } from "./device";
import { signInBuild } from "./sign-in";

const USER = "E2E_ONE_SOURCE";
const SOLO = "Solo notes";
const OTHER = "Other notes";
const QUOTE = "Keep what is worth keeping.";

async function addNotes(page: Page, title: string, count: number) {
  const items = Array.from({ length: count }, (_, i) => ({
    id: `note-${i}`,
    kind: "concept",
    policy: "memorize",
    term: `${title} ${i + 1}`,
    body: `An explanation for item ${i + 1}.`,
  }));
  const quotes =
    title === SOLO
      ? [
          {
            id: "quote",
            kind: "quote",
            policy: "resurface",
            text: QUOTE,
            work: { type: "book", title: "A book" },
          },
        ]
      : [];
  await openAdd(page);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: messages.addSource.chooseFile, exact: true }).click();
  await (await chooser).setFiles({
    name: "notes.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        format: 1,
        source: { title, language: "en" },
        items: [...items, ...quotes],
      }),
    ),
  });
  await page.getByRole("button", { name: messages.preview.add, exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

async function rateNote(page: Page, name: string) {
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  await page.getByRole("button", { name: messages.session.showAnswer }).click();
  await ratingButton(page, 4).click();
}

test("HOME-22, SRC-27, SCH-24, DEV-1: learn from both entry points offline and sync only the usual events", async ({
  context,
  page,
}) => {
  await signInBuild(context, page, USER);
  await addNotes(page, SOLO, 11);
  await addNotes(page, OTHER, 3);
  await readyOffline(page);
  await context.setOffline(true);
  await page.reload();

  const header = page.locator("main header");
  const leave = page.getByRole("button", { name: messages.session.endSession });
  const rollup = homeSection(page, "today");
  const mixed = rollup.getByText(messages.home.whatTheyAre(0, 10, 1));
  await expect(mixed).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(leave).toBeVisible();
  await expect(header).not.toContainText(SOLO);
  await expect(header).not.toContainText(OTHER);
  await leave.click();
  await expect(mixed).toBeVisible();
  expect(await eventsOnDevice(page)).toBe(0);

  await rollup
    .getByRole("button", { name: messages.sourceLearning.learnFor(SOLO), exact: true })
    .click();
  await expect(header).toContainText(SOLO);
  for (let i = 1; i <= 10; i++) {
    if (i === 5) {
      await expect(page.locator("blockquote")).toHaveText(QUOTE);
      await page.getByRole("button", { name: messages.session.feedback.fine }).click();
    }
    await rateNote(page, `${SOLO} ${i}`);
  }
  await expect(
    page.getByRole("heading", { name: messages.sourceLearning.done(SOLO) }),
  ).toBeVisible();
  const extra = messages.sourceLearning.extraFor(messages.sourceLearning.extra(1, false), SOLO);
  await expect(page.getByRole("button", { name: extra, exact: true })).toBeVisible();
  await page.getByRole("button", { name: messages.done.backToHome }).click();
  await expect(startLearning(page)).toHaveCount(0);
  await expect(rollup.getByText(messages.home.done, { exact: true })).toBeVisible();

  await openSource(page, SOLO);
  await page.getByRole("dialog").getByRole("button", { name: extra, exact: true }).click();
  await rateNote(page, `${SOLO} 11`);
  await expect(
    page.getByRole("heading", { name: messages.sourceLearning.done(SOLO) }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: extra, exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: messages.done.backToHome }).click();
  await expect(rollup.getByText(messages.home.done, { exact: true })).toBeVisible();
  expect(await eventsOnDevice(page)).toBe(12);

  await context.setOffline(false);
  await openAccountMenu(page);
  await expect(accountPopover(page).getByText(messages.sync.saved)).toBeVisible({
    timeout: 15_000,
  });
  const client = createClient("http://localhost:3001", "hpk_v1.local", {
    auth: { authMode: "token" },
  });
  must(await client.auth.signIn.email(testUser(USER)));
  const { session } = must(await client.auth.getSession());
  const rows = must(
    await admin
      .from("learning_events")
      .select("kind, rating, feedback")
      .eq("owner_id", session?.user.id ?? ""),
  );
  expect(rows).toEqual(
    expect.arrayContaining([{ kind: "resurface", rating: null, feedback: "fine" }]),
  );
  expect(rows).toHaveLength(12);
  expect(
    (rows as { kind: string; rating: number | null }[]).filter(
      (row) => row.kind === "review" && row.rating === 4,
    ),
  ).toHaveLength(11);
});
