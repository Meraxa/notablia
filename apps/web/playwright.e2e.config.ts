import { defineConfig, devices } from "@playwright/test";

// End-to-end tests, in two projects:
// - "stack" runs against the local stack: `aws amplifygen3 local run` starts
//   the backend in Docker and the app's dev server on :5173
//   (docs/development/environments.md). A stack that is already running is
//   used as it is; CI starts it in a step of its own.
// - "build" runs against a production build on :4173, because only a build has
//   the manifest's service worker (docs/architecture/app-shell.md). Its
//   backend address is made up: the tests answer its requests themselves
//   (e2e/build/backend.ts).
const BUILD_TESTS = /e2e\/build\/.*\.spec\.ts/;
// e2e/guide/ writes the user guide's screenshots: `pnpm guide:screenshots`
// (playwright.guide.config.ts), not part of the test run.
const GUIDE = /e2e\/guide\//;

export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  projects: [
    {
      name: "stack",
      testIgnore: [BUILD_TESTS, GUIDE],
      use: { baseURL: "http://localhost:5173", ...devices["Desktop Chrome"] },
    },
    {
      name: "build",
      testMatch: BUILD_TESTS,
      testIgnore: GUIDE,
      use: { baseURL: "http://localhost:4173", ...devices["Desktop Chrome"] },
    },
  ],
  webServer: [
    {
      command: "aws amplifygen3 local run",
      url: "http://localhost:5173",
      reuseExistingServer: true,
      timeout: 300_000,
    },
    {
      // The source function as a local server (docs/architecture/sources.md);
      // it may fetch feeds the tests serve on localhost.
      command: "pnpm --filter @notablia/infra sources:local",
      env: { SOURCES_ALLOW_LOCAL_FEEDS: "1" },
      url: "http://localhost:3002/health",
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      command: "pnpm build && pnpm preview --port 4173 --strictPort",
      env: { AMPLIFY_BACKEND_URL: "http://backend.test", AMPLIFY_BACKEND_PUBLISHABLE_KEY: "e2e" },
      url: "http://localhost:4173",
      reuseExistingServer: !process.env.CI,
      timeout: 300_000,
    },
  ],
});
