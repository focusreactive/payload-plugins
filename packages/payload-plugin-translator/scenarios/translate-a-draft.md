# Translate a draft page and see it stay a draft

## Stand

apps/dev — as set up by the skill.

## Start

- Pages → "Scenario A06", in English: the header reads `Status: Draft`, and the Versions tab reads
  `Versions 1`.
- In the panel "Open translations", Français reads `Not translated`.

## Steps

1. Open Pages → "Scenario A06" in English.
2. Press the translations button in the document header ("Open translations").
3. Untick Deutsch and Español, so only Français is ticked, and press "Translate Français".
4. The panel reads `Queued: Français`. Press "Run now" and wait until Français reads `Up to date`.
5. Switch the locale to Français and reload the page.

## Expect

- The panel footer reads `Saved as drafts — publish with Payload’s Publish.`
- In Français, the header reads `Status: Draft`, and Publish changes is still offered.
- In Français, the Title field reads `fr:Scenario A06` and the Seo Title field
  `fr:Scenario A06 SEO`.
- The Versions tab reads `Versions 2`.
