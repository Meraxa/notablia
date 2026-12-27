import { defineConfig, devices } from "@playwright/test";

// Story checks run against the built Ladle catalogue (`pnpm ladle:build`).
// Screenshots are compared only in the Playwright container, the same one CI
// uses, because font rendering differs between machines (`pnpm test:stories`).
export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  // Every core in CI. Each test mostly waits for its page, so the default of
  // half the cores leaves the runner idle.
  workers: process.env.CI ? "100%" : undefined,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  snapshotPathTemplate: "{testDir}/__screenshots__/{arg}{ext}",
  // Every pixel must match exactly. Playwright's default per-pixel threshold
  // (0.2) treats close colors as equal, and the token roles are close: Sunrise's
  // surface and background differ by less than that, so a card could change
  // size without failing the check.
  expect: { toHaveScreenshot: { maxDiffPixels: 0, threshold: 0 } },
  use: {
    baseURL: "http://localhost:61000",
    ...devices["Desktop Chrome"],
    viewport: { width: 1280, height: 800 },
  },
  webServer: {
    command: "node_modules/.bin/ladle preview --outDir dist-ladle --port 61000",
    url: "http://localhost:61000",
    reuseExistingServer: !process.env.CI,
  },
});
