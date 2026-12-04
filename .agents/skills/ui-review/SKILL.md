---
name: ui-review
description: Use to review a pull request or diff that changes notablia's UI (apps/web screens, components, styles, tokens, UI text, docs/prototypes) against the design system. Run it as a separate step from the agent that wrote the change.
---

# Reviewing notablia's UI

Review against `docs/architecture/design-system.md`. Read it first; its rules (DS-1 to DS-16) are the checklist.
You are a second pair of eyes: assume the author meant well and still missed something.

## What to check

1. **Workarounds (DS-15), first and always.** Search the diff for `biome-ignore`, skipped or loosened tests, disabled axe rules, changed thresholds, new tokens that exist for one use, and screenshot baselines updated without a matching intent in the description. Changes to `biome/plugins/`, `biome.json`, `tokens.test.ts`, `stories.test.ts`, `tests/stories.spec.ts` or `playwright.config.ts` that make a check accept less count as weakening. Each is a blocking finding unless the owner permitted it in the pull request and a comment next to it gives the reason.
2. **Reuse (DS-7, DS-8).** Does a new component duplicate one in the inventory or in `apps/web/src/components/`? Is every new component in the inventory, with a story?
3. **Tokens (DS-1 to DS-3).** Only roles, no look-alike values. A role used for the wrong meaning counts too, such as `danger` for decoration or `accent` for body text.
4. **Layers (DS-6, DS-7).** Primitives in `components/ui/`, screens built from components only.
5. **Text (DS-9).** Every string from the catalogue, short and in sentence case, matching the guide page's wording.
6. **Look.** Open the screenshots of every changed story and screen in Sunrise and Midnight at 390 and 1280 pixels wide. Look for spacing off the scale, misalignment, overflow, weak contrast, and anything that doesn't match the prototype or the guide page.
7. **Accessibility (DS-10 to DS-14).** axe results, keyboard path and focus ring, touch target size, and reduced motion.

## Report

List the findings, blocking ones first. Give each one the rule ID, the file and line or the screenshot, and what to change.
Say plainly when nothing blocks.
Don't fix things yourself unless you're asked to.
