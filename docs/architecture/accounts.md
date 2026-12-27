---
type: Explanation
title: Accounts
description: How people sign in with Google, how long a session lasts, what signing out removes, and how each environment's sign-in is set up.
status: draft
tags: [architecture, auth, google, better-auth, amplify]
---

# Accounts

notablia has no passwords of its own: people sign in with their Google account.
Sign-in runs on Amplify's managed sign-in (Better Auth), configured in `apps/web/amplify.jsonc` under `backend.auth` (see [Technology stack](./stack.md)).
[Create an account](../guide/getting-started/create-an-account.md) describes what users see.

## How sign-in works

1. The signed-out app shows the sign-in screen with one button, **Continue with Google**.
2. The button calls `auth.signIn.social({ provider: "google", callbackURL })` with the app's root as `callbackURL`. The backend answers with Google's authorize URL, and the browser goes there.
3. Google sends the browser back to the backend at `<backend URL>/auth/callback/google`. The backend creates the account on the first sign-in, starts a session and sends the browser to the app's root with a single-use code.
4. The backend client on the app's root exchanges the code for the session. The app then shows the home page.

When the user cancels at Google, or Google or the backend reports an error, the backend sends the browser to the request's `errorCallbackURL` instead: `<app>/?sign-in-failed&error=<reason>`.
Google reports a cancel as `access_denied` (ACC-4); every other reason counts as a failure (ACC-5).
The app reads the markers once on load and removes them from the address, so a reload doesn't show the note again.

The backend client doesn't send `errorCallbackURL` itself; without it, a cancel ends on the backend's own error page.
The app's client therefore adds it to the request that starts a social sign-in, through the client's `global.fetch` option (`apps/web/src/lib/backend.ts`).

The backend lives on another host than the app, so the client keeps the session in `localStorage` and sends it with each request (token mode).
The app sets `authMode: "token"` explicitly. Without it, the client would use the backend's cookie on the local stack, where app and backend share the host `localhost`, and the local stack and the end-to-end tests would run another mode than production.

## How sign-out works

1. If the device holds reviews that haven't reached the account (DEV-4), the app uploads them first, and asks only when that fails (ACC-11).
2. The client sends the sign-out to the backend and drops the session it keeps, even when the request fails.
3. If the request can't reach the backend, the app keeps the session token in `localStorage` (`notablia.pending-sign-out`) and sends the sign-out again at each start and whenever the browser reports that it is back online, until the backend answers (ACC-12). The app's client notices the failed request through the client's `global.fetch` option.
4. The app deletes the account's data from the device (ACC-10): every IndexedDB database, every Cache Storage cache except the service worker's app shell (`workbox-precache-*`), and every `localStorage` key that starts with `notablia.`, except the pending sign-out.
5. The app shows the sign-in screen.

`notablia.account` holds the account whose data is on the device: its ID, name and email address. The account menu shows the address when the app starts without the backend ([Device data](./device-data.md), DEV-9).
When a different account signs in, or the entry can't be read, the app deletes that data first (ACC-8).

The client keeps the session under `notablia-auth:session` (its `storageKey` option), outside the `notablia.` prefix, so deleting another account's data at sign-in keeps the session that sign-in just created. A sign-out deletes it with the client's own sign-out.

## Rules

### Sign-in

| ID | Rule |
| --- | --- |
| ACC-1 | Google is the only sign-in method users see. The app shows no password form in any environment. |
| ACC-2 | Only Google accounts on the test-user list of the production Google client can sign in. The client stays in Google's Testing mode, so Google refuses every other account before notablia sees it. notablia keeps no allowlist of its own. |
| ACC-3 | The first sign-in with a Google account creates the notablia account. Every later sign-in with the same Google account signs in to that account. |
| ACC-4 | When the user cancels at Google, the app shows the sign-in screen with the note "Sign-in was cancelled." |
| ACC-5 | When sign-in fails for any other reason, such as an error from Google or the backend, the app shows the sign-in screen with the note "Signing in didn't work. Please try again." |
| ACC-6 | After a successful sign-in, the app shows the home page. The account button in the bar opens the account menu (HOME-3), with the account's email address, its sync status (SYNC-11), **Install** where offered (APP-2) and **Sign out**. **Settings** opens the panel with [Settings](./settings.md) and the [progress file](./progress-file.md). **Agents and repositories** opens the panel with access tokens ([MCP server](./mcp-server.md#access-tokens), MCP-1). |

### Session

| ID | Rule |
| --- | --- |
| ACC-7 | A session lasts 365 days and is extended to 365 days again whenever the app uses it, at most once a day. A device stays signed in until the user signs out or doesn't open the app for a year. |
| ACC-8 | When the backend no longer accepts the session, for example because it expired, the app shows the sign-in screen. Local data stays on the device. If a different account signs in next, the previous account's local data is deleted first. |

### Sign-out

| ID | Rule |
| --- | --- |
| ACC-9 | Signing out ends the session of this device only. Other devices stay signed in. |
| ACC-10 | Signing out deletes the account's data from the device: the local database and any cached user content. The cached app shell stays, so the sign-in screen still opens offline. |
| ACC-11 | If the device holds reviews that haven't reached the account (DEV-4), **Sign out** first uploads them (SYNC-1) and says "Saving your progress…" meanwhile. If that fails or there is no connection, it asks: "N reviews haven't been saved to your account yet. If you sign out now, they are lost." with **Sign out anyway** and **Cancel**. Without unsaved reviews, or once they are saved, signing out asks nothing. |
| ACC-12 | Signing out without a connection signs the device out at once (ACC-10). The app keeps only what it needs to end the session on the backend, and ends it on the next connection. |

