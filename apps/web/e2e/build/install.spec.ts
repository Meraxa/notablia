import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium, expect, type Page, test } from "@playwright/test";
import { messages } from "../../src/messages/en";
import { backendIs } from "./backend";

type Icon = { src: string; sizes: string; type: string; purpose?: string };

/** Reads a PNG's width and height from its header. */
function pngSize(body: Buffer) {
  return `${body.readUInt32BE(16)}x${body.readUInt32BE(20)}`;
}

test("APP-1: the app meets Chrome's and Edge's install criteria", async ({ page, request }) => {
  await page.goto("/");
  const href = await page.locator('link[rel="manifest"]').getAttribute("href");
  expect(href).not.toBeNull();
  const manifest = await (await request.get(new URL(href ?? "", page.url()).toString())).json();

  expect(manifest).toMatchObject({ name: "notablia", start_url: "/", display: "standalone" });
  const icons: Icon[] = manifest.icons;
  for (const size of ["192x192", "512x512"]) {
    expect(
      icons.some((icon) => icon.sizes === size && icon.type === "image/png"),
      size,
    ).toBe(true);
  }
  expect(icons.some((icon) => icon.purpose?.split(" ").includes("maskable"))).toBe(true);

  for (const icon of icons) {
    const response = await request.get(icon.src);
    expect(response.ok(), icon.src).toBe(true);
    expect(response.headers()["content-type"], icon.src).toBe("image/png");
    expect(pngSize(await response.body()), icon.src).toBe(icon.sizes);
  }

  // A service worker controls the page (after a reload, at the latest).
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  expect(await page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);

  // Chrome's own verdict: nothing keeps it from installing the app.
  const chrome = await page.context().newCDPSession(page);
  expect(await chrome.send("Page.getInstallabilityErrors")).toEqual({ installabilityErrors: [] });
});

/** The browser's install offer, as Chrome sends it (APP-2). */
function offerInstall(page: Page) {
  return page.evaluate(() => {
    const offer = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
      prompt: async () => {},
      userChoice: Promise.resolve({ outcome: "dismissed" }),
    });
    window.dispatchEvent(offer);
  });
}

const installButton = (page: Page) => page.getByRole("button", { name: messages.account.install });

test("APP-1, APP-3: Chrome installs the app, which opens in its own window without the Install button", async () => {
  // Installing needs the full Chromium with a profile of its own: Playwright's
  // default headless shell and its private contexts can't install apps.
  const profile = mkdtempSync(path.join(tmpdir(), "notablia-install-"));
  const context = await chromium.launchPersistentContext(profile, {
    channel: "chromium",
    baseURL: test.info().project.use.baseURL,
    viewport: test.info().project.use.viewport,
  });
  try {
    await backendIs(context, "up");
    const tab = context.pages()[0] ?? (await context.newPage());
    await tab.goto("/");
    await tab.evaluate(() => navigator.serviceWorker.ready);
    await offerInstall(tab);
    await expect(installButton(tab)).toBeVisible();

    const chrome = await context.newCDPSession(tab);
    const { appId: manifestId } = await chrome.send("Page.getAppId");
    expect(manifestId).toBeTruthy();
    // Installing this way sends no `appinstalled` event to the tab, unlike
    // Chrome's dialog, so the button's going away after an install is checked
    // by the unit test in src/lib/install.test.tsx, which sends the event.
    await chrome.send("PWA.install", { manifestId: manifestId ?? "" });

    // Opens the app in its own window, as Chrome's install dialog does for a
    // manifest with `display: standalone`.
    await chrome.send("PWA.changeAppUserSettings", {
      manifestId: manifestId ?? "",
      displayMode: "standalone",
    });
    const opened = context.waitForEvent("page");
    await chrome.send("PWA.launch", { manifestId: manifestId ?? "" });
    const app = await opened;
    // The context's routes don't reach a window Chrome opened for an app, so
    // the app window answers the backend's health check itself.
    await backendIs(app, "up");
    await app.reload();
    await expect(
      app.getByRole("button", { name: messages.signIn.continueWithGoogle }),
    ).toBeVisible();
    expect(
      await app.evaluate(() => matchMedia("(display-mode: standalone)").matches),
      "the app runs in its own window",
    ).toBe(true);

    await offerInstall(app);
    await expect(installButton(app), "the installed app never shows the button").toBeHidden();
  } finally {
    await context.close();
    rmSync(profile, { recursive: true, force: true });
  }
});
