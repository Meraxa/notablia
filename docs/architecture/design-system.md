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
`data-theme="sunrise"` or `data-theme="midnight"` fixes the theme for an element and everything inside it.
The manual setting and the Ladle stories put it on `<body>` or higher, because dialogs and menus render in a portal at the end of `<body>` and would miss a theme set on a wrapper.

**App icon and browser colors:**

- The icon is an "N" in sand (`#F5EDE0`) on sunrise orange (`#B4471A`), on a rounded square.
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
| Google sign-in | `google-surface`, `google-border`, `google-text`: Google's colors for its sign-in button, used by nothing else (see [The Google sign-in button](#the-google-sign-in-button)) |
| Type | `font-ui` (system sans), `font-content` (Source Serif 4, for learning content), `font-google` (Google Sans, for the Google sign-in button only), `font-code` (the system's monospace font, for text to copy such as an access token, and for commands: `CopyField`, `CommandText` and the field of an `AnswerForm` for a command only), a size scale from `text-xs` to `text-3xl`, the weights `font-weight-normal`, `font-weight-medium` (the Google sign-in button only) and `font-weight-semibold`, and the line heights `leading-tight`, `leading-normal` and `leading-relaxed` |
| Shape and depth | `radius-sm`, `radius-md`, `radius-lg`, `radius-full`; `shadow-sm`, `shadow-md`, both drawn in `shadow-color` |
| Motion | `duration-fast`, `duration-normal`, `ease-standard` |

Spacing uses Tailwind's single spacing unit, so every gap is a multiple of 0.25rem.
`min-h-11` is the 44-pixel height of a button.

**Classes:** the color roles become Tailwind colors, so they work with every color utility (`bg-`, `text-`, `border-`, `outline-`, …).
Three roles get shorter names, because `text-text` or `border-border` would read badly:

| Role | Color name | Example classes |
| --- | --- | --- |
| `text` | `foreground` | `text-foreground` |
| `text-muted` | `muted` | `text-muted` |
| `text-on-accent` | `on-accent` | `text-on-accent` |
| `border`, `border-strong` | `line`, `line-strong` | `border-line`, `border-line-strong` |
| `focus-ring` | `focus` | `outline-focus` |
| Every other color role | its own name | `bg-surface`, `bg-accent-soft`, `text-danger` |

Type, shape and motion keep their names: `font-content`, `text-lg`, `font-semibold`, `leading-relaxed`, `rounded-md`, `shadow-md`, `duration-fast`, `ease-standard`.
The one breakpoint is `lg` (64rem): from there on, cards stand side by side (HOME-19). The widths are `max-w-sm`, `max-w-md`, `max-w-lg`, `max-w-xl` and `max-w-page` (24, 28, 40, 56 and 74rem).

**Where tokens live:**

- `apps/web/src/styles/tokens.css` is the only place where color values appear. It defines every role for both themes as CSS custom properties.
- The app's Tailwind entry `apps/web/src/styles/app.css` maps the roles into `@theme` without repeating their values. Tailwind's default palette and scales are switched off.
- `pnpm tokens:sync` copies the token file to `docs/prototypes/tokens.css`, so prototypes show the real look. A test fails when the copy differs.
- A new color role goes into `tokens.css` with both values, into the role list and contrast pairs of `tokens.test.ts`, and into `app.css`.

## Type, icons and layout

- **UI text** uses the system sans font: no download, native on each device.
- **Learning content** (notes, quotes, concepts) uses Source Serif 4 in regular, italic and semibold, self-hosted through Fontsource and cached for offline use.
- **Text to copy**, such as an access token and an agent's setup, and **commands** (EX-5) use the system's monospace font: no download, and characters are easy to tell apart.
- **Icons** come from Lucide (`lucide-react`). An icon without visible text has an accessible name.
- **Nothing loads from a third-party origin:** no font or icon CDN. That keeps the app working offline and keeps visitors' addresses away from other companies.
- **Laptop first and only.** The app is made for a window at least 1,024 pixels wide ([Home page](./home.md#laptop-only)). Below `lg`, everything stands in one column, so the page still works in a narrow window and enlarged to 400%.
- **One page, one panel.** The signed-in app is the [home page](./home.md), at most `max-w-page` wide, below a bar that stays in view. Everything else opens in the `Panel` over it.
- **Sessions, lessons and the screens that end them** fill the window, without the bar (CRS-7), in a column `max-w-xl` wide.
- **Keys are shown** on the buttons that have one, with `Key` (HOME-20).
- **Reading width:** learning content is at most about 65 characters wide.

### The Google sign-in button

The sign-in button looks the way people know it from other websites, following [Google's branding guidelines](https://developers.google.com/identity/branding-guidelines).
People recognize it at once, and Google requires it for an app to pass its verification.
It is the one place where the app shows another brand's look, as an exception the owner permitted on 2026-12-04:

- **Colors:** Google's light button in Sunrise (fill `#FFFFFF`, border `#747775`, text `#1F1F1F`) and its dark button in Midnight (fill `#131314`, border `#8E918F`, text `#E3E3E3`), as the token roles `google-surface`, `google-border` and `google-text`.
- **Logo:** Google's standard "G" in `apps/web/src/assets/google-g.svg`, cut from Google's [sign-in assets](https://developers.google.com/static/identity/images/signin-assets.zip) (the light button without text) by removing the button's fill and border. The "G" itself is unchanged, so its colors stay in that file rather than in `tokens.css`.
- **Type:** Google Sans Medium, self-hosted through Fontsource like the content serif.
- **Shape:** the pill shape, scaled to the 44-pixel touch target (Google allows scaling) and as wide as the sign-in card. The text is "Continue with Google", one of the texts Google allows.

The `Button` primitive's `google` variant draws it; only `GoogleSignInButton` uses that variant.

## Text

- The interface is in English.
- Every UI text lives in the message catalogue `apps/web/src/messages/en.ts`, never inline in components, so another language can be added without touching them.
- Texts are short, plain sentences. Buttons and headings use sentence case.
- Ladle stories may use sample text, because they show states rather than the app's wording.

## Components

| Layer | Location | Contains |
| --- | --- | --- |
| Primitives | `apps/web/src/components/ui/` | shadcn/ui components, copied into the repository and restyled with the tokens: button, dialog, menu, input, toast and the like. Built on Radix primitives. |
| App components | `apps/web/src/components/` | notablia's own building blocks, built from primitives: the Google sign-in button, card, flip card, rating buttons, list row, navigation, offline banner. |
| Screens | `apps/web/src/screens/` | Pages, built only from components. A screen sets its own width, so its Ladle story shows it as the app does. |

Every component has a [Ladle](https://ladle.dev) story, which shows it in both themes and every state.
`pnpm --filter @notablia/web ladle` serves the catalogue locally. Its light and dark switch shows Sunrise and Midnight.

A primitive can start from `pnpm dlx shadcn add <name>` in `apps/web` (configured in `components.json`).
The copy is then restyled: its colors become token roles, and any CSS variables the command adds to `app.css` are removed again.

### Inventory

The inventory lists every component, so nobody builds a second one for the same job.
A component joins it in the pull request that adds it.

| Component | Use for | Not for | Since |
| --- | --- | --- | --- |
| `Button` (`ui/button.tsx`) | Every action. `primary` for the one main action of a screen, `secondary` for the rest, `quiet` for a way out below the main action that shouldn't draw the eye, such as **Can't listen now** and **Never ask again** (SCH-25), `icon` for an icon without text (with an `aria-label`), such as Back and Account, `row` for a whole list row that opens something (only `ListRowButton`), `card` for a whole card that opens something (`SourceCard`, `AddCard`, `LessonPath`), `google` only inside `GoogleSignInButton`; `asChild` for a link that looks like a button; `aria-disabled` instead of `disabled` while it is busy with its own action, such as **Sign out** saving first, so it keeps the focus | Links to a section of the page (use `BarLink`) | UI foundations |
| `Input` (`ui/input.tsx`) | Single-line text fields, always with a `Label`; `aria-invalid` gives it the `danger` border | Longer text | UI foundations |
| `Label` (`ui/label.tsx`) | The visible name of a form field | Headings or hints | UI foundations |
| `FileButton` (`ui/file-button.tsx`) | A `Button` that opens the device's file picker for the types it accepts, such as **Choose a file**, and passes on the chosen file; its hidden file input joins the page only while the picker is open. `aria-disabled` while it checks its own file keeps the focus and opens nothing. Used through `FileField`, or on its own as **Update from a file** on a source's screen (HOST-7) | Uploads without a choice by the user | M7c |
| `AlertDialog` (`ui/alert-dialog.tsx`) | Confirming an action that can't be undone, such as signing out with unsaved reviews | Information that needs no decision | UI foundations |
| `Switch` (`ui/switch.tsx`) | A setting that is on or off and applies at once, such as **Update automatically**: `role="switch"`, its track filled with `accent` when on, in a 44-pixel target; named by `aria-labelledby` or `aria-label`. Used through `SwitchField` | A choice that applies only after a button (use `Checkbox`) or between more than two values (use `SegmentedControl`) | M6 |
| `Checkbox` (`ui/checkbox.tsx`) | The box at the start of a row that can be selected, filled with `accent` when it is, with the whole row in `accent-soft`; the row itself is the control. Used through `ListRowCheckbox` | A setting that applies at once (use `Switch`) | #186 |
| `SegmentedControl` (`ui/segmented-control.tsx`) | One choice out of a few, side by side, such as Search's policy filter: a radio group, moved through with the arrow keys, the chosen one in `accent-soft`. Each choice is as wide as its label in bold, and the room left is shared out; on a narrower screen the choices wrap to a second row. An option's `count` stands below its label, such as in **Items** (SRC-31). `showLabel` shows its name above it like a form field's, such as **Expires in** (MCP-2) | Choices whose labels don't fit side by side in the panel, or a choice that starts an action (use `Button`) | M4b |
| `Disclosure` (`ui/disclosure.tsx`) | A button that opens content in place below it and closes it again, with `aria-expanded` and a turning chevron; `ChangeItem` and `LearnCard` use it | Moving to another screen, dialogs | M4b |
| `BarLink` (`ui/bar-link.tsx`) | A link in the bar at the top to a section of the home page (HOME-2), in `accent-soft` and with `aria-current` while its section is in view. Only `TopBar` uses it | Actions (use `Button`), other websites (use `ExternalLink`) | M15 |
| `Panel` (`ui/panel.tsx`) | What opens over the home page (HOME-4 to HOME-6): at the right side, as high as the window, with a `Screen` in it. It keeps the focus inside, and gives it back to what opened it | Confirming something (use `AlertDialog`), sessions and lessons (they fill the window) | M15 |
| `Menu` (`ui/menu.tsx`) | A menu that opens below its button, with `MenuLabel` and `MenuItem`, such as the account's (HOME-3) or **More actions** for a selection (SRC-45) | A choice between values (use `SegmentedControl`) | M15 |
| `OptionList` (`ui/option-list.tsx`) | A list to choose one entry from, whose content shows beside it, such as Search's results: a radio group, moved through with the arrow keys, the chosen one in `accent-soft` | A few short choices (use `SegmentedControl`), rows that open something (use `ListRowButton`) | M15 |
| `Wordmark` (`wordmark.tsx`) | The app's name as a screen's heading: large on the account card, `sm` on a `PlainPage` | Other headings | UI foundations |
| `AccountCard` (`account-card.tsx`) | The frame of the screens before the device has an account's data (checking, sign-in, offline): the same header (wordmark and tagline), footer (invite note) and body height on each, so moving between them changes only the body. The Install button (APP-2) appears at the end of the body. `tests/account-layout.spec.ts` checks that nothing else moves. | Signed-in screens (use `Screen`) | M2 |
| `Card` (`card.tsx`) | Grouping a screen's content on the surface color; `centered` for short screens such as sign-in | Dialogs, list rows | M2 |
| `Text` (`text.tsx`) | A paragraph of UI text: `muted` for secondary text, `sm` for fine print, `semibold` for a value to notice, `3xl` for the one number a card is about, such as the share remembered (STAT-6). Long words such as email addresses wrap. | Headings, learning content | M2 |
| `Notice` (`notice.tsx`) | A short note about something that just happened or about the current state, such as a cancelled sign-in, being offline or a source the user already has; screen readers announce it. With an action when one undoes what happened, such as **Undo** after **Never ask again** (SCH-28), a `quiet` one: the border of the others has less than 3:1 on its background (DS-11) | Errors in a form field (use `TextField`), decisions (use `AlertDialog`) | M2 |
| `SignOutWarning` (`sign-out-warning.tsx`) | Asking before a sign-out that would lose unsaved reviews (ACC-11), built from `AlertDialog` | Other confirmations | M2 |
| `PauseDialog` (`pause-dialog.tsx`) | Asking how long to pause a source (SRC-20): **For a week**, **For a month**, **Until I resume** and **Cancel**, stacked, built from `AlertDialog` | Other choices | M6 |
| `LeaveLessonDialog` (`leave-lesson-dialog.tsx`) | Asking before a lesson is left, saying that its answers aren't kept (CRS-10): **Stay** and **Leave**, built from `AlertDialog` | Other confirmations | M7b |
| `RemoveDialog` (`remove-dialog.tsx`) | Asking before a source is removed, saying that its progress is kept (SRC-23), built from `AlertDialog`. For a source from a file, it asks to remove it for good, with **Export** that saves a copy and keeps the dialog open, and the export's error (HOST-12) | Other confirmations | M6 |
| `RevokeDialog` (`revoke-dialog.tsx`) | Asking before an access token is revoked (MCP-7): **Cancel** and **Revoke**, built from `AlertDialog` | Other confirmations | M7d |
| `DiscardDialog` (`discard-dialog.tsx`) | Asking before a new source from an agent is discarded (HOST-21): **Cancel** and **Discard**, built from `AlertDialog` | Removing a source the user added (use `RemoveDialog`) | M7d |
| `GoogleSignInButton` (`google-sign-in-button.tsx`) | The sign-in screen's one action, Continue with Google, in Google's look (see [The Google sign-in button](#the-google-sign-in-button)) | Any other action | M2 |
| `Screen` (`screen.tsx`) | What the panel shows, such as a source or **Settings** (HOME-4): its name, **Back** when it opened from another content of the panel, **Close**, and its cards below. Its heading takes the focus when it opens, unless its content does, such as an opened item or the row **Back** returns to (SRC-36, SRC-39). `bar` stands in its top line, which stays in view, such as a selection's text and actions (SRC-45). What takes the focus stops below the top line, however high that is | The home page (use `Section`), pages that stand alone (use `PlainPage`) | M3 |
| `TopBar` (`top-bar.tsx`) | The bar at the top of the home page (HOME-2): the app's name, the links to its sections, the search field, **Add** and the account's button. It stays in view | Sessions, lessons and the screens that end them (they fill the window) | M15 |
| `AccountMenu` (`account-menu.tsx`) | The account's button and its menu (HOME-3): the email address, whether the progress is saved (SYNC-11), **Settings**, **Agents and repositories**, **Install**, **Help** and **Sign out**, which saves first (ACC-11) | Other menus (use `Menu`) | M15 |
| `SearchBox` (`search-box.tsx`) | The search field with its results over the page (SEARCH-1 to SEARCH-15): the filter and the list, and beside it the chosen `SearchResult` | A field in a form (use `TextField`) | M15 |
| `Section` (`section.tsx`) | A part of the home page (HOME-1): its name, what belongs beside it, such as a choice, and its content | A group of content in the panel (use `Card`) | M15 |
| `PlainPage` (`plain-page.tsx`) | The frame of a page that stands alone, such as the first load: the wordmark above a narrow column | Anything after the app has started | M15 |
| `LearnCard`, `DoneCard` (`learn-card.tsx`) | **Your cards**: counts with **Start learning** first, then a short list of sources with **Learn** and a `Disclosure` for the rest (HOME-8, HOME-22); or that nothing is left, and when the next review comes (HOME-9) | Other counts (use `Stat`) | M15 |
| `FeedCard` (`feed-card.tsx`) | One of notablia's own feeds before the first source (HOME-17): what it teaches, and **Add** | Feeds in the panel (use `ListRowButton`) | M15 |
| `NextLessonCard` (`next-lesson-card.tsx`) | The next lesson beside **Your cards** (CRS-14 to CRS-16), with its first picture when the device has it | The lessons of a course (use `LessonPath`) | M15 |
| `WaitingLine` (`waiting-line.tsx`) | Something that waits for the user (HOME-10), with an icon, **Review** and **Later** | What just happened (use `Notice`) | M15 |
| `LessonPath` (`lesson-path.tsx`) | **Lessons** (HOME-11): a course's lessons in a row that scrolls sideways, finished, updated and next ones open | A course's lessons in its panel (use `LessonsCard`) | M15 |
| `SourceCard`, `AddCard` (`source-card.tsx`) | A source in **Library** (HOME-13): its sort with an icon, its title, a `ShareBar` without words, and the labels "13 today", "Update" and "Paused"; and the last card, **Add something to learn** | Rows in the panel (use `ListRowButton`) | M15 |
| `ProgressFigures` (`progress-figures.tsx`) | **Progress** (HOME-16): what was remembered, the last 30 days with the quotes, and what is coming up, side by side | A single number (use `Stat`) | M15 |
| `Key` (`key.tsx`) | The key that does the same as a button, on the button (HOME-20), hidden from screen readers | Text to type (use Markdown's code) | M15 |
| `Heading` (`heading.tsx`) | Headings: `section` for a section, or with `level={3}` a part of one such as **Everything you learn** in **Progress**, `title` for a source's title in the content serif, and `display` for a large name such as a card's term, a part of the home page (**Library**) or what the panel shows; `hidden` names a section for screen readers only | The app's name (`Wordmark`), learning content | M3 |
| `Stat` (`stat.tsx`) | A number to notice with what it counts, such as "12 to review" | Numbers inside a sentence | M3 |
| `SwitchField` (`switch-field.tsx`) | A setting that is on or off, with its label and a hint, such as a source's **Update automatically**: the label names the `Switch` and the hint describes it | Numbers (use `Stepper`) | M6 |
| `Stepper` (`stepper.tsx`) | A whole number to set with **−** and **+** within a range, with its label and a hint, such as a setting; the buttons stop at the range's ends and screen readers announce the value | Free text or long ranges (use `TextField`) | M4a |
| `List`, `ListRow` (`list.tsx`) | Rows divided by lines, each with a name and a muted detail at the end | Rows you act on (use `ListRowButton`) | M3 |
| `ListRowButton` (`list.tsx`) | A row of a `List` that opens something, such as a feed in **Add something to learn**: its name, a muted detail and a chevron, all one `row` button. `description` adds a small muted line under the name, such as a common feed's in the catalog; `content` is for something to learn, such as an item of a source: its name in the content serif, and name and description cut after two lines each; `disabled` shows the row but it can't be selected, such as the catalog offline | Rows that only show something (use `ListRow`), actions other than opening | M6 |
| `ListRowCheckbox` (`list.tsx`) | A row of a `List` that can be selected (SRC-42): the row of `ListRowButton` with `content`, with a box before the name instead of the chevron, all one checkbox, with a tint while it is selected | Rows that open something (use `ListRowButton`), a setting (use `SwitchField`) | #186 |
| `AccessTokensCard` (`access-tokens-card.tsx`) | The Access tokens card in the panel **Agents and repositories** (MCP-1 to MCP-8): what tokens are for, the user's tokens with their dates and **Revoke**, which asks with `RevokeDialog`, and **Create a token**, off at the limit; offline, a `Notice` instead of the list. After a revoke, the focus goes to the list | Other lists (use `List`) | M7d |
| `ProgressCard` (`progress-card.tsx`) | The Your progress card in the panel **Settings** (PROG-1): **Download your progress**, busy while the file is made, and a `Notice` when that fails | Exporting a source (in its panel) | M10c |
| `CopyField` (`copy-field.tsx`) | Text to copy, such as an access token or an agent's setup (MCP-3): read-only in `font-code`, wrapped anywhere, with **Copy** below it, which says "Copied" for two seconds, to screen readers too | Text to enter (use `TextField`), learning content | M7d |
| `TextField` (`text-field.tsx`) | A labelled field with an optional hint above it and an error below it, which screen readers announce, such as the feed address | Fields without a visible label | M3 |
| `FileField` (`file-field.tsx`) | A `FileButton` across the full width with an optional hint above it and an error below it, which screen readers announce, such as **Choose a file** in **Add something to learn** (HOST-1, HOST-2) | Text to enter (use `TextField`) | M7c |
| `SourceCredits` (`source-credits.tsx`) | A source's license, linked to its SPDX page, and the works it is based on: each work's title, linked to its address, and below it a muted line with its author and license (SRC-6). Shows nothing when the source names neither | Links in learning content (use `Markdown`) | M7a |
| `ExternalLink` (`external-link.tsx`) | A link to another website, such as a source's homepage: it opens in a new tab and says so to screen readers. `inline` drops the icon and the minimum size for a link inside a sentence, which only `Markdown` uses (the DS-13 exception) | Moving between the app's screens, actions (use `Button`) | M3 |
| `Markdown` (`markdown.tsx`) | Learning content written in Markdown, such as a concept's explanation, in the content serif: the subset of FEED-8, everything else as plain text, never as HTML. Its links sit inside sentences (the DS-13 exception) | UI text (use `Text`) | M3 |
| `LearnFrame` (`learn-frame.tsx`) | What fills the window in a session or a lesson (HOME-21): the button that leaves, how far the user is, and below one card with its buttons. A session of one source has its title beneath the controls with a small gap. During a quote question the title is hidden but keeps its space (HOME-23) | The home page, the panel, and the screens that end a session or a lesson | M15 |
| `LearningCard` (`learning-card.tsx`) | The card in a session or a lesson: what is learned, from its top, one step up the type scale on the laptop (`text-larger`). `FlipCard`, `WordCard`, `QuoteCard` and the cards with exercises are built on it | Anything that isn't learned (use `Card`) | M15 |
| `MainButton` (`main-button.tsx`) | The one next step below a card, such as **Show answer** or **Continue**: `primary`, centered, with its `Key` | Two or more choices side by side (use `Button`) | M15 |
| `FlipCard` (`flip-card.tsx`) | The flip card of an item from notes (EX-3), built on `LearningCard`: the source, its headline, such as a concept's term or a list's title, and, once turned over, its `NoteContent` and **Open in source**. Its `NoteFace` (what the card shows) is shared with `AnswerCard` | Content that isn't recalled | M3 |
| `CommandText` (`command-text.tsx`) | A command in `font-code`, wrapped anywhere, its spaces as they are; several stand one below the other | Text to copy (use `CopyField`), code in Markdown | M11b |
| `NoteContent` (`note-content.tsx`) | What an item from notes shows under its headline, the same on `FlipCard`, in `SearchResult` and in the changes view: a concept's explanation with its `Picture` above it and its other names; a command as `CommandText` with others that are right too; a diagram as `Diagram` with its note beside it; a list's entries, numbered when their order matters, each with its detail below; or a comparison's sides next to each other, wrapping on a phone. Its `Entries` and `Sides`, which can mark mistakes, are shared with `OrderCard` and `AskedCard` | Words (use `WordContent`), quotes (use `QuoteContent`) | M11b |
| `Diagram` (`diagram.tsx`) | A diagram drawn from its boxes and arrows (DIA-1 to DIA-6): as wide as its place, scrolling sideways where that is too narrow, with its arrows as a list for screen readers. `looks` hides, marks and corrects labels in its exercise. `DiagramWith` puts what belongs to it beside it, or below it in a narrow place (DIA-13) | Numbers over time (use `BarChart`), pictures (use `Picture`) | M11c |
| `WordCard` (`word-card.tsx`) | A word's flip card (VOC-8), built on `LearningCard`: the source, the direction and one side; once turned over, the other side, the example with its translation, the note and **Open in source**. A listening card shows only **Play** until it is turned over (VOC-18). The word's `Picture` stands above its translation (VOC-29). Its `WordFace` (what the card shows) is shared with `TypeCard`, and its `WordContent` (the translation, the example and the note) with `SearchResult` and the changes view | Other content that is recalled (use `FlipCard`) | M10a |
| `Picture` (`picture.tsx`) | An item's picture from the device (MEDIA-16): whole, never larger than its file, `word` and `small` with a word (VOC-29, VOC-30), `large` with a concept's or a lesson's text. While it isn't on the device, its description stands in its place in `accent-2-soft`, and nothing with a word (MEDIA-10) | The app's own icons and images | M11a |
| `PlayButton` (`play-button.tsx`) | **Play** next to a word: its sound from the device, each time it is selected (VOC-17). An `icon` button on the word's line, or `labelled` below it in a `SearchResult`; its name holds the word, such as "Play “thorough”". Shown only while the sound is on the device. On a listening card, a labelled "Play" alone, which doesn't name the word (VOC-18) | Sounds that start by themselves | M10b |
| `AnswerForm` (`answer-form.tsx`) | A card with an answer to type, built on `LearningCard`: what it asks, a `TextField` in the answer's language or, for a command, in `font-code`, **I don't know** and **Check**; once answered, what `TypeCard` or `AnswerCard` put below. Its `Answered` (when the card comes back and **Continue**) is shared with `SpeakCard` | Text that isn't checked (use `TextField`) | M11b |
| `AnswerCard` (`answer-card.tsx`) | A command to type, or a concept to name from its explanation without its names (EX-5 to EX-8), built on `AnswerForm` and `FlipCard`'s `NoteFace`; then "Right", when it comes back and **Continue**, or what was typed above the right answer with `RatingButtons` | Words (use `TypeCard`) | M11b |
| `Choices` (`choices.tsx`) | Entries to choose from, one below the other, named by the question they answer. After a wrong choice they are off, the right one with a `success` border and the chosen one with a `danger` border, both readable | Settings (use `RadioGroup`), actions (use `Button`) | M11b |
| `FillCard` (`fill-card.tsx`) | A diagram's hidden labels to put back into their places (DIA-7 to DIA-13), built on `AskedCard`: `Diagram` with one place marked, and beside it the question with `Choices` | Lists and comparisons (use `OrderCard` or `MatchCard`) | M11c |
| `AskedCard` (`asked-card.tsx`) | What `OrderCard`, `MatchCard` and `FillCard` share, built on `LearningCard`: the source, the title, which part is asked (EX-9), a status for screen readers after each answer (EX-13), and at the end the number of mistakes with an icon, the part with each mistake marked, when it comes back and **Continue** (EX-12) | Answers that are typed (use `AnswerForm`) | M11b |
| `OrderCard` (`order-card.tsx`) | A list to put in order (EX-10): the entries that have their place, "Which one comes next?" and `Choices`; a `Notice` after a wrong one | Lists to read (use `NoteContent`) | M11b |
| `MatchCard` (`match-card.tsx`) | Details to match to their entries, or statements to their sides (EX-11): one text at a time with `Choices`, and **Continue** after a wrong one | Lists and comparisons to read (use `NoteContent`) | M11b |
| `TypeCard` (`type-card.tsx`) | A word to type from its translation (VOC-9 to VOC-12): the word's card on an `AnswerForm`; then "Right" or "Not quite" with an icon, when the word comes back and **Continue**. A `Notice` says when another word fits too. | Commands and concepts (use `AnswerCard`) | M10a |
| `SpeakCard` (`speak-card.tsx`) | A word to say from its translation (VOC-21 to VOC-25): the word's card with **I don't know**, **Speak** and **Can't speak now**, and **Stop** while the browser listens; a `Notice` says what is going on or what was heard. Then the same end as `TypeCard`, or `RatingButtons` after two misheard tries | Voice input for anything else | M10b |
| `RatingButtons` (`rating-buttons.tsx`) | Again, Hard, Good and Easy, each with when the card comes back (SCH-1, SCH-2) | Other choices | M3 |
| `QuoteCard` (`quote-card.tsx`) | A quote to read again, built on `LearningCard`: the source, the quote in the content serif, its clip, the book or podcast with its author, the author's note and **Open in source**; after a question, how it went (QUO-7). Its `QuoteContent` (the quote, the clip, the work and the note) is shared with `SearchResult`, its `QuoteText` and `QuoteWork` with `QuoteQuestionCard` | Content that is recalled (use `FlipCard`) | M4a |
| `QuoteQuestionCard` (`quote-question.tsx`) | What a quote asks before it shows everything (QUO-4 to QUO-6): its book or episode with `Choices`, or its key phrase as a blank, on `AnswerForm` | A quote to read (use `QuoteCard`) | M11d |
| `ClipButton` (`clip-button.tsx`) | **Play the clip** below a podcast quote, and **Stop** while it plays (QUO-9, QUO-10) | The sound of a word (use `PlayButton`) | M11d |
| `ProgressBar` (`progress-bar.tsx`) | How far through a lesson's steps (CRS-7) or a session's cards (HOME-21) the user is: one segment for each, those done in `accent`, the rest in `border-strong`; a `progressbar` with a name and a value for screen readers | Counts to read (use `Text` or `Stat`), progress without a known end | M7b |
| `BarChart` (`bar-chart.tsx`) | A number for each of a row of days, such as the history and the forecast (STAT-13): bars in `accent-2`, a line with the highest number, the first and the last day named; screen readers get the days as a list | A single number (use `Stat`), parts of a whole (use `ShareBar`) | M8 |
| `ShareBar` (`share-bar.tsx`) | How a whole splits into three parts, such as a source's items (STAT-11): each part in words with a marker in its color, above a bar divided in the same order | Steps done (use `ProgressBar`), days (use `BarChart`) | M8 |
| `LessonsCard` (`lessons-card.tsx`) | A course's lessons in its panel (CRS-17, CRS-19): how many are finished, **Start** or **Continue**, and every lesson under its unit's title as a `ListRowButton` with its number, title and state; locked lessons, and the next one while paused, are `disabled` | Search results, the home page's next lesson (use `NextLessonCard`) | M7b |
| `Badge` (`badge.tsx`) | A short label next to a name, such as "Big change" (UPD-22), in `accent-soft` | Notes about what happened (use `Notice`), counts (use `Stat`) | M6 |
| `FieldChange` (`field-change.tsx`) | One changed field of an item (UPD-8): its name, its old value under **Before** with a `line-strong` line and its new one under **Now** with an `accent-2` line, as Markdown where the field is, and a command as `CommandText` | Showing an item's content (use its card content) | M6 |
| `ChangeItem` (`change-item.tsx`) | An item in the changes view (UPD-22), built on `Disclosure`: its headline in the content serif with an optional `Badge`, its content or changes opened in place, and on a changed item a **Start over** `Switch` on its row, named with the headline | Search results (use `SearchResult`) | M6 |
| `SearchResult` (`search-result.tsx`) | The opened item beside the Search results (SEARCH-11) or in the source panel (SRC-36): its headline in the content serif, content as on its card, status text and **Open in source**. Above the headline stands what the item is, such as "Card", in Search after the source's title. The parent supplies `ItemActions` and navigation | List rows (use `ListRow` or `ListRowButton`) | M4b |
| `ItemActions` (`item-actions.tsx`) | What can be done with an opened item, below its status in a `SearchResult`: **Never ask again**, or **Learn again** for a marked one (SCH-31), and in the source panel also **Start over**, which asks with `StartOverDialog` (SRC-40). Then the new status takes the focus; when a change can't be stored, a `Notice` says so | Several items at once (use `SelectItemsCard` and `SelectionBar`) | #186 |
| `StartOverDialog` (`start-over-dialog.tsx`) | Asking before an item, a selection or a source starts over, with what is lost in numbers (SCH-33, SRC-48): **Cancel** and **Start over**, built from `AlertDialog` | Other confirmations | #186 |
| `SelectItemsCard` (`select-items-card.tsx`) | The list of **Select items** in the source panel (SRC-41 to SRC-44): the filter and the state choice of `SourceItemsCard`, **Select all** and **Clear selection**, and paged items as `ListRowCheckbox`es | Reading a source's items (use `SourceItemsCard`) | #186 |
| `SelectionBar` (`selection-bar.tsx`) | What stands in the top line of **Select items** (SRC-45, SRC-46): the number selected, a `Menu` and the main action with its key, or what happened with **Undo** | What happened in a session (use `Notice`) | #186 |
| `SourceItemsCard` (`source-items-card.tsx`) | **Items** at the end of a source panel (SRC-28 to SRC-39): a filter, the learning-state choice with its numbers, the count of matches with **Select items**, and paged items as `ListRowButton`s with `content`. A word's translation stands below its name, the row's state at the end | Search's across-source results (use `SearchBox`) | #185 |
| `FeedbackButtons` (`feedback-buttons.tsx`) | **Less often**, **Fine** and **More often** under a quote, with the question they answer (RES-6) | Ratings (use `RatingButtons`) | M4a |

## Rules

### Token and styling rules

| ID | Rule |
| --- | --- |
| DS-1 | Components use only token roles. Palette names and color literals (`#…`, `rgb()`, `oklch()`, …) appear only in `tokens.css`. The one exception is Google's "G" logo in `assets/google-g.svg` (see [The Google sign-in button](#the-google-sign-in-button)). |
| DS-2 | Tailwind's default palette, spacing, radius and shadow scales are switched off. Only notablia's tokens produce classes. |
| DS-3 | Class names contain no arbitrary values (`bg-[#123456]`, `p-[13px]`), and components set no inline `style`. |
| DS-4 | Every token role has a value in both themes. |
| DS-5 | `docs/prototypes/tokens.css` is identical to `apps/web/src/styles/tokens.css`. |

### Component rules

| ID | Rule |
| --- | --- |
| DS-6 | Buttons, links styled as buttons, form fields, dialogs, menus, popovers and toasts come from `components/ui/`. Raw `<button>`, `<input>`, `<select>`, `<textarea>` and `<dialog>` elements, and imports from `radix-ui` or `@radix-ui/*`, appear only there. |
| DS-7 | Screens are built from components. A screen defines no styled element of its own beyond layout. |
| DS-8 | Before a new component is written, the inventory is checked for one that does the job. A new component joins the inventory and gets a Ladle story in the same pull request. |
| DS-9 | UI text comes from the message catalogue. JSX contains no text literals, except in Ladle stories. |

### Accessibility rules

| ID | Rule |
| --- | --- |
| DS-10 | The app meets WCAG 2.2 level AA. axe reports no violations for any story or end-to-end screen. |
| DS-11 | In both themes, every text and background pairing of the token roles has a contrast of at least 4.5:1, or 3:1 for large text, borders of controls and the focus ring. |
| DS-12 | Every interactive element shows a visible focus ring in the `focus-ring` color, and can be reached and used with the keyboard. |
| DS-13 | Buttons and other targets are at least 44 by 44 CSS pixels, also without touch: they are easy to hit. The one exception, permitted by the owner on 2026-12-06: a link inside a sentence of learning content is as big as its text, as WCAG 2.2 (2.5.8) allows for inline targets. Making it bigger would break the line it sits in. |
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
| `app.css` resets Tailwind's theme (`--*: initial`) and defines only token classes | DS-2 | Build |
| Biome lint rules written as GritQL plugins in `biome/plugins/`, for `apps/web/src/`: `no-color-literals` and `no-css-color-literals` (outside `tokens.css`), `no-arbitrary-values`, `no-inline-style`, `ui-primitives-only` (outside `components/ui/`) and `no-jsx-text` (outside stories) | DS-1, DS-3, DS-6, DS-9 | Pre-commit hook, CI |
| `tokens.test.ts`: both themes define every color role, the contrast of every pairing, the prototype copy is identical, and every role has a class | DS-4, DS-5, DS-11 | CI |
| `stories.test.ts`: every component in `components/` has a story | DS-8 | CI |
| `tests/stories.spec.ts`: nothing is cut off or scrolls sideways at 320 pixels, except the row of lessons and a diagram | HOME-19 | CI |
| `tests/stories.spec.ts` (Playwright, in the Playwright container): screenshots of every story in Sunrise and Midnight, 1,280 pixels wide, compared pixel by pixel | DS-16 | CI |
| The same spec: axe (WCAG 2.2 A and AA) on every screenshot, and for every story a keyboard pass that reaches each control with Tab, and each option of a radio group with the arrow keys, and checks its focus ring and 44-pixel target size; later axe on every end-to-end screen | DS-10, DS-12, DS-13 | CI |
| The same spec: with reduced motion, no element in a story has an animation or transition | DS-14 | CI |
| The `ui-review` skill on each pull request that touches the UI | DS-7, DS-8, DS-15, DS-16, and what no tool can judge | Review |

## Skills

Two project skills carry this page into the agent's work:

- **`ui`** (`.agents/skills/ui/SKILL.md`): the steps for building or changing UI. Read this page and the inventory, reuse before creating, add stories, check screenshots in both themes, run axe.
- **`ui-review`** (`.agents/skills/ui-review/SKILL.md`): reviews a pull request's UI changes against these rules and the screenshots. It runs as a separate step, so it catches what the building agent talked itself into.

## Trade-offs

- **Busy markup.** Tailwind classes make components longer to read; the tokens keep them consistent.
- **Owned components.** shadcn/ui components are copies in the repository. They don't update themselves, and fixes from upstream are applied by hand.
- **Screenshot upkeep.** Every intended visual change updates baselines. Font rendering differs between machines, so screenshots are taken only in the Playwright container, which needs Docker locally.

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
