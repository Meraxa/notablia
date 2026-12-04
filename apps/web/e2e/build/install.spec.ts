import { expect, test } from "@playwright/test";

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
});
