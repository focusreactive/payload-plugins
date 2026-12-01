import type { Field, FieldHook } from "payload";

import { contentBlocks } from "@/blocks/contentBlocks";
import { GlobalSectionSlotBlock } from "@/blocks/GlobalSectionSlot/config";
import { heroBlocks } from "@/blocks/heroBlocks";
import { getSoleRelationId } from "@/dal/getSoleRelationId";
import { generateSeoFields } from "@/lib/utils/seoFields";

const SECTIONS_OF_A_NEW_PAGE = ["content", "testimonialsList", "faq"];

const sectionsOfANewPage: FieldHook = ({ operation, value }) => {
  const holdsSections = Array.isArray(value) && value.length > 0;
  if (operation !== "create" || holdsSections) return value;
  return SECTIONS_OF_A_NEW_PAGE.map((blockType) => ({ blockType }));
};

export function createBasePageFields({ withBlocksDefaultValue = false } = {}): Field[] {
  return [
    {
      tabs: [
        {
          fields: [
            {
              // Presentational only: header/footer keep their top-level data paths. One compact
              // strip at the top of the tab (owner's decision).
              fields: [
                {
                  admin: { width: "50%" },
                  defaultValue: async () => getSoleRelationId("header"),
                  label: { en: "Header", es: "Cabecera" },
                  name: "header",
                  relationTo: "header",
                  type: "relationship",
                },
                {
                  admin: { width: "50%" },
                  defaultValue: async () => getSoleRelationId("footer"),
                  label: { en: "Footer", es: "Pie de página" },
                  name: "footer",
                  relationTo: "footer",
                  type: "relationship",
                },
              ],
              type: "row",
            },
            {
              admin: { initCollapsed: true },
              blocks: heroBlocks,
              label: { en: "Hero banner", es: "Cabecera" },
              localized: true,
              maxRows: 1,
              minRows: 1,
              name: "hero",
              required: true,
              type: "blocks",
              ...(withBlocksDefaultValue && {
                defaultValue: () => [{ blockType: "hero" }],
              }),
            },
            {
              admin: { initCollapsed: true },
              blocks: [...contentBlocks, GlobalSectionSlotBlock],
              label: { en: "Sections", es: "Secciones" },
              localized: true,
              name: "blocks",
              required: true,
              type: "blocks",
              ...(withBlocksDefaultValue && {
                hooks: { beforeValidate: [sectionsOfANewPage] },
              }),
            },
          ],
          label: { en: "Content", es: "Contenido" },
        },
        {
          fields: generateSeoFields({ generation: true }),
          label: { en: "SEO", es: "SEO" },
          localized: true,
          name: "meta",
        },
      ],
      type: "tabs",
    },
  ];
}
