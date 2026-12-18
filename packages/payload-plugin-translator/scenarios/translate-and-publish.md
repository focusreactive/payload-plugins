# Translate a published page and publish the translation

## Stand

apps/dev — as set up by the skill. Signed in as `admin@example.com`, who holds the publish right.

## Start

- Pages → "Scenario A09", in English: the header reads `Status: Published`.
- In the panel "Open translations", Français reads `Not translated`.

## Steps

1. Open Pages → "Scenario A09" in English.
2. Press the translations button in the document header ("Open translations").
3. Untick Deutsch and Español, so only Français is ticked, and press "Translate Français".
4. The panel reads `Queued: Français`. Press "Run now" and wait until Français reads `Up to date`.
5. Switch the locale to Français and reload the page.
6. Press "Publish changes".

## Expect

- After step 4: the panel footer reads `Saved as drafts — publish with Payload’s Publish.`
- After step 5: the header reads `Status: Changed — Revert to published`: the translation waits
  as a draft; the Title field reads `fr:Scenario A09`.
- After step 6: the header reads `Status: Published`, and the Title field still reads
  `fr:Scenario A09`.
