export const EMPTY_LINK_LABEL = "Empty link";

const EMPTY_LINK_HREF = "#";

export const shownHrefOf = (href: string | null | undefined, isEdited: boolean): string | null =>
  href || (isEdited ? EMPTY_LINK_HREF : null);

export const shownLabelOf = (label: string | null | undefined, isEdited: boolean): string =>
  label || (isEdited ? EMPTY_LINK_LABEL : "");
