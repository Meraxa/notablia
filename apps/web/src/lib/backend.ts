import { createClient } from "@aws-amplifygen3/backend-client-js";

type BackendClient = ReturnType<typeof createClient>;

let client: BackendClient | undefined;

/** The one Amplify backend client for the page, created on first use. */
export function backend(): BackendClient {
  if (!client) {
    client = createClient(
      import.meta.env.AMPLIFY_BACKEND_URL,
      import.meta.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY,
    );
  }
  return client;
}
