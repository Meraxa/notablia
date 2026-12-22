import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import type { Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { defineConfig } from "vitest/config";
import { commonFeeds } from "./common-feeds.ts";
import { contentSecurityPolicy } from "./src/lib/csp.ts";

// The source function (docs/architecture/sources.md): set per environment by
// scripts/setup-amplify.sh sources; against the local stack, the local server
// on :3002 (pnpm --filter @notablia/infra sources:local).
const SOURCES_URL =
  process.env.VITE_SOURCES_URL ??
  (process.env.AMPLIFY_BACKEND_URL?.startsWith("http://localhost:") ? "http://localhost:3002" : "");

// The MCP server's address that Your new token shows (MCP-9): set per
// environment by scripts/setup-amplify.sh mcp, with `{branch}` on previews;
// against the local stack, the local server's /mcp.
const MCP_URL =
  process.env.VITE_MCP_URL ??
  (process.env.AMPLIFY_BACKEND_URL?.startsWith("http://localhost:")
    ? "http://localhost:3002/mcp"
    : "");

/**
 * Puts the Content Security Policy into index.html (APP-9), right after the
 * charset, which must stay within the first 1024 bytes. Production builds
 * only: the dev server's fast refresh runs an inline script.
 */
function csp(): Plugin {
  const CHARSET = /<meta charset="UTF-8" \/>/;
  return {
    name: "notablia-csp",
    apply: "build",
    transformIndexHtml(html) {
      if (!CHARSET.test(html)) throw new Error("index.html has no charset meta tag for the CSP");
      const policy = contentSecurityPolicy([process.env.AMPLIFY_BACKEND_URL, SOURCES_URL]);
      return html.replace(
        CHARSET,
        (charset) =>
          `${charset}\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`,
      );
    },
  };
}

export default defineConfig({
  resolve: { tsconfigPaths: true },
  plugins: [
    commonFeeds(),
    csp(),
    react(),
    tailwindcss(),
    VitePWA({
      // A new version waits until every window of the old one is closed: no
      // skipWaiting, no clientsClaim and no reload (APP-7, APP-8). The app
      // registers the service worker itself in src/main.tsx.
      registerType: "prompt",
      injectRegister: false,
      manifest: {
        name: "notablia",
        short_name: "notablia",
        description: "Brings your Markdown notes back at the right time and in the right form.",
        // The Sunrise background; index.html sets each theme's own color for the browser bar.
        theme_color: "#f5ede0",
        background_color: "#f5ede0",
        display: "standalone",
        start_url: "/",
        // Generated from public/icon.svg with `pnpm icons` (pwa-assets.config.ts); APP-1.
        icons: [
          { src: "/pwa-64x64.png", sizes: "64x64", type: "image/png" },
          { src: "/pwa-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "/pwa-512x512.png", sizes: "512x512", type: "image/png" },
          {
            src: "/maskable-icon-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        // Cache the app shell so the app opens offline.
        globPatterns: ["**/*.{js,css,html,svg,png,ico,woff2}"],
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
    "import.meta.env.VITE_SOURCES_URL": JSON.stringify(SOURCES_URL),
    "import.meta.env.VITE_MCP_URL": JSON.stringify(MCP_URL),
  },
  test: {
    environment: "jsdom",
    setupFiles: ["src/test-setup.ts"],
    // tests/ and e2e/ hold the Playwright story checks and end-to-end tests.
    exclude: ["tests/**", "e2e/**", "node_modules/**"],
  },
});
