# An admin cancels a run an editor queued

## Stand

apps/dev — as set up by the skill. Two users take turns: `editor@example.com` queues, then
`admin@example.com` (who may act on runs other users queued) cancels. Both use `dev123456`.
Queued translations wait for "Run now" or "Cancel", so the run cannot start on its own.

## Start

- Pages → "Scenario H05", in English: in the panel "Open translations", Français reads
  `Not translated`.
- In Français, the Title field of "Scenario H05" is empty.

## Steps

1. Sign in as `editor@example.com`.
2. Open Pages → "Scenario H05" and switch the locale to English.
3. Press the translations button in the document header ("Open translations").
4. Untick Deutsch and Español, so only Français is ticked, and press "Translate Français".
   The panel reads `Queued: Français`.
5. Sign out, and sign in as `admin@example.com`.
6. Open Pages → "Scenario H05" and press the translations button in the document header.
7. Press "Cancel · 1".
8. Reload the page and open the translations panel again.

## Expect

- After step 6, the panel reads `Queued: Français` and offers "Cancel · 1".
- After step 8, the panel reads `Translate 3 locales`, and Français reads `Not translated`: no
  run is queued.
- In Français, the Title field is still empty.
