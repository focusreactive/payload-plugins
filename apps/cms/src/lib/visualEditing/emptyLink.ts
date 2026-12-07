import type { PageDocument } from "@focus-reactive/payload-plugin-visual-editing/client";

import { visualEditingField } from "@focus-reactive/payload-plugin-visual-editing/client";

export type LabelAttrs = Record<string, string>;

export const EMPTY_LINK_LABEL = "Empty link";

const EMPTY_LINK_HREF = "#";

export const shownHrefOf = (href: string | null | undefined, isEdited: boolean): string | null =>
  href || (isEdited ? EMPTY_LINK_HREF : null);

export const shownLabelOf = (label: string | null | undefined, isEdited: boolean): string =>
  label || (isEdited ? EMPTY_LINK_LABEL : "");

export const emptyLabelAttrsAt = (
  document: PageDocument | undefined,
  label: string | null | undefined,
  path: string,
  key?: string
): LabelAttrs | undefined =>
  document && !label
    ? visualEditingField(document, path, key === undefined ? {} : { key })
    : undefined;
