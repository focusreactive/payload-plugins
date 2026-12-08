import { SectionContainer } from "@/components/shared";
import { CtaBandSection } from "@/components/CtaBandSection";
import type { WithEditedRows } from "@/lib/visualEditing/editedRows";
import { rowAttrsOf } from "@/lib/visualEditing/editedRows";
import type { CtaBandBlock } from "@/payload-types";

export const CtaBandBlockComponent: React.FC<WithEditedRows<CtaBandBlock>> = ({
  heading,
  actions,
  section,
  id,
  editedRows,
}) => (
  <SectionContainer sectionData={{ paddingY: "large", ...section, id }}>
    <CtaBandSection
      heading={heading}
      actions={actions?.map((action) => ({
        ...action,
        rowAttrs: rowAttrsOf(editedRows, "actions", action.id),
      }))}
    />
  </SectionContainer>
);
