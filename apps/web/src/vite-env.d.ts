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
