---
type: Explanation
title: App shell
description: How the web app installs, opens without a connection, updates itself, and limits what its page may load.
status: draft
tags: [architecture, pwa, offline, service-worker]
---

# App shell

notablia is an installable web app (PWA), built with `vite-plugin-pwa` (see [Technology stack](./stack.md)).
The app shell is everything the app needs to start: its HTML, scripts, styles and icons.
A service worker caches it, so the app opens without a connection.
[Install the app](../guide/getting-started/install-the-app.md) describes what users see.

## Rules

### Install

| ID | Rule |
| --- | --- |
| APP-1 | The app meets the install criteria of Chrome and Edge: a web app manifest with name, `start_url` `/`, `display` `standalone`, and PNG icons of 192 and 512 pixels, one of them maskable, plus a service worker that controls the page. |
| APP-2 | Where the browser offers installation through the `beforeinstallprompt` event, the sign-in screen and the Account screen show an **Install** button. It opens the browser's install dialog. |
| APP-3 | The Install button is hidden when the browser doesn't offer installation, when the app already runs installed (`display-mode: standalone`), and after the user installs it. The app never opens the install dialog by itself. |

### Offline

| ID | Rule |
| --- | --- |
| APP-4 | The service worker caches the app shell, so the app starts without a connection. |
| APP-5 | When the app has no local data to start from (DEV-11) and can't reach the backend at start, it shows the offline page instead of the sign-in screen or the start screen. Without a connection the page says "You're offline. notablia needs a connection to set up this device."; with a connection it says "notablia can't be reached right now." Both have a **Try again** button. |
| APP-6 | The offline page goes away by itself: when the browser reports that it is back online, the app checks the backend again and shows the screen it would have shown at start. |

A device that holds the signed-in account's data starts from it without asking the backend, so the offline page doesn't appear there ([Device data](./device-data.md), DEV-9).
The offline page is for a device that has nothing to show yet: before the first sign-in, or before the first download.

### Updates

| ID | Rule |
| --- | --- |
| APP-7 | A new version downloads in the background while the app runs. It takes effect the next time the app starts, once every window of the old version is closed. |
| APP-8 | The app never reloads itself and never asks the user to reload for an update. |

**Why APP-7 and APP-8:** an update never interrupts a session.
An urgent fix reaches the user on the next start instead.

### Errors

| ID | Rule |
| --- | --- |
| APP-10 | When the app can't open its local database or an error breaks a screen, it shows a page instead of nothing: "notablia ran into a problem. What you've learned is still on this device." with **Reload**. |

**Why APP-10:** without it, an error leaves an empty page, which looks as if everything were gone.
The device's data are not touched, so a reload usually helps.

### Security

| ID | Rule |
| --- | --- |
| APP-9 | Every page of a production build carries a Content Security Policy. Scripts run only from the app's own files: no inline scripts and no `eval`. The page connects only to the app itself, its backend and the source function. Fonts load only from the app; images and sounds load only from the app and from media files kept on the device (`blob:`, MEDIA-12). Plugins, frames, `<base>` and form posts are refused. |

**Why APP-9:** the session sits in `localStorage` for up to a year (ACC-7), so a script that runs in the page could take it.
Feeds come from any address, and their Markdown is rendered without HTML (FEED-9); the policy is the second line of defense if a rule there is ever wrong.
Even then, a script it doesn't stop can't send what it reads to another host.
Media from feeds pass through notablia's storage and are shown from the device, so no source's host is ever allowed ([Media](./media.md)).

## Configuration

