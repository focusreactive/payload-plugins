import { Stats } from "./ui";
import { SectionContainer } from "@/components/shared";
import type { WithEditedRows } from "@/lib/visualEditing/editedRows";
import { rowAttrsOf } from "@/lib/visualEditing/editedRows";
import type { StatsBlock } from "@/payload-types";

export const StatsBlockComponent: React.FC<WithEditedRows<StatsBlock>> = ({
  items,
  section,
  id,
  editedRows,
}) => {
  return (
    <SectionContainer sectionData={{ ...section, id }}>
      <Stats
        items={(items ?? []).map((item) => ({
          ...item,
          rowAttrs: rowAttrsOf(editedRows, "items", item.id),
        }))}
      />
    </SectionContainer>
  );
};