**Why ACC-10:** a shared or lent device keeps nothing of the account.
Local data mirrors the account in the cloud, so signing in again brings it back.
Only reviews that never reached the cloud can be lost, and ACC-11 makes that a deliberate choice.

Reviews reach the account while the app is open ([Sync](./sync.md)), so ACC-11 asks only when the device has been offline since its last reviews, or the upload fails.

### Environments

| ID | Rule |
| --- | --- |
| ACC-13 | Production allows Google sign-in only. |
| ACC-14 | The local stack and preview allow Google sign-in and email and password with sign-up turned off. Password accounts exist only as test users created with the CLI, and tests sign in through the backend client, not through the app's screens. |
| ACC-15 | Production and the other environments use separate Google OAuth clients. A development secret can't be used to sign in to production. |

## Configuration

`backend.auth` at the root of `amplify.jsonc` is what the local stack and preview run.
`env.production.backend.auth` replaces it for production.
Both set:

- `appName`: `notablia`, shown on Google's consent screen and in emails
- `socialProviders.google`: the client ID and `clientSecret` as `${env:GOOGLE_CLIENT_SECRET}`
- `session`: `expiresIn` 31536000 (365 days, the most the managed sign-in allows) and `updateAge` 86400 (one day) (ACC-7)

The root block also keeps `"emailAndPassword": { "enabled": true, "disableSignUp": true }` (ACC-14).
The production block sets `"emailAndPassword": { "enabled": false }` (ACC-13).

Deployments from git don't read `amplify.jsonc`, so `scripts/setup-amplify.sh auth` stores each environment's block on that environment: the `env.<env>.backend.auth` block where there is one, the root block otherwise (see [Infrastructure](./infrastructure.md)).
A stored block takes effect with the environment's next deployment, so it is stored before the pull request that needs it is merged.

The managed sign-in has no setting that stops a social provider from creating accounts: a provider takes only `clientId` and `clientSecret`, and there are no sign-up hooks.
Migrations can't add triggers to `auth."user"` either.
That is why ACC-2 relies on Google's Testing mode.

## Setup outside files

These settings live outside the repository, like Amplify's:

| Google OAuth client | Used by | Authorized redirect URIs |
| --- | --- | --- |
| `notablia local` | The local stack and preview | `http://localhost:3001/auth/callback/google`, plus `<backend URL>/auth/callback/google` for each preview branch that needs Google sign-in |
| `notablia production` | Production | `<production backend URL>/auth/callback/google` |

- Both clients are of type **Web application**, in the Google Cloud project `notablia`, and have no authorized JavaScript origins.
- The consent screen (Google Auth Platform) has the audience **External** and the publishing status **Testing**. Its test-user list is the list of people who can use notablia (ACC-2). Google allows at most 100 test users.
- Each preview branch has its own backend URL, and Google accepts only exact redirect URIs. Google sign-in on a preview therefore works only after that branch's URI is added by hand. Tests don't need it (ACC-14).
- **Secrets:** each client's secret is stored as the backend secret `GOOGLE_CLIENT_SECRET` of its environment: `printf %s "$SECRET" | aws amplifygen3 var set GOOGLE_CLIENT_SECRET --secret --scope BACKEND --env <env>`. Locally it goes into `apps/web/.secrets/client_secrets.env`, which git ignores. Google shows a client secret in full only when it is created.
- `aws amplifygen3 backend info -e <env>` prints a backend URL (`BackendUrl`).

## How the rules are checked

- End-to-end tests run against the local stack, sign in as a CLI-created test user through the backend client (ACC-14) and check ACC-6 and ACC-8 to ACC-12. ACC-12 runs with the sign-out request cut off, as if offline. ACC-11 is checked after a first session, whose reviews aren't saved to the account yet, besides the warning's Ladle story and a unit test.
- ACC-4 and ACC-5 are checked with the Google redirect replaced by a stub that returns an error.
- ACC-2, ACC-3 and ACC-13 depend on Google and the deployed config. The owner checks them by hand after each change to the auth config: a sign-in with a test user works, and one with another Google account is refused.

## Trade-offs

- **Google's warning.** While the consent screen is in Testing mode, Google shows "Google hasn't verified this app" on every sign-in.
- **Inviting someone happens in Google Cloud.** A new user is added to the test-user list in the Google Cloud console, not in notablia.
- **Anyone on the test-user list gets an account.** There is no second gate in notablia.
- **Open registration ends Google's gate.** Publishing the consent screen lets every Google account sign in, so ACC-2 no longer limits who gets an account.
- **Signing out anyway loses unsaved reviews.** Reviews that never reached the account are deleted with the device's data.

## Not chosen

| Option | Why not |
| --- | --- |
| An allowlist checked when the account is created | The managed sign-in can't refuse new accounts from a social provider, and migrations can't add triggers to `auth."user"`. |
| An allowlist table checked by row-level security | It works, but accounts would still be created for anyone with a Google account. Testing mode refuses them at Google, at no cost. |
| Amplify's Managed Sign-in Page | It has Amplify's look instead of notablia's, and adds a redirect. notablia's own screen needs one button. |
| Sessions that end after a period without use | A laptop without a connection or a break from learning would sign the user out. |
| One Google OAuth client for every environment | A leaked development secret would reach production. |
