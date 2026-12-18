# Translate one field again after editing the translation

## Stand

apps/dev — as set up by the skill.

## Start

- Playgrounds → Scenario E03, in English, has in its Deep Nest block, under Panel → Panel body,
  Subheading `Panel subheading, a textarea inside group → collapsible → row (en).`
- In Français, the Subheading field is empty.

## Steps

1. Open Playgrounds → Scenario E03 and switch the locale to Français.
2. In the Deep Nest block, under Panel → Panel body, above the Subheading field, press "EN → FR"
   ("Translate Subheading from English into Français").
3. Wait until the control above the Subheading field offers "Undo" and "Again".
4. Replace the whole text of the Subheading field with `Sous-titre retouché`.
5. Press "Again".
6. Wait until the control above the Subheading field offers "Undo" and "Again" once more.

## Expect

- The Subheading field reads
  `fr:Panel subheading, a textarea inside group → collapsible → row (en).`, not
  `Sous-titre retouché`.
- The control above it offers "Undo" and "Again".
