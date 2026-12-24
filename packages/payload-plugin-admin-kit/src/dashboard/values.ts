import { getTranslation } from "@payloadcms/translations";
import type { FlattenedField, PayloadRequest } from "payload";

import type { Image, RowAside, RowItem, RowSpec, StatusTone } from "../types";
import type { KindContext } from "./context";
import { collectionConfig, documentHref, documentTitle, translate } from "./shared";

const segments = (path: string) => path.split(".");

export const valueAt = (doc: unknown, path: string): unknown => {
  let value = doc;
  for (const part of segments(path)) {
    if (Array.isArray(value)) {
      value = value[0];
    }
    if (value === null || typeof value !== "object") {
      return undefined;
    }
    value = (value as Record<string, unknown>)[part];
  }
  return value;
};

export const fieldAt = (
  req: PayloadRequest,
  collection: string,
  path: string
): FlattenedField | undefined => {
  let fields = collectionConfig(req, collection)?.flattenedFields ?? [];
  let field: FlattenedField | undefined;
  for (const part of segments(path)) {
    field = fields.find((candidate) => candidate.name === part);
    if (!field) {
      return undefined;
    }
    fields = "flattenedFields" in field ? field.flattenedFields : [];
  }
  return field;
};

export const relationOf = (req: PayloadRequest, collection: string, path: string) => {
  const field = fieldAt(req, collection, path);
  return field &&
    (field.type === "relationship" || field.type === "upload") &&
    typeof field.relationTo === "string"
    ? field.relationTo
    : undefined;
};

const optionLabel = (req: PayloadRequest, field: FlattenedField | undefined, value: string) => {
  if (!field || (field.type !== "select" && field.type !== "radio")) {
    return undefined;
  }
  const option = field.options.find((candidate) =>
    typeof candidate === "string" ? candidate === value : candidate.value === value
  );
  if (option === undefined) {
    return undefined;
  }
  return typeof option === "string" ? option : getTranslation(option.label as string, req.i18n);
};

export const displayValue = (
  req: PayloadRequest,
  collection: string,
  doc: unknown,
  path: string
): string | undefined => {
  const field = fieldAt(req, collection, path);
  const texts = [valueAt(doc, path)]
    .flat()
    .filter((value) => typeof value === "string" || typeof value === "number")
    .map(String)
    .filter((text) => text.trim() !== "");
  return texts.length > 0
    ? texts.map((text) => optionLabel(req, field, text) ?? text).join(", ")
    : undefined;
};

export const imageAt = (doc: unknown, path: string, alt: string): Image | undefined => {
  const upload = valueAt(doc, path) as
    | { url?: unknown; alt?: unknown; sizes?: { thumbnail?: { url?: unknown } } }
    | undefined;
  if (!upload || typeof upload !== "object") {
    return undefined;
  }
  const src = upload.sizes?.thumbnail?.url ?? upload.url;
  if (typeof src !== "string" || src === "") {
    return undefined;
  }
  return { src, alt: typeof upload.alt === "string" && upload.alt !== "" ? upload.alt : alt };
};

export const depthFor = ({ paths = [], images = [] }: { paths?: string[]; images?: string[] }) =>
  Math.max(
    0,
    ...paths.map((path) => segments(path).length - 1),
    ...images.map((path) => segments(path).length)
  );

export const rowPaths = (row: Partial<RowSpec> | undefined): string[] => {
  if (!row) {
    return [];
  }
  const meta = typeof row.meta === "string" ? [row.meta] : (row.meta ?? []);
  const aside = typeof row.aside === "object" ? [row.aside.field] : [];
  return [
    ...(row.title ? [row.title] : []),
    ...meta,
    ...(row.status ? [row.status] : []),
    ...aside,
  ];
};

const STATUS = "_status";

export const publishedIds = async (
  { lists }: Pick<KindContext, "lists">,
  {
    collection,
    docs,
    row,
  }: { collection: string; docs: Record<string, unknown>[]; row?: Partial<RowSpec> }
): Promise<Set<unknown>> => {
  const drafts = rowPaths(row).includes(STATUS)
    ? docs.filter((doc) => doc[STATUS] === "draft").map(({ id }) => id)
    : [];
  if (drafts.length === 0) {
    return new Set();
  }

  // With draft: false the row is the live version; a document never published stays a draft there.
  const live = await lists
    .open({
      collection,
      where: { id: { in: drafts }, [STATUS]: { equals: "published" } },
      draft: false,
    })
    .rows({ select: { [STATUS]: true }, limit: drafts.length, depth: 0 });
  return new Set(live.docs.map(({ id }) => id));
};

const TONES: Record<string, StatusTone> = {
  draft: "accent",
  new: "accent",
  published: "positive",
  quoted: "positive",
  inProgress: "warning",
};

const asideOf = (
  doc: Record<string, unknown>,
  {
    aside,
    date,
    display,
  }: {
    aside: RowSpec["aside"];
    date: string | undefined;
    display: (path: string) => string | undefined;
  }
): RowAside | undefined => {
  if (aside === "age" || aside === "date") {
    const value = valueAt(doc, aside === "age" ? "createdAt" : (date ?? "updatedAt"));
    return typeof value === "string" ? { kind: aside, date: value } : undefined;
  }
  if (aside) {
    const text = display(aside.field);
    return text ? { kind: "text", text } : undefined;
  }
  return undefined;
};

export const rowItem = (
  req: PayloadRequest,
  collection: string,
  doc: Record<string, unknown>,
  { row, date, published }: { row?: Partial<RowSpec>; date?: string; published?: Set<unknown> } = {}
): RowItem => {
  const display = (path: string) =>
    path === STATUS && doc[STATUS] === "draft" && published?.has(doc.id)
      ? translate(req)("rowUnpublishedChanges")
      : displayValue(req, collection, doc, path);

  const title = row?.title ? display(row.title) : undefined;
  const metaPaths = typeof row?.meta === "string" ? [row.meta] : (row?.meta ?? []);
  const meta = metaPaths
    .map(display)
    .filter((text): text is string => text !== undefined)
    .join(" · ");
  const [statusValue] = row?.status ? [valueAt(doc, row.status)].flat() : [];
  const aside = asideOf(doc, { aside: row?.aside, date, display });
  const image = row?.image ? imageAt(doc, row.image, title ?? "") : undefined;
  return {
    id: String(doc.id),
    title: title ?? documentTitle(req, collection, doc),
    href: documentHref(req, collection, doc.id as string | number),
    ...(meta ? { meta } : {}),
    ...(typeof statusValue === "string" && row?.status
      ? {
          status: {
            value: statusValue,
            label: display(row.status) ?? statusValue,
            tone: TONES[statusValue] ?? "neutral",
          },
        }
      : {}),
    ...(aside ? { aside } : {}),
    ...(image ? { image } : {}),
  };
};
