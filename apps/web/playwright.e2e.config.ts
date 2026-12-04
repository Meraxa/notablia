import { defineConfig, devices } from "@playwright/test";

// End-to-end tests against the local stack: `aws amplifygen3 local run` starts
// the backend in Docker and the app's dev server on :5173 (docs/development/environments.md).
// Locally, a stack that is already running is reused.
export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { baseURL: "http://localhost:5173", ...devices["Desktop Chrome"] },
  webServer: {
    command: "aws amplifygen3 local run",
    url: "http://localhost:5173",
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
    // Show the local stack's output, so a stack that doesn't start says why.
    stdout: "pipe",
    stderr: "pipe",
  },
});
