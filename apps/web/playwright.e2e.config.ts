import { defineConfig, devices } from "@playwright/test";

// End-to-end tests, in three projects:
// - "stack" runs against the local stack: `aws amplifygen3 local run` starts
//   the backend in Docker and the app's dev server on :5173
//   (docs/development/environments.md). A stack that is already running is
//   used as it is; CI starts it in a step of its own.
// - "build" runs against a production build on :4173, because only a build has
//   the manifest's service worker (docs/architecture/app-shell.md). Its
//   backend address is made up: the tests answer its requests themselves
//   (e2e/build/backend.ts).
// - "stack-build" runs a production build on :4174 against the local stack,
//   for learning offline with real data (e2e/stack-build/vite.config.ts).
const BUILD_TESTS = /e2e\/build\/.*\.spec\.ts/;
const STACK_BUILD_TESTS = /e2e\/stack-build\/.*\.spec\.ts/;
// e2e/guide/ writes the user guide's screenshots: `pnpm guide:screenshots`
// (playwright.guide.config.ts), not part of the test run.
const GUIDE = /e2e\/guide\//;
// e2e/speed/ measures the app: `pnpm measure:speed` (playwright.speed.config.ts).
const SPEED = /e2e\/speed\//;

export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  // HOME-18: all projects use the same laptop-sized window.
  use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
  projects: [
    {
      name: "stack",
      testIgnore: [BUILD_TESTS, STACK_BUILD_TESTS, GUIDE, SPEED],
      use: { baseURL: "http://localhost:5173" },
    },
    {
      name: "build",
      testMatch: BUILD_TESTS,
      testIgnore: GUIDE,
      use: { baseURL: "http://localhost:4173" },
    },
    {
      name: "stack-build",
      testMatch: STACK_BUILD_TESTS,
      testIgnore: GUIDE,
      use: { baseURL: "http://localhost:4174" },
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
    {
      // The backend and the source function at paths of the build's own
      // origin, which `vite preview` passes on to the local stack.
      command:
        "pnpm exec vite build -c e2e/stack-build/vite.config.ts && pnpm exec vite preview -c e2e/stack-build/vite.config.ts",
      env: {
        AMPLIFY_BACKEND_URL: "http://localhost:4174/backend",
        AMPLIFY_BACKEND_PUBLISHABLE_KEY: "hpk_v1.local",
        VITE_SOURCES_URL: "http://localhost:4174/sources",
      },
      url: "http://localhost:4174",
      reuseExistingServer: !process.env.CI,
      timeout: 300_000,
    },
  ],
});
