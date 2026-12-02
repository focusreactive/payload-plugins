import type {
  PayloadComponent,
  StaticLabel,
  TypedUser,
  Where,
  Widget,
  WidgetInstance,
} from "payload";
import type { ReactNode } from "react";

type Label = StaticLabel;
type Roles = string[];
type Image = { src: string; alt: string };

export type SidebarEntry = (
  | { collection: string; count?: boolean | Where }
  | { global: string }
  | { queue: string; count?: boolean }
  | { view: string }
) & { label?: Label; icon?: PayloadComponent; roles?: Roles };

export type SidebarGroup = {
  label: Label;
  icon?: PayloadComponent;
  roles?: Roles;
  entries: SidebarEntry[];
};

export type SidebarSection = { title?: Label; roles?: Roles; groups: SidebarGroup[] };

export type QueueOptions = {
  collection: string;
  preset: string;
  label: Label;
  icon?: PayloadComponent;
};

export type ViewOptions = {
  path: `/${string}`;
  Component: PayloadComponent;
  label: Label;
  roles: Roles;
  icon?: PayloadComponent;
};

export type BrandingOptions = {
  titleSuffix?: string;
  favicon?: string;
  logo?: Image;
  icon?: Image;
  login?: { image?: Image; tagline?: Label };
  accent?: string | { light: string; dark: string };
};

export type DashboardOptions = {
  layouts: { default: WidgetInstance[] } & Record<string, WidgetInstance[]>;
  widgets?: Widget[];
  quickCreate?: string[];
  stale?: { collections: string[]; days: number };
  recent?: { collections?: string[]; limit?: number };
};

export type AdminKitOptions = {
  roles?: (user: TypedUser | null | undefined) => string[];
  sidebar?: { sections: SidebarSection[]; hidden?: string[] };
  queues?: Record<string, QueueOptions>;
  views?: Record<string, ViewOptions>;
  branding?: BrandingOptions;
  dashboard?: DashboardOptions;
};

export type ResolvedEntry = {
  id: string;
  href: string;
  label: string;
  count?: number;
  icon: ReactNode;
  active: "path" | { preset: string };
};

export type ResolvedGroup = {
  label: string;
  icon: ReactNode;
  reserveIcon: boolean;
  entries: ResolvedEntry[];
};

export type ResolvedSection = { title?: string; groups: ResolvedGroup[] };

export type ResolvedSidebar = { sections: ResolvedSection[] };
