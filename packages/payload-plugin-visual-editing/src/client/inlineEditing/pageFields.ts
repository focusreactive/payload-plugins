import type { VeDocument, VeDocumentInfo, VeEditedField } from "../../shared/protocol.js";
import type { VeIdentity } from "../../shared/shared.js";
import type { AdminFormRoute } from "./adminForms.js";

import { fieldKeyOfMarker } from "../../shared/fieldKey.js";
import { editedFieldAddressOf, veDocumentOf } from "../../shared/veDocument.js";
import { isRoutedToTheForm } from "./editRoutes.js";

export type OpenForms = {
  holdsValueOf(document: VeDocument, key: string): boolean;
  holdsFormOf(document: VeDocument): boolean;
  holdsAnyForm(): boolean;
};

export type PageFieldKind = "text" | "image" | "rich-text";

export type NotEditableHere =
  | "no-field-key"
  | "read-in-every-locale"
  | "form-not-open"
  | "opens-in-admin"
  | "shows-part-of-the-value"
  | "primary-not-known";

export type OtherDocuments = "inline" | "admin";

export type PageField = { field: VeEditedField; address: string };

export type MarkerShown = VeIdentity & { showsPartOfTheValue?: true };

export type PageFieldAnswer = PageField | { notEditable: NotEditableHere };

export type PageFieldsDeps = {
  getLocale(): string | undefined;
  openForms: OpenForms | null;
  isNextToAdmin(): boolean;
  routeOf?(document: VeDocument): AdminFormRoute;
  infoOf?(document: VeDocument): VeDocumentInfo | undefined;
  otherDocuments?(): OtherDocuments;
  isOtherDocument?(document: VeDocument): boolean;
  isPrimaryKnown?(): boolean;
};

export interface PageFields {
  fieldOf(marker: VeIdentity): PageFieldAnswer;
  editableFieldOf(marker: MarkerShown, kind: PageFieldKind): PageFieldAnswer;
}

export const isPageField = (answer: PageFieldAnswer): answer is PageField => "field" in answer;

const OPENS_IN_ADMIN = { notEditable: "opens-in-admin" } as const;

const FORM_NOT_OPEN = { notEditable: "form-not-open" } as const;

const PRIMARY_NOT_KNOWN = { notEditable: "primary-not-known" } as const;

const SHOWS_PART_OF_THE_VALUE = { notEditable: "shows-part-of-the-value" } as const;

export function createPageFields({
  getLocale,
  infoOf = () => undefined,
  isNextToAdmin,
  isOtherDocument = () => false,
  isPrimaryKnown = () => true,
  openForms,
  otherDocuments = () => "admin",
  routeOf = () => "unknown",
}: PageFieldsDeps): PageFields {
  const fieldOf = (marker: VeIdentity): PageFieldAnswer => {
    const key = fieldKeyOfMarker(marker);
    if (key === null) return { notEditable: "no-field-key" };
    if (marker.locale !== undefined) return { notEditable: "read-in-every-locale" };
    const locale = getLocale();
    const field = { ...veDocumentOf(marker), key, ...(locale !== undefined && { locale }) };
    return { address: editedFieldAddressOf(field), field };
  };

  const holdsTheFormOf = ({ field }: PageField, kind: PageFieldKind): boolean => {
    if (!openForms) return false;
    const document = veDocumentOf(field);
    return kind === "text"
      ? openForms.holdsValueOf(document, field.key)
      : openForms.holdsFormOf(document);
  };

  const opensInTheAdmin = (field: VeEditedField): boolean => infoOf(field)?.inline === "admin";

  const nextToTheAdmin = (answer: PageField, kind: PageFieldKind): PageFieldAnswer => {
    const route = routeOf(answer.field);
    if (isRoutedToTheForm(route)) return holdsTheFormOf(answer, kind) ? answer : FORM_NOT_OPEN;
    if (route === "admin" || opensInTheAdmin(answer.field)) {
      return OPENS_IN_ADMIN;
    }
    return answer;
  };

  return {
    editableFieldOf(marker, kind) {
      if (marker.showsPartOfTheValue) return SHOWS_PART_OF_THE_VALUE;
      const answer = fieldOf(marker);
      if (!isPageField(answer)) return answer;
      if (otherDocuments() === "admin" && isOtherDocument(answer.field)) return OPENS_IN_ADMIN;
      if (isNextToAdmin() && otherDocuments() === "admin" && !isPrimaryKnown()) {
        return PRIMARY_NOT_KNOWN;
      }
      if (isNextToAdmin()) return nextToTheAdmin(answer, kind);
      return opensInTheAdmin(answer.field) ? OPENS_IN_ADMIN : answer;
    },
    fieldOf,
  };
}
