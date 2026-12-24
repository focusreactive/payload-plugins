import type { ButtonVariant } from "@/components/button/types";
import type { PreparedMedia } from "@/components/media";
import type { RowAttrs } from "@/lib/visualEditing/editedRows";
import type { LabelAttrs } from "@/lib/visualEditing/emptyLink";

export interface HeaderLink {
  label: string;
  labelAttrs?: LabelAttrs;
  href: string;
  newTab?: boolean;
  description?: string;
  active?: boolean;
  rowAttrs?: RowAttrs;
}

export interface HeaderFeatured {
  badge?: string;
  title?: string;
  description?: string;
  link?: HeaderLink;
}

export type HeaderDropdownLayout = "feature" | "grid";

export interface HeaderNavLinkItem {
  kind: "link";
  label: string;
  labelAttrs?: LabelAttrs;
  href: string;
  newTab?: boolean;
  active?: boolean;
  rowAttrs?: RowAttrs;
}

export interface HeaderNavDropdownItem {
  kind: "dropdown";
  label: string;
  layout: HeaderDropdownLayout;
  featured?: HeaderFeatured;
  links: HeaderLink[];
  active?: boolean;
  rowAttrs?: RowAttrs;
}

export type HeaderNavItem = HeaderNavLinkItem | HeaderNavDropdownItem;

export interface HeaderAction {
  label: string;
  labelAttrs?: LabelAttrs;
  href: string;
  newTab?: boolean;
  variant: ButtonVariant;
  rowAttrs?: RowAttrs;
}

export interface HeaderBrand {
  label: string;
  href: string;
  logo?: PreparedMedia | null;
}

export interface IHeaderProps {
  brand: HeaderBrand;
  navItems: HeaderNavItem[];
  actions: HeaderAction[];
  className?: string;
  staysOpenWhileEdited?: boolean;
}
