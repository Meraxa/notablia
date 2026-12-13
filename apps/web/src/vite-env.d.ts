/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly AMPLIFY_BACKEND_URL: string;
  readonly AMPLIFY_BACKEND_PUBLISHABLE_KEY: string;
  /** The source function's URL; empty when the build has none. */
  readonly VITE_SOURCES_URL: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/** The catalog of common feeds, read from docs/feeds/ at build time (CF-3, common-feeds.ts). */
declare module "virtual:common-feeds" {
  const catalog: ReadonlyArray<{
    url: string;
    title: string;
    description: string;
    itemCount: number;
  }>;
  export default catalog;
}
