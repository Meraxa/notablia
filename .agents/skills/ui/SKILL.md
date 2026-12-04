---
name: ui
description: Use before building or changing anything the user sees in apps/web (screens, components, styles, tokens, UI text) or in docs/prototypes. Sets the steps that keep notablia's UI consistent with its design system.
---

# Building notablia's UI

`docs/architecture/design-system.md` is the contract. Read it before you write UI code; its rules (DS-1 to DS-16) win over anything in this skill.

## Never work around a check

Don't disable, suppress or weaken a check to get a change through (DS-15). That means no `biome-ignore`, no skipped or loosened test, no disabled axe rule, no new token and no screenshot baseline that only hides a deviation.
If a rule seems wrong for a case, stop and ask the owner. Only an exception the owner permits for that case is allowed, with the reason in a comment next to it.

## Steps

1. **Read** the design-system page, including the component inventory. Read the guide page and prototype of the screen you are building.
2. **Reuse first.** Look for a component in the inventory and in `apps/web/src/components/` that does the job. Extend it with a variant rather than building a second one.
3. **Build with the layers:** primitives in `components/ui/` (shadcn/ui), app components in `components/`, screens in `screens/` built only from components (DS-6, DS-7).
4. **Style only with token roles** such as `bg-surface`, `text-muted` and `border-strong`: no palette names, color literals, arbitrary values or inline `style` (DS-1, DS-3). If a role is missing, propose it to the owner. Don't add it on your own.
5. **Put every text in the message catalogue** `apps/web/src/messages/en.ts` (DS-9).
6. **Add or update the Ladle story** for each component you add or change, covering every state, in both themes (DS-8). Add a new component to the inventory table in the same pull request.
7. **Check it yourself before you hand it over:**
   - `pnpm check` and `pnpm test` pass.
   - `pnpm --filter @notablia/web test:stories` passes: screenshots, axe, keyboard, touch targets and reduced motion for every story (needs Docker). For an intended visual change, run `test:stories:update` and review every changed file in `apps/web/tests/__screenshots__/` with `git diff --stat`.
   - Open the screenshots of the affected stories in Sunrise and Midnight, at 390 and 1280 pixels wide. Make sure they show the component, not an empty or loading page, and check spacing, alignment, contrast and text overflow.
   - A dialog or menu renders in a portal: check that its Midnight screenshot is really dark.
8. **Describe visual changes** in the pull request: which components look different, and why (DS-16). Update screenshot baselines only for changes you meant to make.
9. **Ask for a review** with the `ui-review` skill before the pull request is marked ready.
