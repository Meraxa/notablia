// @vitest-environment node
import { existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

// DS-8: every component in components/ has a Ladle story next to it.
const dir = fileURLToPath(new URL(".", import.meta.url));
const components = readdirSync(dir, { recursive: true, encoding: "utf8" }).filter(
  (file) => file.endsWith(".tsx") && !/\.(stories|test)\.tsx$/.test(file),
);

describe("components", () => {
  it("exist", () => expect(components.length).toBeGreaterThan(0));

  it.each(components)("%s has a story (DS-8)", (file) => {
    expect(existsSync(`${dir}/${file.replace(/\.tsx$/, ".stories.tsx")}`)).toBe(true);
  });
});
