// Quotes that start with a question, and a podcast's clip, in a production
// build and offline (docs/architecture/quotes.md, "How the rules are checked").
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { expect, type Page, test } from "@playwright/test";
import { messages } from "../../src/messages/en";
import { testUser } from "../client";
import { openAccountMenu, searchField, searchResult, startLearning } from "../home";
import { quoteFeedback, quotesFeed, RECALL, WALDEN, WISE } from "../quotes";
import { recordTone, uploadSource } from "../repository";
import { admin, must } from "./days";
import { signInBuild } from "./sign-in";

const m = messages.session;
const q = messages.quote;
const w = messages.word;

/** Uploads the quotes as their repository does, with what the user said about them before. */
async function upload(clip: Uint8Array): Promise<{ userId: string; before: number }> {
  const user = createClient("http://localhost:3001", "hpk_v1.local", {
    auth: { authMode: "token" },
  });
  const { error } = await user.auth.signIn.email(testUser("E2E_QUOTES"));
  if (error) throw new Error(error.message);
  const token = must(await user.rpc("create_access_token", { p_name: "Notes", p_days: 30 }));
  const feed = quotesFeed(clip);
  const events = await quoteFeedback(await uploadSource(token as string, feed, [clip]), feed);
  must(await user.rpc("save_learning_events", { p_events: events }));
  const session = (await user.auth.getSession()).data.session;
  return { userId: session?.user.id ?? "", before: events.length };
}

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

test("QUO-1 to QUO-11: quotes ask for their book and their phrase, show everything after the answer and play a clip, offline, and only the feedback is kept", async ({
  context,
  page,
}) => {
  await page.goto("/");
  const { userId, before } = await upload(await recordTone(page, 3000));
  await signInBuild(context, page, "E2E_QUOTES");

  // QUO-9: an opened search result has the clip, once it is on the device.
  await searchField(page).fill("recall");
  await searchResult(page, RECALL.text).click();
  await expect(button(page, q.playClip)).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  await page.reload();

  // HOME-23, QUO-4: the source title comes back only after answering, without moving the card.
  const source = "Things worth meeting again";
  await button(page, messages.sourceLearning.learnFor(source)).click();
  const header = page.locator("main header");
  const frame = page.locator("main header + *");
  const sourceTitle = header.getByText(source, { exact: true });
  const choice = page.getByRole("group").getByRole("button").first();
  const giveUp = button(page, w.dontKnow);
  await expect(choice.or(giveUp)).toBeVisible();
  await expect(sourceTitle).toBeHidden();
  const cardY = (await frame.boundingBox())?.y;
  const leaveBox = await button(page, m.endSession).boundingBox();
  if (await choice.isVisible()) await choice.click();
  else await giveUp.click();
  await expect(sourceTitle).toBeVisible();
  expect((await frame.boundingBox())?.y).toBe(cardY);
  expect(await button(page, m.endSession).boundingBox()).toEqual(leaveBox);
  await button(page, m.endSession).click();

  const shown = page.locator("blockquote");
  const cards: Record<string, () => Promise<void>> = {
    "Our life is": async () => {
      // QUO-4: nothing on the card tells where it is from.
      await expect(page.getByText(q.whichWork.book)).toBeVisible();
      await expect(page.getByText(WALDEN.work.author)).toHaveCount(0);
      const works = page.getByRole("group").getByRole("button");
      await expect(works).toHaveCount(4);
      await expect(works.first()).toBeFocused();
      await button(page, WALDEN.work.title).click();
      await expect(page.getByText(w.right, { exact: true })).toBeVisible();
      await expect(page.getByText(WALDEN.work.author)).toBeVisible();
    },
    "As the art": async () => {
      const field = page.getByRole("textbox", { name: q.whatIsMissing });
      await expect(field).toBeFocused();
      await expect(shown).not.toContainText("overlook");
      await page.keyboard.type("what to forget");
      await page.keyboard.press("Enter");
      await expect(page.getByText(w.notQuite, { exact: true })).toBeVisible();
      await expect(page.locator("mark")).toHaveText(WISE.phrase);
    },
    "You don't": async () => {
      await expect(page.getByRole("textbox", { name: q.whatIsMissing })).toBeFocused();
      await expect(button(page, q.playClip)).toHaveCount(0);
      await button(page, w.dontKnow).click();
      // QUO-10: it plays from the device until it is stopped, and the keys stay the card's.
      await button(page, q.playClip).click();
      await button(page, q.stop).click();
      await button(page, q.playClip).click();
      await expect(button(page, q.stop)).toBeVisible();
      await expect(button(page, q.playClip)).toBeVisible({ timeout: 10_000 });
    },
  };
  await startLearning(page).click();
  const left = new Set(Object.keys(cards));
  while (left.size > 0) {
    await expect(shown).toBeVisible();
    const text = (await shown.textContent()) ?? "";
    const start = [...left].find((words) => text.startsWith(words));
    if (!start) throw new Error(`"${text}" isn't expected`);
    left.delete(start);
    await cards[start]?.();
    await expect(button(page, m.feedback.fine)).toBeFocused();
    await page.keyboard.press("Control+Enter");
    await expect(shown.filter({ hasText: start })).toBeVisible();
    await expect(button(page, m.neverAskAgain)).toHaveCount(0);
    await page.keyboard.press("3");
    await expect(shown.filter({ hasText: start })).toHaveCount(0);
  }

  // QUO-8: back online, the account gets the feedback and nothing else.
  await button(page, messages.done.backToHome).click();
  await context.setOffline(false);
  await openAccountMenu(page);
  await expect(page.getByText(messages.sync.saved)).toBeVisible({ timeout: 15_000 });
  const events = must(
    await admin
      .from("learning_events")
      .select("kind, rating, feedback")
      .eq("owner_id", userId)
      .order("number"),
  ) as unknown[];
  const more = { kind: "resurface", rating: null, feedback: "more" };
  expect(events.slice(before)).toEqual([more, more, more]);
});
