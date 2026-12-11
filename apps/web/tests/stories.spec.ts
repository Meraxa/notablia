import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

// Every Ladle story, in both themes, at phone and desktop width (DS-10, DS-12, DS-13, DS-16).
const meta = JSON.parse(
  readFileSync(new URL("../dist-ladle/meta.json", import.meta.url), "utf8"),
) as { stories: Record<string, unknown> };

const THEMES = { sunrise: "light", midnight: "dark" } as const;
const WIDTHS = [390, 1280];
const MIN_TARGET = 44;

async function openStory(page: Page, id: string, theme: string, width: number) {
  await page.setViewportSize({ width, height: 800 });
  await page.goto(`/?story=${id}&mode=preview&theme=${theme}`);
  // The story root comes from .ladle/components.tsx. A story must render
  // something, inside the root or, for dialogs, in a portal.
  await expect(page.locator("[data-story-root]")).toHaveCount(1);
  await expect(
    page.locator("[data-story-root] > *, [role=dialog], [role=alertdialog]").first(),
  ).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

/** The focused control: one, with a visible focus ring (DS-12) and big enough to touch (DS-13). */
async function expectUsable(page: Page, reach: string) {
  const focused = page.locator(":focus");
  await expect(focused, reach).toHaveCount(1);

  const outline = await focused.evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(outline, "the focus ring is visible (DS-12)").not.toBe("none");

  // DS-13's one exception, permitted by the owner on 2026-12-06: a link
  // inside a sentence of learning content (the Markdown renderer) is as
  // big as its text, as WCAG 2.5.8 allows for inline targets. Its focus
  // ring and keyboard reach are still checked above.
  const inline = await focused.evaluate((el) => el.matches("[data-markdown] a"));
  if (inline) return;
  const box = await focused.boundingBox();
  expect(box?.height ?? 0, "touch target height (DS-13)").toBeGreaterThanOrEqual(MIN_TARGET);
  expect(box?.width ?? 0, "touch target width (DS-13)").toBeGreaterThanOrEqual(MIN_TARGET);
}

for (const id of Object.keys(meta.stories)) {
  for (const [themeName, ladleTheme] of Object.entries(THEMES)) {
    for (const width of WIDTHS) {
      test(`${id} · ${themeName} · ${width}`, async ({ page }) => {
        await openStory(page, id, ladleTheme, width);

        await expect(page).toHaveScreenshot(`${id}--${themeName}--${width}.png`, {
          fullPage: true,
        });

        const axe = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
          .analyze();
        expect(axe.violations).toEqual([]);
      });
    }
  }

  test(`${id} · keyboard`, async ({ page }) => {
    await openStory(page, id, "light", 390);
    // Controls with tabindex="-1" are out of the Tab order on purpose, such as
    // the options of a radio group that aren't chosen; the arrow keys reach
    // them, which the loop over radio groups below checks. Extended with the
    // owner's permission on 2026-12-11 for Search's policy filter (SEARCH-4).
    const focusable = page.locator(
      ":is(button:not([disabled]), a[href], input:not([disabled]), select, textarea, [tabindex]):not([tabindex='-1'])",
    );
    const skipped = page.locator(
      ":is(button, a[href], input, select, textarea)[tabindex='-1']:not([role=radio], [aria-hidden=true])",
    );
    expect(await skipped.count(), "only a radio group's options leave the Tab order").toBe(0);
    const count = await focusable.count();
    for (let i = 0; i < count; i++) {
      await page.keyboard.press("Tab");
      await expectUsable(page, "Tab reaches every control");
    }

    // Each radio group: from its chosen option, the arrow keys reach every option.
    const groups = page.locator("[role=radiogroup]");
    for (let g = 0; g < (await groups.count()); g++) {
      const radios = groups.nth(g).locator("[role=radio]:not([disabled])");
      const options = await radios.count();
      // Into the group from the control before it, as a keyboard user would.
      await groups.nth(g).locator("[role=radio][aria-checked=true]").focus();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      const focusedText = () => page.evaluate(() => document.activeElement?.textContent ?? "");
      const reached = new Set<string>();
      for (let i = 0; i < options; i++) {
        const before = await focusedText();
        await page.keyboard.press("ArrowRight");
        // Radix moves focus a moment after the key press.
        await expect.poll(focusedText, { message: "an arrow key moves focus" }).not.toBe(before);
        await expectUsable(page, "the arrow keys reach every option of a radio group");
        reached.add(await focusedText());
      }
      expect(reached.size, "the arrow keys reach every option of a radio group").toBe(options);
    }
  });
}

for (const id of Object.keys(meta.stories)) {
  test(`${id} · reduced motion`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await openStory(page, id, "light", 390);
    const moving = await page.evaluate(() =>
      [...document.querySelectorAll("[data-story-root] *, [role=dialog] *, [role=alertdialog]")]
        .filter((el) => {
          const style = getComputedStyle(el);
          const longest = (list: string) =>
            Math.max(...list.split(",").map((s) => Number.parseFloat(s)));
          return (
            longest(style.transitionDuration) > 0.01 || longest(style.animationDuration) > 0.01
          );
        })
        .map((el) => el.outerHTML.slice(0, 80)),
    );
    expect(moving, "nothing moves with reduced motion (DS-14)").toEqual([]);
  });
}
