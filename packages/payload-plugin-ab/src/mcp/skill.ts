import { GUARD_NAME } from "../constants";

export const AB_SKILL = {
  description: "A/B tests of pages: create a variant, edit it, split traffic, stop a test.",
  body: `# A/B testing

A variant is a copy of an original page in the same collection.
It has \`_abVariantOf\` set to the original's id and its own slug \`<original slug>--<6 chars>\`.
Visitors of the original's URL are split between the original and its published variants.

## Create a variant

1. Find the original page and its id. It must not be a variant itself (\`_abVariantOf\` is empty).
2. Call \`${GUARD_NAME}_createVariant\` with \`{ collection, id }\`.
   It answers \`{ id, slug, passPercentage }\`; the new variant takes 1% of traffic.
   A draft original gives a draft variant.
3. Change the variant's content with the collection's update tool, using the variant's \`id\`.
   Never edit the original when the user asked for a variant.

## Split traffic

- Each variant has \`_abPassPercentage\`: a whole number from 1 to 99.
- All variants of one page together take 99 or less; the original keeps the rest.
- Change a share by updating the variant's \`_abPassPercentage\`, then publish the variant.
- A variant that was never published takes no traffic.

## Stop a test

Delete the variants with the collection's delete tool. Deleting the original deletes its variants too, so never do that to stop a test.

## Rules

- Do not set \`_abVariantOf\` by hand; create variants only with \`${GUARD_NAME}_createVariant\`.
- A variant cannot have variants.
- An \`{ "error": "Forbidden" }\` answer means the user lacks the right: tell them, do not retry.
- Finish by giving the user the variant's id and slug, and say whether it is a draft.
`,
};
