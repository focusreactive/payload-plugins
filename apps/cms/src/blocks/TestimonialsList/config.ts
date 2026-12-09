import type { Block } from "payload";

import { getBlockPreviewImage } from "@/lib/utils/blockPreviewImage";
import { injectSection } from "@/lib/fields/section/injectSection";
import {
  testimonialsListFields,
  testimonialsListLookFields,
} from "@/lib/fields/testimonialsListFields";
import { SECTION_LABELS } from "@/blocks/sectionLabels";

export const TestimonialsListBlock: Block = injectSection(
  {
    slug: "testimonialsList",
    interfaceName: "TestimonialsListBlock",
    ...getBlockPreviewImage("Testimonials"),
    labels: {
      plural: { en: "Testimonials", es: "Testimonios" },
      singular: SECTION_LABELS.testimonialsList,
    },
    fields: [...testimonialsListFields],
  },
  { lookFields: testimonialsListLookFields }
);
