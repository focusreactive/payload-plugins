import { GUARD_NAME } from "../constants";

const CREATE_VARIANT = `${GUARD_NAME}_createVariant`;

export const AB_SKILL = {
  description: "A/B tests of pages: create a variant, edit it, split traffic, stop a test.",
  body: `# A/B testing

Use this when the user wants to test another version of a page against the current one.

## How it works

- A variant is a copy of an original page, in the same collection.
- A variant has \`_abVariantOf\` set to the original's id, and the slug \`<original slug>--<6 characters>\`.
- Visitors of the original's URL are split between the original and its published variants.

## Create a variant

1. Find the original page and its id.
   It must not be a variant itself: its \`_abVariantOf\` is empty.
2. Call \`${CREATE_VARIANT}\` with \`{ collection, id }\`.
   It answers \`{ id, slug, passPercentage }\`, and the new variant takes 1% of the traffic.
   A draft original gives a draft variant.
3. Change the variant's content with the collection's update tool and the variant's \`id\`.
   Never change the original when the user asked for a variant.

## Split traffic

- Each variant has \`_abPassPercentage\`, a whole number from 1 to 99.
- The variants of one page take 99 or less together, and the original keeps the rest.
- To change a share, update the variant's \`_abPassPercentage\` and publish the variant.
- A variant that was never published takes no traffic.

## Stop a test

Delete the variants with the collection's delete tool.
Never delete the original to stop a test: that deletes the page and all its variants.

## Rules

- Create variants only with \`${CREATE_VARIANT}\`, never by setting \`_abVariantOf\` yourself.
- A variant cannot have variants.
- Publishing a variant or a share changes what live visitors see, so ask the user before you publish.
- \`{ "error": "Forbidden" }\` means the user may not do this, and \`{ "error": "Not found" }\` that they cannot see the page: tell the user and do not retry.
- Finish with the variant's id and slug, and say whether it is a draft or published.
`,
};
