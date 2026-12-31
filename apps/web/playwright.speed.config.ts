import { defineConfig, devices } from "@playwright/test";
import { BACKEND, BUILDS } from "./e2e/speed/account";

// Measures the app with the amounts of DEV-16 (docs/architecture/device-data.md,
// "Speed"): `pnpm measure:speed`. It prints each time next to its limit and
// isn't part of the test run, because times vary too much between machines.
export default defineConfig({
  testDir: "e2e/speed",
  timeout: 600_000,
  workers: 1,
  reporter: "line",
  use: {
    ...devices["Desktop Chrome"],
    viewport: { width: 1280, height: 800 },
    actionTimeout: 60_000,
  },
  webServer: [
    {
      // Always a build of its own, so an old one is never measured.
      command:
        "pnpm exec vite build --outDir dist-speed && pnpm exec vite preview --outDir dist-speed --port 4175 --strictPort",
      env: { AMPLIFY_BACKEND_URL: BACKEND, AMPLIFY_BACKEND_PUBLISHABLE_KEY: "hpk_v1.speed" },
      url: BUILDS.this,
      reuseExistingServer: false,
      timeout: 300_000,
    },
    // The build to compare with (docs/development/tooling.md).
    ...(BUILDS.other
      ? [
          {
            // Vite allows one preview for each project; here two builds of it run on purpose.
            command:
              'pnpm exec vite preview --outDir "$SPEED_BUILD" --port 4176 --strictPort --bypass-lock',
            url: BUILDS.other,
            reuseExistingServer: false,
          },
        ]
      : []),
  ],
});
