# Translate one field nested in a group, a collapsible and a row

## Stand

apps/dev — as set up by the skill.

## Start

- Playgrounds → Scenario E01, in English, has in its Deep Nest block, under Panel → Panel body,
  Heading `Panel heading (en)` and Subheading
  `Panel subheading, a textarea inside group → collapsible → row (en).`
- In Français, the Title, Heading and Subheading fields are empty.

## Steps

1. Open Playgrounds → Scenario E01 and switch the locale to Français.
2. In the Deep Nest block, under Panel → Panel body, above the Heading field, press "EN → FR"
   ("Translate Heading from English into Français").
3. Wait until the Heading field reads `fr:Panel heading (en)` and the control above it offers
   "Undo" and "Again".
4. Press "Save Draft", and reload the page. ("Publish changes" is refused here: the French Title is
   required and empty.)

## Expect

- The Heading field reads `fr:Panel heading (en)`.
- The Subheading field beside it is still empty: only the one field was translated.
- The control above the Heading field reads `EN → FR`, without "Undo" or "Again".
