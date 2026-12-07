import type { PreparedMedia } from "@/components/media";
import type { SocialPlatform } from "@/components/SocialIcon";
import type { RowAttrs } from "@/lib/visualEditing/editedRows";
import type { LabelAttrs } from "@/lib/visualEditing/emptyLink";

export interface FooterLink {
  label: string;
  labelAttrs?: LabelAttrs;
  href: string;
  newTab?: boolean;
  rowAttrs?: RowAttrs;
}

export interface FooterLinkGroup {
  label: string;
  links: FooterLink[];
  rowAttrs?: RowAttrs;
}

export interface FooterSocialLink {
  platform: SocialPlatform;
  href: string;
  newTab?: boolean;
  rowAttrs?: RowAttrs;
}

export interface FooterBrand {
  label: string;
  href: string;
  logo?: PreparedMedia | null;
}

export interface IFooterProps {
  brand: FooterBrand;
  description?: string;
  linkGroups: FooterLinkGroup[];
  legalLinks: FooterLink[];
  socialLinks: FooterSocialLink[];
  copywriteText?: string;
}
