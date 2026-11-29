import { BlocksFeature, lexicalEditor } from "@payloadcms/richtext-lexical";
import type { Block } from "payload";

// Blocks an editor drops into rich text. They live inside the rich text's JSON, so they are
// localized with the field that holds them and need no field-level `localized`.

const Callout: Block = {
  slug: "callout",
  labels: { plural: "Callouts", singular: "Callout" },
  fields: [
    {
      name: "tone",
      type: "select",
      defaultValue: "info",
      options: ["info", "success", "warning"],
      required: true,
    },
    { name: "title", type: "text", required: true },
    // Rich text inside a block inside rich text.
    { name: "body", type: "richText", editor: lexicalEditor() },
  ],
};

const Testimonial: Block = {
  slug: "testimonial",
  labels: { plural: "Testimonials", singular: "Testimonial" },
  fields: [
    { name: "quote", type: "textarea", required: true },
    { name: "author", type: "text", required: true },
    { name: "role", type: "text" },
  ],
};

const CallToAction: Block = {
  slug: "callToAction",
  labels: { plural: "Calls to action", singular: "Call to action" },
  fields: [
    { name: "label", type: "text", required: true },
    { name: "url", type: "text", required: true },
    {
      name: "style",
      type: "select",
      defaultValue: "primary",
      options: ["primary", "secondary"],
    },
  ],
};

const GlossaryTerm: Block = {
  slug: "glossaryTerm",
  labels: { plural: "Glossary terms", singular: "Glossary term" },
  fields: [
    { name: "term", type: "text", required: true },
    { name: "definition", type: "text" },
  ],
};

export const editorWithBlocks = lexicalEditor({
  features: ({ defaultFeatures }) => [
    ...defaultFeatures,
    BlocksFeature({ blocks: [Callout, Testimonial, CallToAction], inlineBlocks: [GlossaryTerm] }),
  ],
});
