import { createClient } from "@aws-amplifygen3/backend-client-js";

type BackendClient = ReturnType<typeof createClient>;

/** The query parameter that marks a return from a failed sign-in at Google. */
export const SIGN_IN_FAILED_PARAM = "sign-in-failed";

/**
 * Adds `errorCallbackURL` to the request that starts a social sign-in. The
 * backend supports it, but the client doesn't send it, and without it a cancel
 * or an error at Google ends on the backend's own error page instead of the
 * app (docs/architecture/accounts.md, ACC-4 and ACC-5). With it, the backend
 * redirects to `<app>/?sign-in-failed&error=<reason>`.
 */
export function withErrorCallback(
  input: RequestInfo | URL,
  init: RequestInit | undefined,
  appOrigin: string,
): RequestInit | undefined {
  const url = input instanceof Request ? input.url : String(input);
  if (init?.method !== "POST" || !url.endsWith("/auth/sign-in/social")) return init;
  if (typeof init.body !== "string") return init;
  const body = JSON.parse(init.body) as Record<string, unknown>;
  body.errorCallbackURL = `${appOrigin}/?${SIGN_IN_FAILED_PARAM}`;
  return { ...init, body: JSON.stringify(body) };
}

let client: BackendClient | undefined;

/** The one Amplify backend client for the page, created on first use. */
export function backend(): BackendClient {
  if (!client) {
    client = createClient(
      import.meta.env.AMPLIFY_BACKEND_URL,
      import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY,
      {
        global: {
          fetch: (input, init) =>
            globalThis.fetch(input, withErrorCallback(input, init, window.location.origin)),
        },
      },
    );
  }
  return client;
}
