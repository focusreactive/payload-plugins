import { describe, expect, it } from "vitest";

import type { AdminFormRoute } from "../../src/client/inlineEditing/adminForms";
import type { OpenForms, PageFieldsDeps } from "../../src/client/inlineEditing/pageFields";

import type { VeDocument, VeDocumentInfo } from "../../src/shared/protocol";

import { createPageFields } from "../../src/client/inlineEditing/pageFields";
import { editedFieldAddressOf } from "../../src/shared/veDocument";

const PAGE = { collectionSlug: "page", docId: "1", kind: "collection" } as const;

const OTHER_PAGE = { ...PAGE, docId: "2" };

const TITLE = { ...PAGE, path: "title" };

const TITLE_FIELD = { ...PAGE, key: "title", locale: "en" };

const formsOf = (document: VeDocument, keys: readonly string[]): OpenForms => ({
  holdsAnyForm: () => true,
  holdsFormOf: ({ docId }) => docId === document.docId,
  holdsValueOf: ({ docId }, key) => docId === document.docId && keys.includes(key),
});

const pageFieldsWith = (deps: Partial<PageFieldsDeps> = {}) =>
  createPageFields({
    getLocale: () => "en",
    isNextToAdmin: () => false,
    openForms: null,
    ...deps,
  });

