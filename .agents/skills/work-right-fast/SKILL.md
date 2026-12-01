---
name: work-right-fast
description: Finish a code change in three ordered passes - make it work (run it and prove it), make it right (simplest direct implementation, no duplication, files where the package keeps them, readable names, no comments), make it fast (only with a measurement). Use before finishing any code change in this repo, or when asked to "clean up", "simplify", "tidy", "remove comments", "make this readable" or "review my change".
---

# Make it work, make it right, make it fast

Three passes over the current change (`git diff main...HEAD` plus uncommitted changes), in this order.
Do not start a pass before the previous one holds, and do not touch code outside the change.

## 1. Make it work

The change is not done until you have seen it work.

- Run what you built and walk the main scenario end to end: in `apps/dev` for a plugin, in the browser for anything with UI.
  Type-checks and unit tests passing is not this step.
- Try the obvious ways to break it: empty state, a second item, a long value, reload, the error path.
  Fix what you find now.
- Run `bun run check-types` and `bun run test` in the packages you changed.
- If you could not run it (no database, no credentials, a cloud session without a browser), say so plainly in your report and list what is unverified.

## 2. Make it right

Now that it works and you can re-check it, make it the code you would want to maintain.

1. **Simpler.**
   Ask whether a smaller, more direct implementation gives the same result: an existing helper, a Payload or platform feature, less code in another place, deleting instead of adding.
   If there is one, switch to it and re-run pass 1.
   Remove what the task does not need: options nobody passes, abstractions with one use, handling for cases that cannot happen.
2. **No duplication.**
   Before keeping a component, hook, helper or block of markup you wrote, search the package for one that already does it and use that.
   If the same logic or markup now exists twice inside the change, keep one copy.
3. **Files where they belong.**
   Follow the layout the package already has: same folders, same file naming, same place for types, styles and tests.
   Do not invent a new structure for one feature.
4. **UI that belongs in Payload.**
   If the change touches plugin admin UI, apply the `payload-plugin-ui` skill.
5. **Names.**
   A variable is named after what it holds, a function after what it does or returns, a boolean after the question it answers.
   Replace abbreviations and generic words (`data`, `result`, `handle`, `tmp`) with the domain term.
   Do not rename anything exported from a package's `src/index.ts`.
6. **Comments.**
   Remove every comment except the extremely necessary ones: a reason the code cannot show, such as an outside constraint, an invariant or a workaround, in one line.
   If a comment explained what something is or does, move that meaning into a name first.
   Tool directives (`@ts-expect-error`, `oxlint-disable-next-line`) stay.
7. **Structure.**
   Do not extract a function that only calls another function with the same arguments, and inline such wrappers where you find them in the change.
   Extract a function only when the block is reused or is a separate step.

Then repeat the checks from pass 1: behaviour must be the same as before this pass.

## 3. Make it fast

Only when there is a measured problem: a slow request, a slow render, a heavy query, a large bundle.
Without a number, change nothing here.
With a number, fix the measured hot spot, measure again, and keep the change only if the number improved.

## Report

Say what you ran and saw in pass 1, what you changed in pass 2, and anything left unverified.
