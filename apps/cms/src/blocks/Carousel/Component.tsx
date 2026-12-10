import { SectionHeading } from "@/components/SectionHeading";
import { Carousel } from "./ui";
import type { ICarouselCardProps } from "./ui/types";
import React from "react";

import { SectionContainer } from "@/components/shared";
import { prepareMediaProps } from "@/lib/adapters/prepareMediaProps";
import { prepareRichTextProps } from "@/lib/adapters/prepareRichTextProps";
import type { WithEditedRows } from "@/lib/visualEditing/editedRows";
import { fieldOfRow } from "@/lib/visualEditing/editedRows";
import type { CarouselBlock } from "@/payload-types";

export const CarouselBlockComponent: React.FC<WithEditedRows<CarouselBlock>> = ({
  heading,
  effect,
  slides,
  section,
  id,
  editedRows,
}) => {
  const cards: ICarouselCardProps[] = (slides ?? []).map((slide, index) => ({
    effect: effect ?? "slide",
    image: prepareMediaProps(
      slide.image,
      fieldOfRow(editedRows, `slides.${index}.image.image`, `slides.${slide.id}.image.image`)
    ),
    text: slide.text ? prepareRichTextProps(slide.text, undefined, undefined, "card") : undefined,
  }));

  return (
    <SectionContainer sectionData={{ ...section, id }}>
      <SectionHeading {...heading} align="center" className="mb-sectionGap" />
      <Carousel slides={cards} effect={effect ?? "slide"} />
    </SectionContainer>
  );
};
