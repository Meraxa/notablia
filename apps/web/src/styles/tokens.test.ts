// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// DS-4, DS-5, DS-11: every color role has a value in both themes, every
// text pairing has enough contrast, and the prototypes use the same tokens.
const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const tokens = read("./tokens.css");

const COLOR_ROLES = [
  "background",
  "surface",
  "surface-raised",
  "overlay",
  "text",
  "text-muted",
  "text-on-accent",
  "border",
  "border-strong",
  "focus-ring",
  "accent",
  "accent-strong",
  "accent-soft",
  "accent-2",
  "accent-2-soft",
  "success",
  "warning",
  "danger",
  "google-surface",
  "google-border",
  "google-text",
  "shadow-color",
];

// [foreground, background, minimum ratio]
const PAIRS: [string, string, number][] = [
  ["text", "background", 4.5],
  ["text", "surface", 4.5],
  ["text", "surface-raised", 4.5],
  ["text-muted", "background", 4.5],
  ["text-muted", "surface", 4.5],
  ["text-muted", "surface-raised", 4.5],
  ["text-on-accent", "accent", 4.5],
  ["text-on-accent", "accent-strong", 4.5],
  ["accent", "background", 4.5],
  ["accent", "surface", 4.5],
  ["accent-2", "surface", 4.5],
  ["text", "accent-soft", 4.5],
  ["text-muted", "accent-soft", 4.5],
  ["accent", "accent-soft", 3],
  ["text", "accent-2-soft", 4.5],
  ["border-strong", "surface", 3],
  ["border-strong", "surface-raised", 3],
  ["focus-ring", "background", 3],
  ["focus-ring", "surface", 3],
  ["focus-ring", "surface-raised", 3],
  ["success", "surface", 4.5],
  ["success", "surface-raised", 4.5],
  ["danger", "surface-raised", 4.5],
  ["warning", "surface", 4.5],
  ["danger", "surface", 4.5],
  ["google-text", "google-surface", 4.5],
  ["google-border", "surface", 3],
];

/** Splits `light-dark(a, b)` at its top-level comma. */
function themeValues(role: string): [string, string] {
  const match = tokens.match(new RegExp(`--${role}:\\s*light-dark\\((.*)\\);`));
  if (!match) throw new Error(`--${role} is missing or lacks a value per theme`);
  let depth = 0;
  for (const [i, char] of [...match[1]].entries()) {
    if (char === "(") depth++;
    if (char === ")") depth--;
    if (char === "," && depth === 0) {
      return [match[1].slice(0, i).trim(), match[1].slice(i + 1).trim()];
    }
  }
  throw new Error(`--${role} needs two values`);
}

function rgb(value: string): number[] {
  const hex = value.match(/^#([0-9a-f]{6})$/i);
  if (hex) return [0, 2, 4].map((i) => Number.parseInt(hex[1].slice(i, i + 2), 16));
  const fn = value.match(/^rgb\((\d+) (\d+) (\d+)/);
  if (fn) return fn.slice(1, 4).map(Number);
  throw new Error(`can't read the color ${value}`);
}

function luminance(value: string) {
  const [r, g, b] = rgb(value).map((v) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string) {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

describe("tokens.css", () => {
  it.each(COLOR_ROLES)("defines --%s for Sunrise and Midnight (DS-4)", (role) => {
    const [sunrise, midnight] = themeValues(role);
    expect(() => rgb(sunrise)).not.toThrow();
    expect(() => rgb(midnight)).not.toThrow();
  });

  it("defines no color role outside the checked list", () => {
    const defined = [...tokens.matchAll(/--([a-z0-9-]+):\s*light-dark\(/g)].map((m) => m[1]);
    expect(defined.sort()).toEqual([...COLOR_ROLES].sort());
  });

  describe.each([
    ["Sunrise", 0],
    ["Midnight", 1],
  ] as const)("%s", (_theme, index) => {
    it.each(PAIRS)("%s on %s has at least %f:1 (DS-11)", (fg, bg, min) => {
      const ratio = contrast(themeValues(fg)[index], themeValues(bg)[index]);
      expect(ratio).toBeGreaterThanOrEqual(min);
    });
  });

  it("is identical to docs/prototypes/tokens.css; run `pnpm tokens:sync` (DS-5)", () => {
    expect(read("../../../../docs/prototypes/tokens.css")).toBe(tokens);
  });

  it("gives every color role except shadow-color a Tailwind class in app.css", () => {
    const app = read("./app.css");
    for (const role of COLOR_ROLES.filter((r) => r !== "shadow-color")) {
      expect(app).toContain(`var(--${role});`);
    }
  });
});
