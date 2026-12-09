import { FaqJsonLd } from "@/components/seo/components";
import { SectionContainer } from "@/components/shared";
import { FaqSection } from "@/components/FaqSection";
import type { WithEditedRows } from "@/lib/visualEditing/editedRows";
import { rowAttrsOf } from "@/lib/visualEditing/editedRows";
import type { FaqBlock as FaqBlockProps } from "@/payload-types";

export const FaqBlockComponent: React.FC<WithEditedRows<FaqBlockProps>> = ({
  editedRows,
  ...faq
}) => (
  <SectionContainer sectionData={{ ...faq.section, id: faq.id }}>
    <FaqJsonLd faq={faq} />
    <FaqSection
      heading={faq.heading}
      items={faq.items?.map((item) => ({
        ...item,
        rowAttrs: rowAttrsOf(editedRows, "items", item.id),
      }))}
    />
  </SectionContainer>
);
