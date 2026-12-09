import type { Block } from "payload";

import { getBlockPreviewImage } from "@/lib/utils/blockPreviewImage";
import { injectSection } from "@/lib/fields/section/injectSection";

import { logosContentFields, logosLookFields } from "./fields";
import { SECTION_LABELS } from "@/blocks/sectionLabels";

export const LogosBlock: Block = injectSection(
  {
    slug: "logos",
    interfaceName: "LogosBlock",
    ...getBlockPreviewImage("Logos"),
    labels: {
      plural: { en: "Logos", es: "Logos" },
      singular: SECTION_LABELS.logos,
    },
    fields: logosContentFields,
  },
  { lookFields: logosLookFields }
);
