# See that a fresh page is not translated in any locale

## Stand

apps/dev — as set up by the skill.

## Start

- Pages → "Scenario D01" exists, and in its panel "Open translations" Deutsch, Français and
  Español read `Not translated`.

## Steps

1. Open Pages with the locale set to English.
2. If the list has no Translations column, press "Columns" and turn on "Translations".
3. Type `Scenario D01` into "Search by Title".
4. In the row "Scenario D01", hover each chip of the Translations column for one second, or Tab to it,
   wait for the hint and read the text of the bubble (`role="tooltip"`).

## Expect

- The Translations cell of "Scenario D01" holds three chips, reading `de`, `fr`, `es`.
- Their hints read `de — not translated`, `fr — not translated` and `es — not translated`.
