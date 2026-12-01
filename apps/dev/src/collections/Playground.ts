import type { CollectionConfig } from "payload";
import { withFieldTranslation } from "@focus-reactive/payload-plugin-translator";

import { DeepNestBlock } from "../blocks/DeepNest";
import { roleOf } from "./Users";

// Sandbox collection for stress-testing field-level translation against deeply nested layouts.
// The top-level `layout` blocks field is intentionally NOT localized (the leaves inside DeepNest
// are) — see blocks/DeepNest.ts for the rationale. Create a doc, fill the fields in `en`, save,
// switch locale, then use the per-field translate control at any depth.
// Drafts are on here and nowhere else with this depth: `pages` has versions but a flat
// shape, so this is the only place where an unpublished draft meets nested blocks.
export const Playground: CollectionConfig = {
  slug: "playground",
  access: {
    read: ({ req }) => ["admin", "editor"].includes(roleOf(req.user) ?? ""),
  },
  admin: {
    useAsTitle: "title",
  },
  fields: [
    withFieldTranslation({
      localized: true,
      name: "title",
      required: true,
      type: "text",
    }),
    {
      blocks: [DeepNestBlock],
      name: "layout",
      type: "blocks",
    },
  ],
  versions: {
    drafts: true,
  },
};
