# Read every hint of the translator in one bubble

## Stand

apps/dev — as set up by the skill (a queued run waits for "Run now" or "Cancel"), signed in as
`admin@example.com`. The window is about 1280 px wide at the start.

## Start

- Pages → "Scenario J01", in English: in the panel "Open translations", Deutsch, Français and
  Español read `Not translated`.
- The admin theme is Light (Account → Theme).

## Steps

1. Open Pages → "Scenario J01" in English and press the translations button in the document
   header ("Open translations").
2. Untick Français and Español, so only Deutsch is ticked, and press "Translate Deutsch". The panel
   reads `Queued: Deutsch`. Do not press "Run now". Close the panel with "Close panel".
3. Hover the translations button for one second without clicking.
4. Open Pages, type `Scenario J01` into "Search by Title" and wait until the list reads `1-1 of 1`.
   If the list has no Translations column, press "Columns" and turn on "Translations".
5. Hover the `de` chip of the row "Scenario J01" for one second, then move the pointer away.
6. Above the list, hover the queued count in the run marks for one second, then hover the cross
   icon beside it for one second.
7. Hold the pointer still over the cross icon for five seconds, then press Escape.
8. Press Tab until the cross icon has the focus ring, without moving the pointer.
9. Open Account, set Theme to Dark, go back to Pages and repeat steps 5 and 6. Set Theme back to
   Light.
10. Make the browser window 800 px wide and repeat step 5 and the cross icon of step 6 once more.
11. Set Per Page to 100 and scroll the Pages list until the run marks and the cross icon are at
    the very top edge of the window. Hover the cross icon for one second.
12. Press the cross icon and then "Stop 1 run", so the queue of Pages is left empty for the other
    scenarios.

## Expect

- After step 3, one bubble opens above the translations button and reads
  `Translation in progress…`.
- After step 5, one bubble opens above the `de` chip and reads `de — queued`. Only that one box is
  on the screen: the browser draws no second, native box, and the chip has no `title` attribute.
- After step 6, the bubbles read `N documents queued` (`1 document queued` when N is 1; N is the
  number beside the queued mark) over the count, and `Cancel queued and running (M)` over the
  cross icon (M is the number of queued locales across the collection).
- Every bubble from steps 3 to 6 looks the same: a box with a 1px border, a 12px text, a small
  arrow towards its target, no wider than 280px, and wholly visible, not cut by the table cell or
  the strip. Its fill and text colour come from the admin theme: light fill and dark text under
  the Light theme.
- After step 7 the bubble over the cross icon is gone after Escape and the browser's native box
  never appeared during the five seconds.
- After step 8 the bubble over the cross icon opens without a hover, and Tab on to the next control
  closes it.
- After step 9, under the Dark theme every bubble has the same shape, border, text size, arrow and
  width as under Light, with the dark theme's fill and light text; the text is readable.
- After step 10, at 800px width the bubbles of the chip and the cross icon still open and read as
  before.
- After step 11, the bubble over the cross icon opens below the icon (`data-side="bottom"`), and
  lies wholly inside the window.
- After step 12, the run marks above the list are gone.
