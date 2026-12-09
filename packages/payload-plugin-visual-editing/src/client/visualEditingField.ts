import type { PageDocument } from "./documents/owners.js";

import { DATA_VE_OPENS_ATTR, VE_OPENS_IN_ADMIN } from "../shared/protocol.js";
import { veDocumentOfPage } from "./documents/owners.js";
import { identityAttrsOf } from "./withVisualEditingPath.js";

export type VisualEditingFieldOptions = { key?: string; locale?: string };

export type VisualEditingFieldAttrs = Record<string, string>;

export const opensInTheAdmin = (element: Element): boolean =>
  element.getAttribute(DATA_VE_OPENS_ATTR) === VE_OPENS_IN_ADMIN;

export const visualEditingImage = (
  owner: PageDocument,
  path: string,
  { key, locale }: VisualEditingFieldOptions = {}
): VisualEditingFieldAttrs =>
  identityAttrsOf({
    ...veDocumentOfPage(owner),
    path,
    ...(key !== undefined && { key }),
    ...(locale !== undefined && { locale }),
  }) as VisualEditingFieldAttrs;

export const visualEditingField = (
  owner: PageDocument,
  path: string,
  options: VisualEditingFieldOptions = {}
): VisualEditingFieldAttrs => ({
  ...visualEditingImage(owner, path, options),
  [DATA_VE_OPENS_ATTR]: VE_OPENS_IN_ADMIN,
});

export const applyVisualEditingField = (
  element: HTMLElement,
  owner: PageDocument,
  path: string,
  options?: VisualEditingFieldOptions
): void => {
  for (const [name, value] of Object.entries(visualEditingField(owner, path, options))) {
    element.setAttribute(name, value);
  }
};
