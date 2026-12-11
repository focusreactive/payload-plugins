import type { Block, CollectionConfig } from "payload";

const feature: Block = {
  slug: "feature",
  labels: { plural: "Features", singular: "Feature" },
  fields: [
    { name: "title", type: "text", localized: true },
    { name: "text", type: "textarea", localized: true },
    { name: "url", type: "text" },
    {
      name: "points",
      type: "array",
      fields: [{ name: "text", type: "text", localized: true }],
    },
  ],
};

const quote: Block = {
  slug: "quote",
  labels: { plural: "Quotes", singular: "Quote" },
  fields: [
    { name: "text", type: "textarea", localized: true },
    { name: "author", type: "text" },
  ],
};

export const BlocksLab: CollectionConfig = {
  slug: "blocks-lab",
  admin: { useAsTitle: "title" },
  labels: { plural: "Blocks lab", singular: "Blocks lab" },
  fields: [
    { name: "title", type: "text", localized: true, required: true },
    {
      name: "localizedSections",
      label: "Localized blocks (own rows per locale)",
      type: "blocks",
      localized: true,
      blocks: [feature, quote],
    },
    {
      name: "sharedSections",
      label: "Shared blocks (one row for every locale)",
      type: "blocks",
      blocks: [feature, quote],
    },
  ],
};
