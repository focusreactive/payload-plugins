# Translate one field of the header into French

## Stand

apps/dev — as set up by the skill. The seed queues automatic translations of the header; they
stay queued, so its translations button reads `Translation in progress…`.

## Start

- Globals → Header, in English, has Announcement
  `New in December: translate your site header and footer in one click.`
- In Français, the Announcement and the Call to action Label fields are empty.

## Steps

1. Open Globals → Header and switch the locale to Français.
2. Above the Announcement field, press "Translate" ("Translate Announcement from English into
   Français").
3. Wait until the control above the field offers "Undo" and "Again".
4. Press "Save", and reload the page.

## Expect

- The Announcement field reads
  `fr:New in December: translate your site header and footer in one click.`
- The Call to action Label field is still empty: only the one field was translated.
