import type { BrowserContext, Page } from "@playwright/test";

/** The made-up backend address of the production build (playwright.e2e.config.ts). */
export const BACKEND = "http://backend.test";

/** Answers the backend's health check, or fails it as an unreachable backend would. */
export async function backendIs(target: BrowserContext | Page, state: "up" | "down") {
  await target.unroute(`${BACKEND}/**`);
  await target.route(`${BACKEND}/**`, (route) =>
    state === "up"
      ? route.fulfill({
          status: 200,
          body: "ok",
          headers: {
            "access-control-allow-origin": "*",
            "access-control-allow-headers": "apikey",
          },
        })
      : route.abort("connectionrefused"),
  );
}
