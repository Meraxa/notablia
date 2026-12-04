import { expect, type Page, test } from "@playwright/test";

// The account screens share one frame (components/account-card.tsx): moving
// between them, a note appearing, or the Install button appearing must not
// move the header or the footer.
const STATES = [
  "screens--checking--default",
  "screens--sign-in--default",
  "screens--sign-in--cancelled",
  "screens--sign-in--opening",
  "screens--signed-in--default",
  "screens--signed-in--long-address",
  "screens--sign-in--installable",
  "screens--sign-in--cancelled-installable",
  "screens--signed-in--installable",
  "screens--signed-in--long-address-installable",
  "screens--offline--no-connection",
  "screens--offline--unreachable",
];

async function frame(page: Page, id: string) {
  await page.goto(`/?story=${id}&mode=preview&theme=light`);
  await page.locator("[data-story-root] section").waitFor();
  await page.evaluate(() => document.fonts.ready);
  return page.evaluate(() => {
    const card = document.querySelector("[data-story-root] section");
    const box = (el: Element | null | undefined) => {
      const r = el?.getBoundingClientRect();
      return r ? [Math.round(r.top), Math.round(r.height)] : null;
    };
    return {
      card: box(card),
      header: box(card?.querySelector("header")),
      footer: box(card?.lastElementChild),
    };
  });
}

for (const width of [390, 1280]) {
  test(`account screens keep the card, header and footer in place · ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const first = await frame(page, STATES[0]);
    expect(first.header).not.toBeNull();
    for (const id of STATES.slice(1)) {
      expect(await frame(page, id), id).toEqual(first);
    }
  });
}
