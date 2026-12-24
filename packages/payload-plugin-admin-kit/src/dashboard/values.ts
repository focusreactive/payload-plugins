import { getTranslation } from "@payloadcms/translations";
import type { FlattenedField, PayloadRequest } from "payload";

import { findAsViewer } from "../data";
import { thumbnailAt } from "../image";
import { fieldAt, segments, valueAt } from "../paths";
import type { RowAside, RowItem, RowSpec, RowStatus, StatusTone } from "../types";
import { documentHref, documentTitle, translate } from "./shared";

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

export const depthFor = ({ paths = [], images = [] }: { paths?: string[]; images?: string[] }) =>
  Math.max(
    0,
    ...paths.map((path) => segments(path).length - 1),
    ...images.map((path) => segments(path).length)
  );

const statusOf = (status: NonNullable<RowSpec["status"]>) =>
  typeof status === "string" ? { field: status, tones: {} } : status;

export const rowPaths = (row: Partial<RowSpec> | undefined): string[] => {
  if (!row) {
    return [];
  }
  const meta = typeof row.meta === "string" ? [row.meta] : (row.meta ?? []);
  const aside = typeof row.aside === "object" ? [row.aside.field] : [];
  return [
    ...(row.title ? [row.title] : []),
    ...meta,
    ...(row.status ? [statusOf(row.status).field] : []),
    ...aside,
  ];
};

const STATUS = "_status";

export const publishedIds = async (
  req: PayloadRequest,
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

  const live = await findAsViewer(req, {
    collection,
    where: { id: { in: drafts }, [STATUS]: { equals: "published" } },
    select: { [STATUS]: true },
    limit: drafts.length,
    pagination: false,
    depth: 0,
  });
  return new Set(live.docs.map(({ id }) => id));
};

const TONES: Record<string, StatusTone> = { draft: "accent", published: "positive" };

const rowStatus = (
  doc: Record<string, unknown>,
  status: RowSpec["status"],
  display: (path: string) => string | undefined
): RowStatus | undefined => {
  if (!status) {
    return undefined;
  }
  const { field, tones } = statusOf(status);
  const [value] = [valueAt(doc, field)].flat();
  return typeof value === "string"
    ? {
        value,
        label: display(field) ?? value,
        tone: tones[value] ?? TONES[value] ?? "neutral",
      }
    : undefined;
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
  const status = rowStatus(doc, row?.status, display);
  const aside = asideOf(doc, { aside: row?.aside, date, display });
  const image = row?.image ? thumbnailAt(doc, row.image, title ?? "") : undefined;
  return {
    id: String(doc.id),
    title: title ?? documentTitle(req, collection, doc),
    href: documentHref(req, collection, doc.id as string | number),
    ...(meta ? { meta } : {}),
    ...(status ? { status } : {}),
    ...(aside ? { aside } : {}),
    ...(image ? { image } : {}),
  };
};
