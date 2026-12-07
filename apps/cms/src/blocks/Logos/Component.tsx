import { Logos } from "./ui";
import { AlignVariant } from "./ui/types";
import type { ILogoItem } from "./ui/types";
import React from "react";

import { resolveLocale } from "@/lib/utils/resolveLocale";
import { SectionContainer } from "@/components/shared";
import { prepareMediaProps } from "@/lib/adapters/prepareMediaProps";
import { prepareLinkProps } from "@/lib/adapters/prepareLinkProps";
import type { WithEditedRows } from "@/lib/visualEditing/editedRows";
import { fieldOfRow, rowAttrsOf } from "@/lib/visualEditing/editedRows";
import type { LogosBlock } from "@/payload-types";

export const LogosBlockComponent: React.FC<WithEditedRows<LogosBlock>> = async ({
  items,
  alignVariant,
  label,
  section,
  id,
  editedRows,
}) => {
  const locale = await resolveLocale();

  const logoItems: ILogoItem[] = (items ?? []).map(({ id: itemId, image, link }, index) => {
    const { image: rawImage } = image;
    const media = rawImage && typeof rawImage === "object" ? rawImage : null;
    const width = media?.width ?? 90;
    const height = media?.height ?? 30;

    return {
      image: prepareMediaProps(
        {
          ...image,
          fill: false,
          width,
          height,
        },
        fieldOfRow(editedRows, `items.${index}.image.image`, `items.${itemId}.image.image`)
      ),
      link: link ? prepareLinkProps(link, locale) : undefined,
      rowAttrs: rowAttrsOf(editedRows, "items", itemId),
    };
  });

  return (
    <SectionContainer sectionData={{ ...section, id }} className="overflow-x-visible!">
      <Logos
        items={logoItems}
        alignVariant={(alignVariant as AlignVariant) ?? AlignVariant.Center}
        label={label}
      />
    </SectionContainer>
  );
};
