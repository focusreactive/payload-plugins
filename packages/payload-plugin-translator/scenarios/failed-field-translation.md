# See a failed field translation, and the field kept as it was

## Stand

apps/dev with TRANSLATOR_DRY_RUN=fail — every request to the translator fails with
`forced translation failure`. The target is the playground "Deep nest — draft copy (en)": pages
have no per-field control, and every `Scenario E…` playground belongs to another scenario.

## Start

- Playgrounds → "Deep nest — draft copy (en)", in English, has Title
  `Deep nest — draft copy (en)`.
- In Français, the Title field is empty.

## Steps

1. Open Playgrounds → "Deep nest — draft copy (en)" and switch the locale to Français.
2. Above the Title field, press "EN → FR" ("Translate Title from English into Français").
3. Wait 5 seconds. Do not save.

## Expect

- The control above the Title field reads `! Couldn’t translate`, and its button now reads
  `Try again`.
- Hovering `Couldn’t translate` for one second, or Tab to it, shows a `role="tooltip"` bubble with the reason
  `The translation service could not be reached. Check the connection and try again.`
- The Title field is still empty: the failure wrote nothing into it.
- "Save Draft" is still disabled: the form holds no change.
