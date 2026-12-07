import { Footer as SharedFooter } from "./ui";
import type { FooterLink, FooterLinkGroup, FooterSocialLink, IFooterProps } from "./ui/types";
import React from "react";

import type { PageDocument } from "@focus-reactive/payload-plugin-visual-editing/client";

import { rowAttrsAt } from "@/lib/visualEditing/editedRows";
import { emptyLabelAttrsAt, shownHrefOf, shownLabelOf } from "@/lib/visualEditing/emptyLink";
import { resolveLocale } from "@/lib/utils/resolveLocale";
import { withoutVisualEditing } from "@/lib/utils/withoutVisualEditing";
import { prepareMediaProps } from "@/lib/adapters/prepareMediaProps";
import { prepareLinkProps } from "@/lib/adapters/prepareLinkProps";
import type { Footer as FooterType, Media } from "@/payload-types";

interface Props {
  data: FooterType;
  editable?: boolean;
}

type PayloadLink = NonNullable<NonNullable<FooterType["legalLinks"]>[number]["link"]>;

const LINK_GROUPS_FIELD = "linkGroups";

const LEGAL_LINKS_FIELD = "legalLinks";

const SOCIAL_LINKS_FIELD = "socialLinks";

const linksFieldOf = (linkGroup: number | string) => `${LINK_GROUPS_FIELD}.${linkGroup}.links`;

function resolveFooterLink(
  link: PayloadLink | null | undefined,
  locale: string,
  isEdited: boolean
): FooterLink | undefined {
  const href = shownHrefOf(link ? prepareLinkProps(link, locale).href : null, isEdited);

  if (!href) {
    return undefined;
  }

  return {
    href,
    label: shownLabelOf(link?.label, isEdited),
    newTab: link?.newTab ?? false,
  };
}

export async function Footer({ data: rawData, editable = false }: Props) {
  if (!rawData) {
    return null;
  }

  const data = editable ? rawData : withoutVisualEditing(rawData);

  const locale = await resolveLocale();

  const logo: Media | null = typeof data.logo === "object" ? data.logo : null;

  const editedDocument: PageDocument | undefined = editable
    ? { collection: "footer", id: data.id }
    : undefined;

  const linkGroups: FooterLinkGroup[] = (data.linkGroups ?? []).map((group, groupIndex) => ({
    label: group.label,
    links: (group.links ?? []).flatMap((entry, linkIndex) => {
      const resolved = resolveFooterLink(entry.link, locale, editable);
      const labelAttrs = emptyLabelAttrsAt(
        editedDocument,
        entry.link?.label,
        `${linksFieldOf(groupIndex)}.${linkIndex}.link.label`,
        group.id && entry.id ? `${linksFieldOf(group.id)}.${entry.id}.link.label` : undefined
      );
      const rowAttrs = rowAttrsAt(
        editedDocument,
        linksFieldOf(groupIndex),
        entry.id,
        group.id ? linksFieldOf(group.id) : undefined
      );
      return resolved ? [{ ...resolved, labelAttrs, rowAttrs }] : [];
    }),
    rowAttrs: rowAttrsAt(editedDocument, LINK_GROUPS_FIELD, group.id),
  }));

  const legalLinks: FooterLink[] = (data.legalLinks ?? []).flatMap((entry, index) => {
    const resolved = resolveFooterLink(entry.link, locale, editable);
    const labelAttrs = emptyLabelAttrsAt(
      editedDocument,
      entry.link?.label,
      `${LEGAL_LINKS_FIELD}.${index}.link.label`,
      entry.id ? `${LEGAL_LINKS_FIELD}.${entry.id}.link.label` : undefined
    );
    const rowAttrs = rowAttrsAt(editedDocument, LEGAL_LINKS_FIELD, entry.id);
    return resolved ? [{ ...resolved, labelAttrs, rowAttrs }] : [];
  });

  const socialLinks: FooterSocialLink[] = (data.socialLinks ?? []).flatMap((entry) => {
    const href = shownHrefOf(
      entry.link ? prepareLinkProps(entry.link, locale).href : undefined,
      editable
    );
    if (!href) return [];
    return [
      {
        href,
        newTab: entry.link?.newTab ?? false,
        platform: entry.platform,
        rowAttrs: rowAttrsAt(editedDocument, SOCIAL_LINKS_FIELD, entry.id),
      },
    ];
  });

  const props: IFooterProps = {
    brand: {
      href: "/",
      label: data.name ?? "",
      logo: logo ? prepareMediaProps({ image: logo }) : null,
    },
    copywriteText: data.copyrightText ?? undefined,
    description: data.description ?? undefined,
    legalLinks,
    linkGroups,
    socialLinks,
  };

  return <SharedFooter {...props} />;
}
