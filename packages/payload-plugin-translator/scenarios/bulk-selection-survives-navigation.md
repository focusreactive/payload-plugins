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
6. Tick the row "Scenario C07" again and press "Translate · 1" to open the drawer.
7. Press the list's title, outside the drawer, so the drawer slides aside.
8. Press "Translate · 1" above the list.
9. Open the drawer again, press the list's title so it slides aside, and press `Close` beside `Show · 1 selected`.
10. Open the drawer again, press the list's title so it slides aside, and press Escape.

## Expect

- After step 3, the button above the list reads `Translate · 1`, and the row "Scenario C07" shows
  `Selected` above its chips.
- After step 4, the drawer is titled `Translate 1 article`, reads `1 selected — 1 on this page`,
  and lists `Scenario C07`.
- After step 5, the button above the list reads `Translate`, and no row shows `Selected`.
- After step 7, a button `Show · 1 selected` is on screen over the drawer.
- After step 8, the drawer and the `Show · 1 selected` button are gone, and pressing "Translate · 1"
  once more opens the drawer again.
- After step 9, the drawer and the `Show · 1 selected` button are gone, the button above the list
  reads `Translate · 1`, and the focus is on it.
- After step 10, the drawer and the `Show · 1 selected` button are gone, and the focus is on the
  button above the list.
