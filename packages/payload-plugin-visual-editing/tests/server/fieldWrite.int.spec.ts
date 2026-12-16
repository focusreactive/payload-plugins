import type { Field, FormState, SanitizedDocumentPermissions } from "payload";

import { describe, expect, it } from "vitest";

import {
  type FieldHolder,
  type HeldField,
  richTextWrittenInto,
  textWrittenInto,
  uploadOf,
  uploadWrittenInto,
} from "../../src/shared/fieldWrite";

import { fieldsOfForm } from "../../src/admin/inlineEditing/formEdit";
import { storedFieldsOf } from "../../src/server/fieldEdit/editedField";
import { buildEditableSchema } from "../../src/shared/editableSchema/editableSchema";
import { valueAtKey } from "../../src/shared/fieldKey";

const FILTERED = { alt: { exists: true } };

const fields = [
  { name: "title", type: "text" },
  { name: "summary", type: "textarea" },
  { name: "body", type: "richText" },
  { name: "image", type: "upload", relationTo: "media" },
  { name: "gallery", type: "upload", relationTo: "media", hasMany: true },
  { filterOptions: FILTERED, name: "filtered", type: "upload", relationTo: "media" },
  {
    name: "layout",
    type: "blocks",
    blocks: [
      {
        slug: "hero",
        fields: [
          { name: "heading", type: "text" },
          { name: "image", type: "upload", relationTo: "media" },
        ],
      },
    ],
  },
] as Field[];

const withoutFilters = (field: Field): Field => {
  const { filterOptions: _filterOptions, ...rest } = field as Field & { filterOptions?: unknown };
  return rest as Field;
};

const serverSchema = buildEditableSchema(fields);

const adminSchema = buildEditableSchema(fields.map(withoutFilters));

const text = (value: string, format = 0) => ({
  detail: 0,
  format,
  mode: "normal",
  style: "",
  text: value,
  type: "text",
  version: 1,
});

const paragraphOf = (...children: object[]) => ({
  children,
  direction: null,
  format: "",
  indent: 0,
  type: "paragraph",
  version: 1,
});

const stateOf = (...children: object[]) => ({
  root: { children, direction: null, format: "", indent: 0, type: "root", version: 1 },
});

const BOLD = 1;
const ITALIC = 2;

const NO_FORMATS = { hasLinks: false, hasQuotes: false, headings: [], lists: [], textFormats: 0 };

type Values = Partial<
  Record<"body" | "heading" | "image" | "rowImage" | "summary" | "title", unknown>
>;

const SHOWN = {
  body: stateOf(paragraphOf(text("Body"))),
  heading: "Heading",
  image: 3,
  rowImage: 4,
  summary: "Summary",
  title: "Title",
};

const PAGE = { collectionSlug: "page", docId: "7", kind: "collection" } as const;

const EVERY_FIELD = { fields: true, read: true, update: true } as SanitizedDocumentPermissions;

const entryOf = (values: Values, name: keyof Values) =>
  Object.hasOwn(values, name) ? { value: values[name] } : {};

type Holder = FieldHolder<HeldField, unknown>;

type Holders = {
  name: string;
  holderOf(values: Values): Holder;
  writtenAt(written: unknown, key: string): unknown;
};

const storedDocument: Holders = {
  holderOf: (values) =>
    storedFieldsOf(
      {
        ...(Object.hasOwn(values, "body") && { body: values.body }),
        filtered: 3,
        gallery: [3],
        ...(Object.hasOwn(values, "image") && { image: values.image }),
        layout: [
          {
            blockType: "hero",
            id: "row-a",
            ...(Object.hasOwn(values, "heading") && { heading: values.heading }),
            ...(Object.hasOwn(values, "rowImage") && { image: values.rowImage }),
          },
        ],
        ...(Object.hasOwn(values, "summary") && { summary: values.summary }),
        ...(Object.hasOwn(values, "title") && { title: values.title }),
      },
      serverSchema,
      "en"
    ) as Holder,
  name: "the stored document",
  writtenAt: (written, key) => {
    const { name, value } = written as { name: string; value: unknown };
    return valueAtKey({ [name]: value }, key)?.value;
  },
};

const openForm: Holders = {
  holderOf: (values) =>
    fieldsOfForm({
      document: { ...PAGE, locale: "en" },
      editableSchema: adminSchema,
      formState: {
        body: entryOf(values, "body"),
        filtered: { filterOptions: { media: FILTERED }, value: 3 },
        gallery: { value: [3] },
        image: entryOf(values, "image"),
        layout: { rows: [{ blockType: "hero", id: "row-a" }] },
        "layout.0.heading": entryOf(values, "heading"),
        "layout.0.image": entryOf(values, "rowImage"),
        summary: entryOf(values, "summary"),
        title: entryOf(values, "title"),
      } as unknown as FormState,
      permissions: EVERY_FIELD,
    }) as Holder,
  name: "the open form",
  writtenAt: (written) => (written as { value: unknown }).value,
};

