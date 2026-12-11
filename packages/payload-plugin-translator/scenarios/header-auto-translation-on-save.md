# Saving the English header queues its automatic translation

## Stand

apps/dev — as set up by the skill. The header translates itself into Deutsch, Français and
Español whenever its English is saved. Queued runs wait for "Run now" or "Cancel", so the run
stays queued. A save while a run is already queued queues nothing, so this scenario needs the
seeded run gone: walk it after "Cancel the queued translation of the header".

## Start

- Globals → Header: in the panel "Open translations" no run is queued (no "Cancel" button).
- In Deutsch, the Announcement field reads `Neu im Sommer: Glossare für alle Tarife.`

## Steps

1. Open Globals → Header and switch the locale to English.
2. In Navigation item 01 → Child 04, change Label from `Security` to `Security and compliance`.
3. Press "Save".
4. Press the translations button in the document header ("Open translations").

## Expect

- The translations button reads `Translation in progress…`.
- Within a minute of the save, the panel reads `Queued: Deutsch, Français, Español` and offers
  "Cancel · 3".
- In Deutsch, the Announcement field still reads `Neu im Sommer: Glossare für alle Tarife.`:
  the run is only queued.
