// A course a coding agent writes, on the local stack, from the token to the
// user's lessons (mcp-server.md, "How the rules are checked"): the MCP SDK's
// client stands in for the agent and connects with the setup the app shows.
// Its user is its own, so Today and Library show only this course.

import { expect, type Page, test } from "@playwright/test";
import { messages } from "../../src/messages/en";
import { expectAccessible } from "../accessible";
import { call, connect } from "../agent";
import { signIn } from "../client";
import { homeSection, lessonsLine, librarySource, openAccountPanel, tokenUsedToday } from "../home";

const title = "Hokusai";
const tokenName = "Claude Code on my laptop";

const concept = (id: string, term: string, body: string) => ({
  id,
  kind: "concept",
  policy: "memorize",
  term,
  body,
});

const lesson = (id: string, name: string, text: string, item: string) => ({
  id: `lessons/${id}`,
  kind: "lesson",
  policy: "study",
  title: name,
  steps: [
    { type: "text", body: text },
    { type: "practice", item },
  ],
});

const EDO = "The old name of Tokyo.";
const EDO_FIXED = "The old name of Tokyo, where Hokusai was born.";

/** The course as the agent first writes it, without revisions (HOST-3). */
const COURSE = {
  format: 1,
  source: { title, author: "Claude", language: "en" },
  items: [
    lesson("born-in-edo", "Born in Edo", "Hokusai was born in Edo in 1760.", "edo"),
    lesson("the-wave", "The wave", "His best-known print shows a great wave.", "wave"),
    concept("edo", "Edo", EDO),
    concept("wave", "The Great Wave", "Hokusai's woodblock print of a wave off Kanagawa."),
  ],
};

/** Creates a token in the Agents and repositories panel, and copies Claude Code's setup (MCP-2, MCP-3, MCP-6). */
async function createToken(page: Page) {
  const m = messages.newToken;
  await openAccountPanel(page, "agents");
  await expect(page.getByText(messages.accessTokens.empty)).toBeVisible();
  await page.getByRole("button", { name: messages.accessTokens.create }).click();
  await page.getByRole("textbox", { name: messages.createToken.name }).fill(tokenName);
  await page.getByRole("button", { name: messages.createToken.create, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: m.title })).toBeVisible();
  await expectAccessible(page);

  await page.getByRole("button", { name: m.copySetup(m.agents.claude) }).click();
  await expect(page.getByRole("button", { name: messages.copy.copied })).toBeVisible();
  const setup = await page.evaluate(() => navigator.clipboard.readText());
  const [, address, token] =
    /^claude mcp add .* notablia (\S+) --header "Authorization: Bearer (notablia_[0-9a-f]{64})"$/.exec(
      setup,
    ) ?? [];
  if (!address || !token) throw new Error("The setup has no address and token.");

  // Done forgets the token; the list has its name (MCP-1, MCP-3).
  await page.getByRole("button", { name: m.done }).click();
  await expect(page.getByText(tokenName, { exact: true })).toBeVisible();
  await expect(page.getByText(token)).toHaveCount(0);
  return { address, token };
}

