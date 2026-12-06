import { defineConfig, mergeConfig } from "vite";
import base from "../../vite.config.ts";

// A production build against the local stack, for e2e/stack-build/: the
// service worker and the CSP of a real build, with the local backend and
// source function. The local backend answers only the dev server's origin, so
// the build reaches both through paths on its own origin, which `vite preview`
// passes on, as the dev server's origin.
const DEV_SERVER = "http://localhost:5173";

const pass = (target: string, prefix: string) => ({
  target,
  rewrite: (path: string) => path.slice(prefix.length),
  headers: { origin: DEV_SERVER },
});

export default mergeConfig(
  base,
  defineConfig({
    build: { outDir: "dist-e2e-stack" },
    preview: {
      port: 4174,
      strictPort: true,
      proxy: {
        "/backend": pass("http://localhost:3001", "/backend"),
        "/sources": pass("http://localhost:3002", "/sources"),
      },
    },
  }),
);
