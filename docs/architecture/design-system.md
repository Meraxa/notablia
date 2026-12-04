---
type: Explanation
title: Design system
description: notablia's look and the rules that keep the UI consistent - themes, tokens, type, components, accessibility, and the checks that enforce them.
status: draft
tags: [architecture, ui, design-system, tailwind, accessibility]
---

# Design system

This page is the single source for how notablia looks and how its UI is built.
Every change to the app's UI follows it, and agents load the `ui` skill before they start (see [Skills](#skills)).

The rules below are enforced by checks wherever a check is possible.
**A check is never disabled, suppressed or weakened to make a change pass without the owner's explicit permission** (DS-15).

## Themes

The app has two themes and follows the device's light or dark setting.
A manual choice comes with [Settings](../guide/account/settings.md).

| Theme | Mode | Mood | Palette |
| --- | --- | --- | --- |
| **Sunrise** | Light | Sunrise on a beach: calm, warm, open | Sand beige for surfaces, light sea blue, sunrise orange |
| **Midnight** | Dark | Late night: deep, quiet, a little eerie | Near-black, deep blue, purple |

Each theme fills the same [token roles](#tokens) with its own palette, so it can have its own accent.
The [style tile](../prototypes/design-system/index.html) shows both themes with real content and computes the contrast of every pairing.

| Role | Sunrise | Midnight |
| --- | --- | --- |
| `background` | `#F5EDE0` sand | `#0A0912` near-black |
| `surface` | `#FFFAF2` | `#13112A` deep blue |
| `surface-raised` | `#FFFFFF` | `#1B1838` |
| `text` | `#2B2420` | `#ECE8F7` |
| `text-muted` | `#6A5E52` | `#A9A3C9` |
| `accent` | `#B4471A` sunrise orange | `#A98BFF` violet |
| `accent-2` | `#1F6E8C` sea blue | `#74A7FF` blue |
| `focus-ring` | `#1F6E8C` sea blue | `#C3AEFF` light violet |

- **Sunrise** leads with orange, the sky. Sea blue is the second color, for progress, links and information.
- **Midnight** leads with violet. Blue is the second color.
- **Backgrounds are plain colors**, without gradients or glows, so the contrast of text never depends on where it sits.
- Every role's full value pair is in the token file.

**How the theme is chosen:** each color role holds both values as `light-dark(Sunrise, Midnight)`, and the page declares `color-scheme: light dark`, so the device's setting picks the theme.
`data-theme="sunrise"` or `data-theme="midnight"` on an element fixes the theme for it and everything inside, which the manual setting and the Ladle stories use.

**App icon and browser colors:**

- The icon is the "n" in sand (`#F5EDE0`) on sunrise orange (`#B4471A`), on a rounded square.
- The manifest's `theme_color` and `background_color` are the Sunrise background, `#F5EDE0`.
- The page's `theme-color` meta tags give the background of each theme, with a `prefers-color-scheme` media query, so the browser bar matches the app.

## Tokens

Tokens are named values for color, type, spacing, corner radius, shadows and motion.
Components use **roles**, which say what a value is for. They never use palette names, which say what a value looks like.

| Group | Roles |
| --- | --- |
| Surfaces | `background`, `surface`, `surface-raised`, `overlay` |
| Text | `text`, `text-muted`, `text-on-accent` |
| Lines | `border`, `border-strong`, `focus-ring` |
| Accents | `accent`, `accent-strong` (hover and pressed), `accent-soft` (tinted backgrounds), `accent-2`, `accent-2-soft` |
| States | `success`, `warning`, `danger`: text, icon and border colors on surfaces |
| Type | `font-ui` (system sans), `font-content` (Source Serif 4, for learning content), and a size scale from `text-xs` to `text-3xl` |
| Shape and depth | `radius-sm`, `radius-md`, `radius-lg`, `radius-full`; `shadow-sm`, `shadow-md`, both drawn in `shadow-color` |
| Motion | `duration-fast`, `duration-normal`, `ease-standard` |

Spacing uses Tailwind's single spacing unit, so every gap is a multiple of 0.25rem.

**Where tokens live:**

- `apps/web/src/styles/tokens.css` is the only place where color values appear. It defines every role for both themes as CSS custom properties.
- The app's Tailwind entry maps the roles into `@theme`, so `bg-surface` or `text-muted` become classes. Tailwind's default palette and scales are switched off.
- `pnpm tokens:sync` copies the token file to `docs/prototypes/tokens.css`, so prototypes show the real look. CI fails when the copy differs.
- Until the app has its token file, `docs/prototypes/tokens.css` holds the chosen values. The first UI foundations task copies it into the app, which is the source from then on.

## Type, icons and layout

- **UI text** uses the system sans font: no download, native on each device.
- **Learning content** (notes, quotes, concepts) uses Source Serif 4 in regular, italic and semibold, self-hosted through Fontsource and cached for offline use.
- **Icons** come from Lucide (`lucide-react`). An icon without visible text has an accessible name.
- **Nothing loads from a third-party origin:** no font or icon CDN. That keeps the app working offline and keeps visitors' addresses away from other companies.
- **Mobile first.** Phones get a bottom tab bar with three or four destinations; wide screens get a narrow side rail instead. Sessions run full-screen without either.
- **Reading width:** learning content is at most about 65 characters wide.

## Text

- The interface is in English.
- Every UI text lives in the message catalogue `apps/web/src/messages/en.ts`, never inline in components, so another language can be added without touching them.
- Texts are short, plain sentences. Buttons and headings use sentence case.

## Components

| Layer | Location | Contains |
| --- | --- | --- |
| Primitives | `apps/web/src/components/ui/` | shadcn/ui components, copied into the repository and restyled with the tokens: button, dialog, menu, input, toast and the like. Built on Radix primitives. |
| App components | `apps/web/src/components/` | notablia's own building blocks, built from primitives: the Google sign-in button, card, flip card, rating buttons, list row, navigation, offline banner. |
| Screens | `apps/web/src/screens/` | Pages, built only from components. |

Every component has a [Ladle](https://ladle.dev) story, which shows it in both themes and every state.
`pnpm --filter @notablia/web ladle` serves the catalogue locally.

### Inventory

The inventory lists every component, so nobody builds a second one for the same job.
A component joins it in the pull request that adds it.

| Component | Use for | Not for | Since |
| --- | --- | --- | --- |
| *(empty until the first components exist)* | | | |

## Rules

### Token and styling rules

| ID | Rule |
| --- | --- |
| DS-1 | Components use only token roles. Palette names and color literals (`#…`, `rgb()`, `oklch()`, …) appear only in `tokens.css`. |
| DS-2 | Tailwind's default palette, spacing, radius and shadow scales are switched off. Only notablia's tokens produce classes. |
| DS-3 | Class names contain no arbitrary values (`bg-[#123456]`, `p-[13px]`), and components set no inline `style`. |
| DS-4 | Every token role has a value in both themes. |
| DS-5 | `docs/prototypes/tokens.css` is identical to `apps/web/src/styles/tokens.css`. |

### Component rules

| ID | Rule |
| --- | --- |
| DS-6 | Buttons, links styled as buttons, form fields, dialogs, menus, popovers and toasts come from `components/ui/`. Raw `<button>`, `<input>`, `<select>`, `<textarea>` and `<dialog>` elements, and imports from `@radix-ui/*`, appear only there. |
| DS-7 | Screens are built from components. A screen defines no styled element of its own beyond layout. |
| DS-8 | Before a new component is written, the inventory is checked for one that does the job. A new component joins the inventory and gets a Ladle story in the same pull request. |
| DS-9 | UI text comes from the message catalogue. JSX contains no text literals. |

### Accessibility rules

| ID | Rule |
| --- | --- |
| DS-10 | The app meets WCAG 2.2 level AA. axe reports no violations for any story or end-to-end screen. |
| DS-11 | In both themes, every text and background pairing of the token roles has a contrast of at least 4.5:1, or 3:1 for large text, borders of controls and the focus ring. |
| DS-12 | Every interactive element shows a visible focus ring in the `focus-ring` color, and can be reached and used with the keyboard. |
| DS-13 | Touch targets are at least 44 by 44 CSS pixels. |
| DS-14 | With reduced motion requested, animations become fades or stop. Nothing flashes. |

### Changes and exceptions

| ID | Rule |
| --- | --- |
| DS-15 | No check is disabled, suppressed or weakened to make a change pass: no `biome-ignore`, no disabled axe rule, no loosened threshold, and no new token or screenshot baseline that only hides a deviation. The owner can permit an exception for one case in the pull request. The exception then carries a comment with the reason, next to it. |
| DS-16 | A pull request that changes how something looks updates the screenshot baselines on purpose and says in its description which components changed and why. |

**Why DS-15:** UI projects drift when their rules are only prose.
The checks hold the line for people and agents alike, but only while nobody works around them.

## How the rules are checked

| Check | Rules | Runs in |
| --- | --- | --- |
| Tailwind config without default scales | DS-2 | Build |
| Biome lint rules written as GritQL plugins in `biome/plugins/`: color literals and palette names outside `tokens.css`, arbitrary values, inline `style`, raw interactive elements and Radix imports outside `components/ui/`, text literals in JSX | DS-1, DS-3, DS-6, DS-9 | Pre-commit hook, CI |
| Unit tests over `tokens.css`: both themes define every role, and the contrast of every pairing | DS-4, DS-11 | CI |
| A diff of the two token files | DS-5 | CI |
| A test that every component in `components/` has a story | DS-8 | CI |
| Playwright screenshots of every story in Sunrise and Midnight, 390 and 1280 pixels wide | DS-16 | CI |
| axe on every story and every end-to-end screen, plus keyboard checks for interactive components | DS-10, DS-12, DS-13 | CI |
| A story per component with reduced motion | DS-14 | CI |
| The `ui-review` skill on each pull request that touches the UI | DS-7, DS-8, DS-15, DS-16, and what no tool can judge | Review |

## Skills

Two project skills carry this page into the agent's work:

- **`ui`** (`.agents/skills/ui/SKILL.md`): the steps for building or changing UI. Read this page and the inventory, reuse before creating, add stories, check screenshots in both themes at phone width, run axe.
- **`ui-review`** (`.agents/skills/ui-review/SKILL.md`): reviews a pull request's UI changes against these rules and the screenshots. It runs as a separate step, so it catches what the building agent talked itself into.

## Trade-offs

- **Busy markup.** Tailwind classes make components longer to read; the tokens keep them consistent.
- **Owned components.** shadcn/ui components are copies in the repository. They don't update themselves, and fixes from upstream are applied by hand.
- **Screenshot upkeep.** Every intended visual change updates baselines, and font rendering differs between machines, so screenshots are taken in CI's browser only.

## Not chosen

| Option | Why not |
| --- | --- |
| CSS Modules with custom properties | No dependency and clean markup, but every component invents class names, and styles drift more easily. |
| React Aria Components | The most thorough accessibility, but every style is written by hand. shadcn/ui's Radix primitives cover what notablia needs. |
| MUI, Mantine or Chakra | Faster start, but heavier and hard to make look like notablia. |
| Storybook | Ladle covers the catalogue with less setup and runs on Vite. |
| A `/styleguide` route in the app | It would ship catalogue code with the app. Ladle runs apart from it, without the backend. |
| Fonts from Google Fonts | Not available offline, and every page view would send the visitor's address to Google. |
| Sea blue as Sunrise's lead color, blue as Midnight's ("Tide") | Calmer and cooler. The owner chose orange and violet as the lead colors from the style tiles. |
| A sky gradient in Sunrise and a violet glow in Midnight ("Glow") | More atmosphere, but text contrast then depends on where the text sits, and every gradient needs its own contrast check. |
| Literata as the content serif | Made for long reading on screens too. The owner chose Source Serif 4 from the style tiles. |