- `vite-plugin-pwa` in `apps/web/vite.config.ts` generates the manifest and the service worker.
- The service worker waits after an update instead of taking over at once: no `skipWaiting` and no automatic reload (APP-7, APP-8). `registerType: "autoUpdate"` makes a new worker take over open pages, so the configuration uses `registerType: "prompt"` with `injectRegister: false`, and `src/main.tsx` registers `/sw.js` itself in production builds. The worker's only `skipWaiting` answers a `SKIP_WAITING` message, which the app never sends.
- At start without local data (DEV-11), the app asks the backend's `/health` (the gateway's health check, sent with the publishable key, with a timeout of 10 seconds) before it checks the session (APP-5). Without a connection (`navigator.onLine` is false) it shows the offline text without asking; with a connection, any failure shows the unreachable text. The offline page uses the account card, so the header and the footer stay in place.
- The Content Security Policy (APP-9) is a `<meta http-equiv="Content-Security-Policy">` tag right after the charset in `index.html`, because Amplify Hosting sets no HTTP headers for a static site. `contentSecurityPolicy()` in `apps/web/src/lib/csp.ts` writes it, and a plugin in `apps/web/vite.config.ts` adds it to production builds with the build's backend and source function addresses (`AMPLIFY_BACKEND_URL` and `VITE_SOURCES_URL`, the same values the app uses) as the hosts the page may connect to. The dev server has no policy: React's fast refresh runs an inline script.
- The policy allows inline styles: Radix's dialogs add a `<style>` element while they are open, to keep the page from scrolling. Such styles can't reach other hosts, since images and fonts load only from the app.
- The icons are PNG files in `apps/web/public/`, generated from `icon.svg` with `pnpm --filter @notablia/web icons` (`@vite-pwa/assets-generator`, configured in `apps/web/pwa-assets.config.ts`). The maskable icon fills its square with the icon's orange and keeps the letter inside the safe zone.
- The Install button sits at the end of the account card's body on the sign-in screen, and below **Sign out** on the Account screen. Both have room for it, so its appearance a moment after loading moves nothing.

## How the rules are checked

- Unit tests check the Install button's states (APP-2, APP-3) with a simulated `beforeinstallprompt` event, and the offline page's texts and its return (APP-5, APP-6) with a simulated connection.
- End-to-end tests against a production build (the `build` project in `apps/web/playwright.e2e.config.ts`, served by `vite preview`) check that the manifest and the service worker are in place and that Chrome reports no installability errors (APP-1), that Chrome installs the app and opens it in its own window, standalone and without the Install button (APP-1, APP-3), that the app starts offline and goes on by itself once back online (APP-4 to APP-6), and that a new build waits for the next start instead of reloading an open page (APP-7, APP-8). The build gets a made-up backend address, and the tests answer its health check themselves; the update test changes the built `sw.js` as a new deployment would.
- Unit tests check that an error in a screen and a local database that can't be opened show the page of APP-10, and an end-to-end test against the production build opens the app with a database that fails.
- A unit test checks the policy's directives (APP-9), and an end-to-end test against the production build checks that the app starts under it without violations, that an injected script doesn't run and that a request to another host is refused.
- The install test uses Chrome's automation interface (`PWA.install`, `PWA.launch`) in the full Chromium with a profile of its own. It sends no `appinstalled` event, so the unit tests check that the button goes away after an install.
- The owner installs the app once on Android Chrome after each change to the manifest. The end-to-end tests can't reach Android Chrome; desktop Chrome they cover.

## Trade-offs

- **No install button on iPhone, iPad or Safari.** These browsers have no `beforeinstallprompt` event, and the guide covers only Android Chrome and desktop Chrome and Edge.
- **Updates wait for a restart.** An installed app that stays open for days keeps running the old version.
- **A policy in a `<meta>` tag can't do everything a header can.** It can't forbid framing (`frame-ancestors`) or report violations, and it covers only what loads after it.

## Not chosen

| Option | Why not |
| --- | --- |
| A "New version available, reload" prompt | It can interrupt a session, and updates are rarely urgent. |
| Only a guide page, no Install button | Installing would be easy to miss. |
| Nonces or hashes for inline styles | A static site has no server to make a nonce per page, and Radix's style element changes with the page. |
| Always checking the backend before starting | Every start would wait for the network, and the app couldn't open offline ([Device data](./device-data.md)). |
