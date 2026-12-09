import type { Block, CollectionConfig, Field } from "payload";

export const titleSharedByBlockAndLocalizedGroup = (): {
  blocks: Block[];
  collections: CollectionConfig[];
} => {
  const title: Field = { name: "title", type: "text", localized: true };
  return {
    blocks: [{ slug: "cta", fields: [title] }],
    collections: [
      {
        slug: "posts",
        fields: [{ name: "meta", type: "group", localized: true, fields: [title] }],
      },
      {
        slug: "pages",
        fields: [
          { name: "sections", type: "blocks", blockReferences: ["cta"], blocks: [] },
          {
            name: "localizedSections",
            type: "blocks",
            localized: true,
            blockReferences: ["cta"],
            blocks: [],
          },
        ],
      },
    ],
  };
};
