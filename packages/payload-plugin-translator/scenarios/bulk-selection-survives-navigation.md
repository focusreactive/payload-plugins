# The ticked articles are kept when the editor leaves the list and comes back

## Stand

apps/dev — as set up by the skill.

## Start

- Articles list in English (`Locale: English` in the header): the button above the list reads
  `Translate`, with no count, so nothing is ticked yet.
- Row "Scenario C07" shows no `Selected` mark in the Translations column.

## Steps

1. Open Articles and switch the locale to English.
2. In "Search by Title", type `Scenario C07` and tick the row "Scenario C07".
3. Open Pages from the sidebar, then open Articles from the sidebar again. The search is now empty.
4. Press "Translate · 1" above the list.
5. Press "Clear selection" in the drawer, then close the drawer.

## Expect

- After step 3, the button above the list reads `Translate · 1`, and the row "Scenario C07" shows
  `Selected` above its chips.
- After step 4, the drawer is titled `Translate 1 article`, reads `1 selected — 1 on this page`,
  and lists `Scenario C07`.
- After step 5, the button above the list reads `Translate`, and no row shows `Selected`.
