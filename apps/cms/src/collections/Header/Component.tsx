import { ButtonVariant } from "@/components/button/types";
import type {
  HeaderAction,
  HeaderFeatured,
  HeaderLink,
  HeaderNavItem,
  IHeaderProps,
} from "./ui/types";
import React from "react";

import type { PageDocument } from "@focus-reactive/payload-plugin-visual-editing/client";

import { rowAttrsAt } from "@/lib/visualEditing/editedRows";
import { emptyLabelAttrsAt, shownHrefOf, shownLabelOf } from "@/lib/visualEditing/emptyLink";
import { resolveLocale } from "@/lib/utils/resolveLocale";
import { withoutVisualEditing } from "@/lib/utils/withoutVisualEditing";
import { prepareMediaProps } from "@/lib/adapters/prepareMediaProps";
import { prepareLinkProps } from "@/lib/adapters/prepareLinkProps";
import type { Header as HeaderType, Media } from "@/payload-types";

import { HeaderClient } from "./HeaderClient";

interface Props {
  data: HeaderType;
  editable?: boolean;
  disableActive?: boolean;
}

type PayloadNavItem = NonNullable<HeaderType["navItems"]>[number];
type PayloadLink = NonNullable<PayloadNavItem["link"]> & { label?: string | null };
type PayloadAction = NonNullable<HeaderType["actions"]>[number];

const actionAppearanceToVariant: Record<string, ButtonVariant> = {
  accent: ButtonVariant.Accent,
  default: ButtonVariant.Primary,
  ghost: ButtonVariant.Ghost,
  link: ButtonVariant.Default,
  outline: ButtonVariant.Secondary,
};

function resolveHeaderLink(
  link: PayloadLink | null | undefined,
  locale: string,
  fallbackLabel?: string,
  isEdited = false
): HeaderLink | undefined {
  const href = shownHrefOf(link ? prepareLinkProps(link, locale).href : null, isEdited);

  if (!href) {
    return undefined;
  }

  return {
    href,
    label: shownLabelOf(link?.label ?? fallbackLabel, isEdited),
    newTab: link?.newTab ?? false,
  };
}

function mapFeatured(
  featured: NonNullable<NonNullable<PayloadNavItem["dropdown"]>["featured"]>,
  locale: string
): HeaderFeatured {
  return {
    badge: featured.eyebrow ?? undefined,
    title: featured.title ?? undefined,
    description: featured.description ?? undefined,
    link: resolveHeaderLink(featured.link, locale),
  };
}

const NAV_ITEMS_FIELD = "navItems";

const ACTIONS_FIELD = "actions";

const linksFieldOf = (navItem: number | string) => `${NAV_ITEMS_FIELD}.${navItem}.dropdown.links`;

function mapNavItem(
  item: PayloadNavItem,
  index: number,
  locale: string,
  editedDocument?: PageDocument
): HeaderNavItem | null {
  const rowAttrs = rowAttrsAt(editedDocument, NAV_ITEMS_FIELD, item.id);
  const isEdited = editedDocument !== undefined;

  if (item.type === "link") {
    const resolved = resolveHeaderLink(item.link, locale, item.label, isEdited);
    if (!resolved) {
      return null;
    }
    return {
      kind: "link",
      label: shownLabelOf(item.label, isEdited),
      labelAttrs: emptyLabelAttrsAt(
        editedDocument,
        item.label,
        `${NAV_ITEMS_FIELD}.${index}.label`,
        item.id ? `${NAV_ITEMS_FIELD}.${item.id}.label` : undefined
      ),
      href: resolved.href,
      newTab: resolved.newTab,
      rowAttrs,
    };
  }

  const dropdown = item.dropdown;
  const featuredEnabled = dropdown?.featured?.enabled === true;

  const links: HeaderLink[] = (dropdown?.links ?? []).flatMap((entry, linkIndex) => {
    const resolved = resolveHeaderLink(entry.link, locale, entry.title, isEdited);
    if (!resolved) {
      return [];
    }
    return [
      {
        href: resolved.href,
        label: shownLabelOf(entry.title, isEdited),
        labelAttrs: emptyLabelAttrsAt(
          editedDocument,
          entry.title,
          `${linksFieldOf(index)}.${linkIndex}.title`,
          item.id && entry.id ? `${linksFieldOf(item.id)}.${entry.id}.title` : undefined
        ),
        newTab: resolved.newTab,
        description: entry.description ?? undefined,
        rowAttrs: rowAttrsAt(
          editedDocument,
          linksFieldOf(index),
          entry.id,
          item.id ? linksFieldOf(item.id) : undefined
        ),
      },
    ];
  });

  return {
    kind: "dropdown",
    label: item.label,
    layout: featuredEnabled ? "feature" : "grid",
    featured:
      featuredEnabled && dropdown?.featured ? mapFeatured(dropdown.featured, locale) : undefined,
    links,
    rowAttrs,
  };
}

function mapAction(
  action: PayloadAction,
  index: number,
  locale: string,
  editedDocument?: PageDocument
): HeaderAction | null {
  const { link } = action;
  const isEdited = editedDocument !== undefined;
  const href = shownHrefOf(prepareLinkProps(link, locale).href, isEdited);
  if (!href) {
    return null;
  }
  return {
    href,
    label: shownLabelOf(link.label, isEdited),
    labelAttrs: emptyLabelAttrsAt(
      editedDocument,
      link.label,
      `${ACTIONS_FIELD}.${index}.link.label`,
      action.id ? `${ACTIONS_FIELD}.${action.id}.link.label` : undefined
    ),
    newTab: link.newTab ?? false,
    variant: actionAppearanceToVariant[link.appearance ?? "default"] ?? ButtonVariant.Primary,
    rowAttrs: rowAttrsAt(editedDocument, ACTIONS_FIELD, action.id),
  };
}

export async function Header({ data: rawData, disableActive, editable = false }: Props) {
  if (!rawData) {
    return null;
  }

  const data = editable ? rawData : withoutVisualEditing(rawData);

  const locale = await resolveLocale();

  const logo: Media | null = typeof data.logo === "object" ? data.logo : null;

  const editedDocument: PageDocument | undefined = editable
    ? { collection: "header", id: data.id }
    : undefined;

  const props: IHeaderProps = {
    brand: {
      href: "/",
      label: data.name ?? "",
      logo: logo ? prepareMediaProps({ image: logo }) : null,
    },
    navItems: (data.navItems ?? [])
      .map((item, index) => mapNavItem(item, index, locale, editedDocument))
      .filter((item): item is HeaderNavItem => item !== null),
    actions: (data.actions ?? [])
      .map((action, index) => mapAction(action, index, locale, editedDocument))
      .filter((action): action is HeaderAction => action !== null),
    staysOpenWhileEdited: editable,
  };

  return <HeaderClient {...props} disableActive={disableActive} />;
}