describe("the fields of the page", () => {
  it("names the document, the key and the locale of the page, with its address", () => {
    expect(pageFieldsWith().fieldOf(TITLE)).toEqual({
      address: editedFieldAddressOf(TITLE_FIELD),
      field: TITLE_FIELD,
    });
  });

  it("names no locale on a project without locales", () => {
    const answer = pageFieldsWith({ getLocale: () => undefined }).fieldOf(TITLE);

    expect(answer).toEqual({
      address: editedFieldAddressOf({ ...PAGE, key: "title" }),
      field: { ...PAGE, key: "title" },
    });
  });

  it("takes the key of a field in a row from the marker", () => {
    const answer = pageFieldsWith().fieldOf({
      ...PAGE,
      key: "rows.r1.title",
      path: "rows.0.title",
    });

    expect(answer).toMatchObject({ field: { key: "rows.r1.title" } });
  });

  it("is no field for a row the marker names only by its index", () => {
    expect(pageFieldsWith().fieldOf({ ...PAGE, path: "rows.0.title" })).toEqual({
      notEditable: "no-field-key",
    });
  });

  it("is no field for a value read in every locale, whatever its kind", () => {
    const fields = pageFieldsWith();
    const localized = { ...TITLE, locale: "de" };

    expect(fields.fieldOf(localized)).toEqual({ notEditable: "read-in-every-locale" });
    for (const kind of ["text", "image", "rich-text"] as const) {
      expect(fields.editableFieldOf(localized, kind)).toEqual({
        notEditable: "read-in-every-locale",
      });
    }
  });

  describe("on a page of its own", () => {
    it("edits every field of the page here", () => {
      expect(pageFieldsWith().editableFieldOf(TITLE, "text")).toMatchObject({
        field: TITLE_FIELD,
      });
    });

    it("edits no text here that the page shows only part of, next to the admin either", () => {
      const partOfTheTitle = { ...TITLE, showsPartOfTheValue: true as const };
      const openForm = formsOf(PAGE, ["title"]);

      expect(pageFieldsWith().editableFieldOf(partOfTheTitle, "text")).toEqual({
        notEditable: "shows-part-of-the-value",
      });
      expect(
        pageFieldsWith({ isNextToAdmin: () => true, openForms: openForm }).editableFieldOf(
          partOfTheTitle,
          "text"
        )
      ).toEqual({ notEditable: "shows-part-of-the-value" });
    });
  });

  describe("on a page next to the admin", () => {
    const nextToAdmin = (openForms: OpenForms | null) =>
      pageFieldsWith({ isNextToAdmin: () => true, openForms });

    it("edits text here only when the form holds a value of the field", () => {
      const fields = nextToAdmin(formsOf(PAGE, ["title"]));

      expect(fields.editableFieldOf(TITLE, "text")).toMatchObject({ field: TITLE_FIELD });
      expect(fields.editableFieldOf({ ...PAGE, path: "subtitle" }, "text")).toEqual({
        notEditable: "form-not-open",
      });
    });

    it("edits an image or rich text here when the form of its document is open", () => {
      const fields = nextToAdmin(formsOf(PAGE, []));

      expect(fields.editableFieldOf({ ...PAGE, path: "image" }, "image")).toMatchObject({
        field: { key: "image" },
      });
      expect(fields.editableFieldOf({ ...PAGE, path: "body" }, "rich-text")).toMatchObject({
        field: { key: "body" },
      });
    });

    it("edits nothing of a document whose form is not open", () => {
      const fields = nextToAdmin(formsOf(OTHER_PAGE, ["title"]));

      for (const kind of ["text", "image", "rich-text"] as const) {
        expect(fields.editableFieldOf(TITLE, kind)).toEqual({ notEditable: "form-not-open" });
      }
    });

    it("edits nothing without a record of the open forms", () => {
      expect(nextToAdmin(null).editableFieldOf(TITLE, "image")).toEqual({
        notEditable: "form-not-open",
      });
    });

    it("still names the field of an edit that runs once the form closed", () => {
      expect(nextToAdmin(formsOf(OTHER_PAGE, [])).fieldOf(TITLE)).toMatchObject({
        field: TITLE_FIELD,
      });
    });
  });

  describe("of another document", () => {
    const HEADER = { collectionSlug: "header", docId: "3", kind: "collection" } as const;
    const HEADER_LABEL = { ...HEADER, path: "nav.0.label", key: "nav.r1.label" };
    const KINDS = ["text", "image", "rich-text"] as const;

    const headerInfo = (info: Partial<VeDocumentInfo>) => (document: VeDocument) =>
      document.collectionSlug === "header"
        ? { ...HEADER, inline: "inline" as const, label: "Header", ...info }
        : undefined;

    const routedBy =
      (headerRoute: AdminFormRoute) =>
      (document: VeDocument): AdminFormRoute =>
        document.collectionSlug === "header" ? headerRoute : "form";

    const nextToAdmin = (deps: Partial<PageFieldsDeps> = {}) =>
      pageFieldsWith({
        isNextToAdmin: () => true,
        openForms: formsOf(PAGE, ["title"]),
        routeOf: routedBy("endpoint"),
        ...deps,
      });

    it.each(KINDS)("edits %s of a document no form takes here, next to the admin", (kind) => {
      expect(nextToAdmin().editableFieldOf(HEADER_LABEL, kind)).toMatchObject({
        field: { ...HEADER, key: "nav.r1.label" },
      });
    });

    it("edits a field of the document of the form only when the form holds it", () => {
      const pageFields = nextToAdmin();

      expect(pageFields.editableFieldOf(TITLE, "text")).toMatchObject({ field: TITLE_FIELD });
      expect(pageFields.editableFieldOf({ ...TITLE, path: "lead" }, "text")).toEqual({
        notEditable: "form-not-open",
      });
    });

    it("opens a document a drawer of the admin holds in the admin", () => {
      const pageFields = nextToAdmin({ routeOf: routedBy("admin") });

      expect(pageFields.editableFieldOf(HEADER_LABEL, "text")).toEqual({
        notEditable: "opens-in-admin",
      });
    });

    it("opens a document without drafts or one the editor may only read in the admin", () => {
      const pageFields = nextToAdmin({
        infoOf: headerInfo({ inline: "admin", reason: "no-drafts" }),
      });

      expect(pageFields.editableFieldOf(HEADER_LABEL, "text")).toEqual({
        notEditable: "opens-in-admin",
      });
    });

    const isOther = ({ docId }: VeDocument) => docId !== PAGE.docId;

    it("opens a document that is not the page's own in the admin, next to the admin or not", () => {
      const next = nextToAdmin({ isOtherDocument: isOther });
      const own = pageFieldsWith({ isOtherDocument: isOther });

      for (const pageFields of [next, own]) {
        expect(pageFields.editableFieldOf(HEADER_LABEL, "text")).toEqual({
          notEditable: "opens-in-admin",
        });
        expect(pageFields.editableFieldOf(TITLE, "text")).toMatchObject({ field: TITLE_FIELD });
      }
    });

    it("edits another document on the page when the site keeps other documents inline", () => {
      const pageFields = nextToAdmin({ isOtherDocument: isOther, otherDocuments: () => "inline" });

      expect(pageFields.editableFieldOf(HEADER_LABEL, "text")).toMatchObject({
        field: { key: "nav.r1.label" },
      });
    });

    it("edits nothing of another document next to an admin that told of no forms, as before", () => {
      const pageFields = nextToAdmin({ routeOf: () => "unknown" });

      expect(pageFields.editableFieldOf(HEADER_LABEL, "text")).toEqual({
        notEditable: "form-not-open",
      });
    });

    it("opens a document without drafts in the admin on a page of its own as well", () => {
      const pageFields = pageFieldsWith({ infoOf: headerInfo({ inline: "admin" }) });

      expect(pageFields.editableFieldOf(HEADER_LABEL, "text")).toEqual({
        notEditable: "opens-in-admin",
      });
      expect(pageFields.editableFieldOf(TITLE, "text")).toMatchObject({ field: TITLE_FIELD });
    });
  });
});
