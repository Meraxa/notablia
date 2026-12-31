import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Locator, type Page, test } from "@playwright/test";

// Every Ladle story, in both themes, at laptop width (HOME-18, DS-10, DS-12, DS-13, DS-16),
// and in a window as narrow as the page enlarged to 400% (HOME-19).
const meta = JSON.parse(
  readFileSync(new URL("../dist-ladle/meta.json", import.meta.url), "utf8"),
) as { stories: Record<string, unknown> };

const THEMES = { sunrise: "light", midnight: "dark" } as const;
const WIDTH = 1280;
/** 1,280 pixels at 400% (WCAG 2.2, 1.4.10), and the least a laptop's window has (HOME-18). */
const NARROW = [320, 1024];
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

test("screens--home--many · HOME-8, HOME-22: Tab reaches mixed learning first and the lesson doesn't stretch", async ({
  page,
}) => {
  await openStory(page, "screens--home--many", "light", WIDTH);
  const today = page.getByRole("region", { name: "Today", exact: true });
  const start = today.getByRole("button", { name: "Start learning", exact: true });
  const picture = today.locator("img");
  await expect(picture).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(start).toBeFocused();
  const startTop = (await start.boundingBox())?.y;
  const pictureHeight = (await picture.boundingBox())?.height;
  const sources = today.getByRole("listitem");
  await expect(sources).toHaveCount(5);
  await today.getByRole("button", { name: /^Show all \d+ sources$/ }).click();
  await expect(today.getByRole("button", { name: "Show fewer sources" })).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  expect(await sources.count()).toBeGreaterThan(5);
  expect((await start.boundingBox())?.y).toBe(startTop);
  expect((await picture.boundingBox())?.height).toBe(pictureHeight);
});

for (const story of ["browse-vocabulary", "browse-repository"]) {
  test(`screens--source--${story} · SRC-28: Items and its filter show without scrolling`, async ({
    page,
  }) => {
    await openStory(page, `screens--source--${story}`, "light", WIDTH);
    const panel = page.getByRole("dialog");
    await expect(panel.getByRole("heading", { name: "Items", exact: true })).toBeInViewport({
      ratio: 1,
    });
    await expect(panel.getByRole("textbox", { name: "Filter" })).toBeInViewport({ ratio: 1 });
  });
}

test("screens--source-item--last-wide-diagram · SRC-39: arrows scroll the diagram", async ({
  page,
}) => {
  await openStory(page, "screens--source-item--last-wide-diagram", "light", 320);
  const diagram = page.locator('[data-scrolls-sideways][tabindex="0"]');
  await expect(diagram).toHaveCount(1);
  expect(
    await diagram.evaluate((element) => element.scrollWidth - element.clientWidth),
  ).toBeGreaterThan(0);
  await diagram.focus();
  await diagram.press("ArrowRight");
  await expect.poll(() => diagram.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
  await expect(diagram).toBeFocused();
});

test("screens--source-item--word-with-media · HOME-19, SRC-37: Next stays beside Previous at 320 pixels", async ({
  page,
}) => {
  await openStory(page, "screens--source-item--word-with-media", "light", 320);
  const top = async (locator: Locator) => (await locator.boundingBox())?.y ?? 0;
  const previous = await top(page.getByRole("button", { name: "Previous" }));
  expect(await top(page.getByRole("button", { name: "Next" }))).toBe(previous);
  expect(await top(page.getByText("12 of 384"))).toBeLessThan(previous);
});

for (const width of [320, WIDTH]) {
  for (const story of ["mixed", "not-stored"]) {
    test(`screens--select-items--${story} · ${width} · DS-10: the top line covers nothing that has the focus`, async ({
      page,
    }) => {
      await openStory(page, `screens--select-items--${story}`, "light", width);
      const header = page.locator("header");
      const rows = page.getByRole("checkbox");
      await rows.last().focus();
      for (let i = (await rows.count()) - 1; i >= 0; i--) {
        const focused = rows.nth(i);
        await expect(focused).toBeFocused();
        const line = await header.boundingBox();
        const top = (await focused.boundingBox())?.y ?? 0;
        expect(top, `row ${i}`).toBeGreaterThanOrEqual((line?.y ?? 0) + (line?.height ?? 0));
        await page.keyboard.press("Shift+Tab");
      }
    });
  }
}

for (const reducedMotion of ["no-preference", "reduce"] as const) {
  test(`screens--select-items--nothing · ${reducedMotion} · SRC-45, DS-14: selecting the first item moves no row`, async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion });
    for (const width of [320, 480, 700, 1024, WIDTH]) {
      await openStory(page, "screens--select-items--nothing", "light", width);
      const row = page.getByRole("checkbox", { name: "word 7" });
      const top = async () => (await row.boundingBox())?.y;
      await row.scrollIntoViewIfNeeded();
      const before = await top();
      await row.click();
      await expect(page.getByText("1 selected")).toBeVisible();
      expect(await top(), `at ${width} pixels`).toBe(before);
    }
  });
}

test("components--source-items--large-numbers · SRC-31: five choices stand side by side", async ({
  page,
}) => {
  for (const width of [1024, WIDTH]) {
    await openStory(page, "components--source-items--large-numbers", "light", width);
    const radios = page.getByRole("radio");
    await expect(radios).toHaveCount(5);
    const tops = await radios.evaluateAll((all) =>
      all.map((radio) => radio.getBoundingClientRect().top),
    );
    expect(new Set(tops).size, `rows at ${width} pixels`).toBe(1);
  }
});

test("screens--select-items--mixed · DS-13: More actions keeps its size at 320 pixels", async ({
  page,
}) => {
  await openStory(page, "screens--select-items--mixed", "light", 320);
  const box = await page.getByRole("button", { name: "More actions" }).boundingBox();
  expect(box?.width).toBe(MIN_TARGET);
  expect(box?.height).toBe(MIN_TARGET);
});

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
    test(`${id} · ${themeName}`, async ({ page }) => {
      await openStory(page, id, ladleTheme, WIDTH);

      await expect(page).toHaveScreenshot(`${id}--${themeName}--${WIDTH}.png`, {
        fullPage: true,
      });

      const axe = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(axe.violations).toEqual([]);
    });
  }

  for (const width of NARROW) {
    test(`${id} · narrow · ${width}`, async ({ page }) => {
      await openStory(page, id, "light", width);
      // Only the row of lessons and a diagram scroll sideways (HOME-19).
      const cutOff = await page.evaluate(() => {
        const wide = document.documentElement.scrollWidth > window.innerWidth;
        const outside = [
          ...document.querySelectorAll("button, a, input, h1, h2, h3, p, li, strong"),
        ]
          .filter((el) => !el.closest("[data-scrolls-sideways], .sr-only, [aria-hidden=true]"))
          .filter((el) => {
            const { left, right, width } = el.getBoundingClientRect();
            return width > 0 && (left < -1 || right > window.innerWidth + 1);
          });
        return [
          ...(wide ? ["the page scrolls sideways"] : []),
          ...outside.map((el) => el.outerHTML.slice(0, 100)),
        ];
      });
      expect(cutOff, "nothing is cut off in a narrow window (HOME-19)").toEqual([]);
    });
  }

  test(`${id} · keyboard`, async ({ page }) => {
    await openStory(page, id, "light", WIDTH);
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
    await openStory(page, id, "light", WIDTH);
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
