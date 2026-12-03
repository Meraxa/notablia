import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    // site.test.ts checks the built site; build it once first.
    globalSetup: ["test/build-site.ts"],
  },
});
