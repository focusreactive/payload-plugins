import type { Block, GlobalConfig } from "payload";

const SocialLinksBlock: Block = {
  fields: [
    {
      fields: [
        {
          name: "platform",
          options: ["linkedin", "github", "x", "youtube", "instagram"],
          required: true,
          type: "select",
        },
        { name: "url", required: true, type: "text" },
      ],
      name: "links",
      type: "array",
    },
  ],
  labels: { plural: "Social links", singular: "Social links" },
  slug: "socialLinks",
};

const NewsletterBlock: Block = {
  fields: [
    { localized: true, name: "heading", required: true, type: "text" },
    { localized: true, name: "description", type: "textarea" },
    { localized: true, name: "buttonLabel", required: true, type: "text" },
  ],
  labels: { plural: "Newsletter signups", singular: "Newsletter signup" },
  slug: "newsletter",
};

const TextBlock: Block = {
  fields: [{ localized: true, name: "content", required: true, type: "richText" }],
  labels: { plural: "Text blocks", singular: "Text" },
  slug: "footerText",
};

export const Footer: GlobalConfig = {
  fields: [
    {
      fields: [
        { localized: true, name: "title", required: true, type: "text" },
        {
          fields: [
            { localized: true, name: "label", required: true, type: "text" },
            { name: "link", required: true, type: "text" },
          ],
          name: "links",
          type: "array",
        },
      ],
      localized: true,
      name: "columns",
      type: "array",
    },
    { blocks: [SocialLinksBlock, NewsletterBlock, TextBlock], name: "sections", type: "blocks" },
    { localized: true, name: "legal", type: "richText" },
    { localized: true, name: "copyright", type: "text" },
  ],
  label: "Footer",
  slug: "footer",
  versions: { drafts: true },
};
