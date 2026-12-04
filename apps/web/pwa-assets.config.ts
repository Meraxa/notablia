import { defineConfig, minimal2023Preset } from "@vite-pwa/assets-generator/config";

// Generates the PNG icons in public/ from public/icon.svg (APP-1): `pnpm icons`.
// The maskable icon fills its square with the icon's own orange, so Android
// can crop it to any shape; the letter stays inside the safe zone.
export default defineConfig({
  headLinkOptions: { preset: "2023" },
  preset: {
    ...minimal2023Preset,
    maskable: { sizes: [512], padding: 0, resizeOptions: { background: "#b4471a" } },
    apple: { sizes: [180], padding: 0, resizeOptions: { background: "#b4471a" } },
  },
  images: ["public/icon.svg"],
});
