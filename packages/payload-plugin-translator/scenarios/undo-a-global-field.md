# Undo the translation of one header field

## Stand

apps/dev — as set up by the skill.

## Start

- Globals → Header, in English, has Announcement
  `New in December: translate your site header and footer in one click.`
- In Deutsch, the Announcement field reads `Neu im Sommer: Glossare für alle Tarife.`

## Steps

1. Open Globals → Header and switch the locale to Deutsch.
2. Above the Announcement field, press "EN → DE" ("Translate Announcement from English into
   Deutsch").
3. Wait until the Announcement field reads
   `de:New in December: translate your site header and footer in one click.` and the control
   above it offers "Undo" and "Again".
4. Press "Undo". Do not save.

## Expect

- The Announcement field reads `Neu im Sommer: Glossare für alle Tarife.` again.
- The control above it reads `EN → DE` again, without "Undo" or "Again".
