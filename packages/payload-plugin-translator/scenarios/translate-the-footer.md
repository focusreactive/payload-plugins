# Translate the footer into French

## Stand

apps/dev — as set up by the skill.

## Start

- Globals → Footer: in the panel "Open translations", Français reads `Not translated`.
- In Français, the Copyright field is empty and Columns has no column.

## Steps

1. Open Globals → Footer and switch the locale to English.
2. Press the translations button in the document header ("Open translations").
3. Untick Español, so only Français is ticked, and press "Translate Français".
4. The panel reads `Queued: Français`. Press "Run now".
5. Wait until Français reads `Up to date`.
6. Switch the locale to Français and reload the page.

## Expect

- In the panel, Français reads `Up to date`; Español reads `Not translated` and Deutsch reads
  `Written by hand`.
- In Français, the Copyright field reads `fr:© 2026 Northwind GmbH. All rights reserved.`
- In Français, Columns has four columns, and the first one's Title reads `fr:Product`.
- In Français, the Newsletter signup section's Heading reads `fr:Stay in the loop`.
- In Deutsch, the Copyright field still reads `© 2025 Northwind GmbH. Alle Rechte vorbehalten.`
