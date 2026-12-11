# See a locale written by hand kept out of a run

## Stand

apps/dev — as set up by the skill.

## Start

- Pages → "Scenario A08", in Français: the Title field reads `Écrit à la main A08` and the Seo
  Title field is empty.
- In the panel "Open translations", Deutsch and Español read `Not translated`.

## Steps

1. Open Pages → "Scenario A08" in English.
2. Press the translations button in the document header ("Open translations").
3. Press the question mark beside Français's status and read the note.
4. Without changing any tick, press "Translate 2 locales".
5. The panel reads `Queued: Deutsch, Español`. Press "Run now" and wait until the run ends.
6. Switch the locale to Français and reload the page; then switch to Deutsch.

## Expect

- After step 2: Français reads `Written by hand` and `0 of 4 fields`, unticked; Deutsch and
  Español are ticked with `4 of 4 fields`; the top line reads `2 locales · 8 fields` and the
  button `Translate 2 locales`.
- After step 3: the note reads `No translation run wrote this text, and translating replaces it.`
- After step 5: Deutsch and Español read `Up to date just now`; Français still reads
  `Written by hand`.
- In Français, the Title field still reads `Écrit à la main A08` and the Seo Title field is still
  empty.
- In Deutsch, the Title field reads `de:Scenario A08`.
