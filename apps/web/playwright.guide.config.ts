import { defineConfig } from "@playwright/test";
import e2e from "./playwright.e2e.config.ts";

// Writes the user guide's screenshots into docs/guide/ from the real app
// (docs/development/documentation.md, "Prototypes"): `pnpm guide:screenshots`.
// It uses the end-to-end tests' servers and projects, at laptop width in Sunrise (HOME-18).
export default defineConfig({
  ...e2e,
  fullyParallel: false,
  // e2e/guide/<project>.spec.ts runs in the project of that name.
  projects: e2e.projects?.map(({ testIgnore: _, testMatch: __, ...project }) => ({
    ...project,
    testMatch: new RegExp(`e2e/guide/${project.name}\\.spec\\.ts`),
    use: {
      ...project.use,
      deviceScaleFactor: 1,
      colorScheme: "light",
    },
  })),
});
