# An editor cannot cancel a run an admin queued

## Stand

apps/dev — as set up by the skill. Two users take turns: `admin@example.com` queues, then
`editor@example.com` (who may not act on runs other users queued) looks. Both use `dev123456`.
Queued translations wait for "Run now" or "Cancel", so the run cannot start on its own.

## Start

- Pages → "Scenario H06", in English: in the panel "Open translations", Français reads
  `Not translated`.

## Steps

1. Sign in as `admin@example.com`.
2. Open Pages → "Scenario H06" and switch the locale to English.
3. Press the translations button in the document header ("Open translations").
4. Untick Deutsch and Español, so only Français is ticked, and press "Translate Français".
   The panel reads `Queued: Français`.
5. Sign out, and sign in as `editor@example.com`.
6. Open Pages → "Scenario H06" and press the translations button in the document header.
7. Sign out, and sign in as `admin@example.com` again. Open "Scenario H06", press the
   translations button and press "Cancel · 1", so the page is left with nothing queued.

## Expect

- After step 6, the panel reads `Queued: Français`, and it has no "Cancel" button and no
  "Run now" button: the editor cannot stop or start the admin's run.
- After step 7, Français reads `Not translated`.
