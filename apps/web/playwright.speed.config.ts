import { defineConfig, devices } from "@playwright/test";
import { BACKEND } from "./e2e/speed/account";

// Measures the app with the amounts of DEV-16 (docs/architecture/device-data.md,
// "Speed"): `pnpm measure:speed`. It prints each time next to its limit and
// isn't part of the test run, because times vary too much between machines.
export default defineConfig({
  testDir: "e2e/speed",
  timeout: 600_000,
  reporter: "line",
  use: {
    baseURL: "http://localhost:4175",
    ...devices["Desktop Chrome"],
    viewport: { width: 1280, height: 800 },
  },
  webServer: {
    // Always a build of its own, so an old one is never measured, unless
    // SPEED_BUILD names one to compare with.
    command: process.env.SPEED_BUILD
      ? 'pnpm exec vite preview --outDir "$SPEED_BUILD" --port 4175 --strictPort'
      : "pnpm exec vite build --outDir dist-speed && pnpm exec vite preview --outDir dist-speed --port 4175 --strictPort",
    env: { AMPLIFY_BACKEND_URL: BACKEND, AMPLIFY_BACKEND_PUBLISHABLE_KEY: "hpk_v1.speed" },
    url: "http://localhost:4175",
    reuseExistingServer: false,
    timeout: 300_000,
  },
});
