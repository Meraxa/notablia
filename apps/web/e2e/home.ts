import { expect, type Page } from "@playwright/test";
import { messages } from "../src/messages/en";

export const homeSection = (page: Page, section: keyof typeof messages.home.sections) =>
  page.getByRole("region", { name: messages.home.sections[section], exact: true });

export const sectionLink = (page: Page, section: keyof typeof messages.home.sections) =>
  page.getByRole("link", { name: messages.home.sections[section], exact: true });

export const startLearning = (page: Page) =>
  page.getByRole("button", { name: messages.home.startLearning, exact: true });

export const librarySource = (page: Page, title: string) =>
  homeSection(page, "library")
    .getByRole("button")
    .filter({ has: page.getByText(title, { exact: true }) });

export async function openSource(page: Page, title: string) {
  await librarySource(page, title).click();
  await expect(page.getByRole("dialog", { name: title, exact: true })).toBeVisible();
}

/** The name of the button that opens **Select items**, with how many are selected (SRC-43). */
export const selectName = (selected: number) =>
  selected === 0
    ? messages.selectItems.title
    : `${messages.selectItems.title} ${messages.sourceItems.selectCount(selected)}`;

export async function openAdd(page: Page) {
  await page.getByRole("button", { name: messages.home.add, exact: true }).click();
  await expect(page.getByRole("dialog", { name: messages.addSource.title })).toBeVisible();
}

export async function closePanel(page: Page) {
  await page.getByRole("dialog").getByRole("button", { name: messages.nav.close }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

export const accountPopover = (page: Page) =>
  page.getByRole("dialog", { name: messages.accountMenu.name, exact: true });

export async function openAccountMenu(page: Page) {
  await page.getByRole("button", { name: messages.accountMenu.name }).click();
  await expect(accountPopover(page)).toBeVisible();
}

export async function openAccountPanel(page: Page, panel: "settings" | "agents") {
  await openAccountMenu(page);
  const name = panel === "settings" ? messages.settings.title : messages.accountMenu.agents;
  await accountPopover(page).getByRole("button", { name, exact: true }).click();
  await expect(page.getByRole("dialog", { name, exact: true })).toBeVisible();
}

export const signOutItem = (page: Page) =>
  accountPopover(page).getByRole("button", { name: messages.signedIn.signOut, exact: true });

export const searchField = (page: Page) =>
  page.getByRole("searchbox", { name: messages.search.field });

export const searchResult = (page: Page, title: string) =>
  page
    .getByRole("radiogroup", { name: messages.search.choose })
    .getByRole("radio")
    .filter({ has: page.getByText(title, { exact: true }) });

/** The shared part of the future review messages; the interval varies. */
export const nextReviewPrefix = messages.search.status
  .later({ when: "tomorrow" })
  .replace(/ \S+$/, "");

export const ratingButton = (page: Page, rating: keyof typeof messages.session.ratings) =>
  page.getByRole("button", { name: new RegExp(`^${messages.session.ratings[rating]}`) });

export function tokenUsedToday(page: Page) {
  const now = new Date();
  const [, detail] = messages.accessTokens
    .detail({ createdAt: now, lastUsedAt: now, expiresAt: now }, now)
    .split(" · ");
  if (!detail) throw new Error("The token detail has no last-used date");
  return page.getByText(detail, { exact: false });
}

/** Media status only appears while some of a source's files are missing. */
export const missingMedia = (page: Page) =>
  page
    .getByRole("dialog")
    .getByText(messages.source.files(0, 1, "sounds", "arriving").replace(/^.*?\bis\b /, ""), {
      exact: false,
    });

/** A course's line on its card in the library, up to what its items add (CRS-18). */
export const lessonsLine = (finished: number, total: number) =>
  messages.library.detail({ finished, total }, null, 0).split(" · ")[0] ?? "";
