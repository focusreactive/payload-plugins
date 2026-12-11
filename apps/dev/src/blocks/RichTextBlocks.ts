import { BlocksFeature, lexicalEditor } from "@payloadcms/richtext-lexical";
import type { Block } from "payload";

// Blocks an editor drops into rich text. Payload stores them in the rich text's JSON, localized with
// the field that holds them; `localized: true` on a leaf is what tells the translator to translate it.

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
    { name: "title", type: "text", required: true, localized: true },
    // Rich text inside a block inside rich text.
    { name: "body", type: "richText", editor: lexicalEditor(), localized: true },
  ],
};

const Testimonial: Block = {
  slug: "testimonial",
  labels: { plural: "Testimonials", singular: "Testimonial" },
  fields: [
    { name: "quote", type: "textarea", required: true, localized: true },
    { name: "author", type: "text", required: true },
    { name: "role", type: "text", localized: true },
  ],
};

const CallToAction: Block = {
  slug: "callToAction",
  labels: { plural: "Calls to action", singular: "Call to action" },
  fields: [
    { name: "label", type: "text", required: true, localized: true },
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
    { name: "term", type: "text", required: true, localized: true },
    { name: "definition", type: "text", localized: true },
  ],
};

export const richTextBlocks: Block[] = [Callout, Testimonial, CallToAction, GlossaryTerm];

export const editorWithBlocks = lexicalEditor({
  features: ({ defaultFeatures }) => [
    ...defaultFeatures,
    BlocksFeature({ blocks: [Callout, Testimonial, CallToAction], inlineBlocks: [GlossaryTerm] }),
  ],
});
