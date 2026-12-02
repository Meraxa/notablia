import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: "auto",
      manifest: {
        name: "notablia",
        short_name: "notablia",
        description: "Brings your Markdown notes back at the right time and in the right form.",
        theme_color: "#1f6f5c",
        background_color: "#f4f1ea",
        display: "standalone",
        start_url: "/",
        icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
      },
      workbox: {
        // Cache the app shell so the app opens offline.
        globPatterns: ["**/*.{js,css,html,svg}"],
        navigateFallback: "/index.html",
      },
    }),
  ],
  // Amplify sets these for `local run` and every deployment. Both are safe in
  // browser code; anything that grants `service_role` must never be inlined.
  define: {
    "import.meta.env.AMPLIFY_BACKEND_URL": JSON.stringify(process.env.AMPLIFY_BACKEND_URL ?? ""),
    "import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY": JSON.stringify(
      process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ?? "",
    ),
  },
  test: {
    environment: "jsdom",
  },
});
