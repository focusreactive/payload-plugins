import type { PreparedMedia } from "@/components/media";
import type { LinkProps } from "@/components/link/types";
import type { RowAttrs } from "@/lib/visualEditing/editedRows";

export enum AlignVariant {
  Left = "left",
  Center = "center",
  Right = "right",
}

export interface ILogoItem {
  link?: LinkProps;
  image: PreparedMedia;
  rowAttrs?: RowAttrs;
}

export interface ILogosProps {
  items: ILogoItem[];
  alignVariant: AlignVariant;
  label?: string | null;
}