const IN_THE_LOCALE = { locale: "en" };

describe.each([storedDocument, openForm])(
  "an edit written into $name",
  ({ holderOf, writtenAt }) => {
    const writtenText = (key: string, value: string, values: Values = SHOWN, locale = "en") => {
      const written = textWrittenInto(holderOf(values), { key, locale }, value);
      return written === null ? null : writtenAt(written, key);
    };

    describe("as text", () => {
      it.each<[string, { key: string; value: string; expected: string; values?: Values }]>([
        [
          "joins the lines of a single-line field",
          { expected: "One Two", key: "title", value: "One\nTwo" },
        ],
        [
          "keeps the lines of a textarea",
          { expected: "One\nTwo", key: "summary", value: "One\nTwo" },
        ],
        [
          "writes a field of a row",
          { expected: "Changed", key: "layout.row-a.heading", value: "Changed" },
        ],
        [
          "writes a field that holds no value",
          { expected: "New", key: "title", value: "New", values: {} },
        ],
        [
          "writes a field that holds null",
          { expected: "New", key: "title", value: "New", values: { title: null } },
        ],
      ])("%s", (_name, { key, value, expected, values = SHOWN }) => {
        expect(writtenText(key, value, values)).toBe(expected);
      });

      it.each<[string, string, Values?]>([
        ["a rich text field", "body"],
        ["an upload field", "image"],
        ["a row that is not there", "layout.row-z.heading"],
        ["a field that holds no text", "title", { title: 3 }],
      ])("refuses %s", (_name, key, values = SHOWN) => {
        expect(writtenText(key, "Changed", values)).toBeNull();
      });

      it("refuses an edit of another locale than the holder is in", () => {
        expect(writtenText("title", "Changed", SHOWN, "de")).toBeNull();
      });
    });

    describe("as an upload", () => {
      const writtenUpload = (key: string, values: Values = SHOWN) => {
        const written = uploadWrittenInto(holderOf(values), { key, ...IN_THE_LOCALE }, 9);
        return written === null ? null : writtenAt(written, key);
      };

      it.each<[string, string, Values?]>([
        ["writes the media of an upload field", "image"],
        ["writes the media of an upload field of a row", "layout.row-a.image"],
        ["writes the media of an upload field that holds none", "image", {}],
        ["writes the media of an upload field that holds null", "image", { image: null }],
      ])("%s", (_name, key, values = SHOWN) => {
        expect(writtenUpload(key, values)).toBe(9);
      });

      it.each<[string, string, Values?]>([
        ["an upload field that holds many", "gallery"],
        ["an upload field that filters what it takes", "filtered"],
        ["a text field", "title"],
        ["an upload field whose value is no id", "image", { image: { id: 3 } }],
      ])("refuses %s", (_name, key, values = SHOWN) => {
        expect(writtenUpload(key, values)).toBeNull();
      });

      it("names the collection the media is picked from", () => {
        expect(uploadOf(holderOf(SHOWN), { key: "image", ...IN_THE_LOCALE })?.collection).toBe(
          "media"
        );
      });
    });

    describe("as rich text", () => {
      const writtenRichText = (
        state: object,
        { formats = NO_FORMATS, shown = SHOWN.body as object | null, values = SHOWN as Values } = {}
      ) => {
        const written = richTextWrittenInto(
          holderOf(values),
          { key: "body", ...IN_THE_LOCALE },
          { formats, shown: shown as never, state: state as never }
        );
        return written === null ? null : writtenAt(written, "body");
      };

      it("writes the edited state", () => {
        const edited = stateOf(paragraphOf(text("Changed")));

        expect(writtenRichText(edited)).toEqual(edited);
      });

      it("writes a format the editor of the field allows", () => {
        const edited = stateOf(paragraphOf(text("Slanted", ITALIC)));

        expect(
          writtenRichText(edited, { formats: { ...NO_FORMATS, textFormats: ITALIC } })
        ).toEqual(edited);
      });

      it("writes a format the state the editor was shown holds", () => {
        const bold = stateOf(paragraphOf(text("Bold", BOLD)));

        expect(writtenRichText(bold, { shown: bold })).toEqual(bold);
      });

      it("refuses a format only the value of the field holds, as the editor was not shown it", () => {
        const bold = stateOf(paragraphOf(text("Bold", BOLD)));

        expect(writtenRichText(bold, { values: { body: bold } })).toBeNull();
      });

      it("refuses a format neither the editor nor the value allows", () => {
        expect(writtenRichText(stateOf(paragraphOf(text("Slanted", ITALIC))))).toBeNull();
      });

      it("writes into a field that holds no value, from the state the editor was shown", () => {
        const edited = stateOf(paragraphOf(text("Changed")));

        expect(writtenRichText(edited, { values: {} })).toEqual(edited);
      });

      it("refuses a field that holds no value when the editor was shown none", () => {
        expect(
          writtenRichText(stateOf(paragraphOf(text("Changed"))), { shown: null, values: {} })
        ).toBeNull();
      });
    });
  }
);