test("MCP-1 to MCP-3, MCP-7, MCP-10, MCP-19, HOST-17 to HOST-20, HOME-3, HOME-10: an agent's course waits, is added, changed and reviewed, until its token is revoked", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  expect(await signIn(page, "E2E_MCP")).toBeNull();
  await page.reload();
  const { address, token } = await createToken(page);

  const agent = await connect(address, token);
  const created = await call(agent, "create_source", COURSE);
  expect(created.message).toBe(
    "Hokusai waits for the user on Sources and Today, where they add it.",
  );

  // The device finds it at its next read (MCP-19). It waits: Today names it,
  // the first-day page lists it apart, and nothing is there to learn yet
  // (HOST-17 to HOST-19).
  await page.reload();
  await expect(page.getByText(messages.today.newSources([title]))).toBeVisible();
  await expect(page.getByRole("heading", { name: messages.home.firstDay })).toBeVisible();
  await expect(page.getByRole("heading", { name: messages.sources.newFromAgent })).toBeVisible();
  await expect(homeSection(page, "library")).toHaveCount(0);
  await expectAccessible(page);

  // Its preview says who wrote it; Add makes it the user's (HOST-20).
  await page.getByRole("button", { name: new RegExp(`^${title}`) }).click();
  await expect(page.getByText(messages.preview.writtenByAgent(new Date()))).toBeVisible();
  await expect(page.getByText(messages.preview.items(4, { study: 2, memorize: 2 }))).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("button", { name: messages.preview.add, exact: true }).click();
  await expect(librarySource(page, title)).toContainText(lessonsLine(0, 2));
  await expect(page.getByRole("heading", { name: messages.sources.newFromAgent })).toHaveCount(0);
  await expect(page.getByText(messages.home.nextLesson(1, 2), { exact: true })).toBeVisible();
  await expect(page.getByText(messages.today.newSources([title]))).toHaveCount(0);

  // The agent fixes an item and adds a lesson with its item: the user's
  // course stays as it is until they accept (MCP-16, MCP-19).
  const updated = await call(agent, "update_source", {
    id: created.id,
    put: [
      concept("edo", "Edo", EDO_FIXED),
      lesson("mount-fuji", "Mount Fuji", "He drew the mountain again and again.", "fuji"),
      concept("fuji", "Fuji", "The mountain behind the Great Wave."),
    ],
  });
  expect(updated.message).toBe("The changes wait for the user's review.");
  await page.reload();
  await expect(page.getByText(messages.today.updates([title]))).toBeVisible();
  await expect(page.getByText(messages.home.nextLesson(1, 2), { exact: true })).toBeVisible();

  // The changes view shows both, and Update accepts them.
  await page.getByRole("button", { name: messages.today.review }).click();
  await page.getByRole("button", { name: messages.updates.showChanges }).click();
  await expect(page.getByRole("heading", { name: messages.changes.added(2) })).toBeVisible();
  await expect(page.getByRole("heading", { name: messages.changes.changed(1) })).toBeVisible();
  await page.getByRole("button", { name: /^Edo/ }).click();
  await expect(page.getByText(EDO, { exact: true })).toBeVisible();
  await expect(page.getByText(EDO_FIXED, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: messages.updates.update, exact: true }).click();
  await expect(page.getByText(messages.updates.upToDate(title))).toBeVisible();

  // The accepted course is learned: its first lesson shows the fixed item.
  await page.getByRole("button", { name: messages.updates.backToHome }).click();
  await expect(page.getByText(messages.home.nextLesson(1, 3), { exact: true })).toBeVisible();
  await page.getByRole("button", { name: messages.lessons.start }).click();
  await expect(page.getByText("Hokusai was born in Edo in 1760.")).toBeVisible();
  const next = page.getByRole("button", { name: messages.lesson.continue });
  await expect(next).toBeFocused();
  await page.keyboard.press("Control+Enter");
  await expect(next).toBeFocused();
  await next.click();
  await expect(page.getByRole("button", { name: messages.session.showAnswer })).toBeFocused();
  await expect(page.getByRole("button", { name: messages.session.neverAskAgain })).toHaveCount(0);
  await page.keyboard.press("Space");
  await expect(page.getByText(EDO_FIXED, { exact: true })).toBeVisible();
  await page.reload();

  // Revoking the token locks the agent out at its next request (MCP-7, MCP-10).
  await openAccountPanel(page, "agents");
  await expect(tokenUsedToday(page)).toBeVisible();
  await page
    .getByRole("button", { name: messages.accessTokens.revokeLabel(tokenName), exact: true })
    .click();
  const dialog = page.getByRole("alertdialog", {
    name: messages.accessTokens.revokeDialog.title(tokenName),
  });
  await dialog.getByRole("button", { name: messages.accessTokens.revoke, exact: true }).click();
  await expect(page.getByText(messages.accessTokens.revoked(tokenName))).toBeVisible();
  await expect(page.getByText(messages.accessTokens.empty)).toBeVisible();
  await expect(call(agent, "list_sources")).rejects.toMatchObject({ status: 401 });
  await agent.close();
});
