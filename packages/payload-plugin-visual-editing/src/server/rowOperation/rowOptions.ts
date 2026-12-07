import type { PayloadRequest } from "payload";

import type { PlainObject } from "../../shared/plainObject.js";
import type { VeBlockOption, VeRowOptions } from "../../shared/protocol.js";
import type { StoredRows } from "./storedRows.js";

import { isPlainObject } from "../../shared/plainObject.js";
import { slugOfBlock } from "../../shared/rowsFieldSchema.js";
import { urlOnTheServer } from "../rowTemplates/blockTemplates.js";

const DEFAULT_LANGUAGE = "en";

const textIn = (label: unknown, language: string): string | undefined => {
  if (typeof label === "string") return label;
  if (!isPlainObject(label)) return undefined;
  const texts = [label[language], label[DEFAULT_LANGUAGE], ...Object.values(label)];
  return texts.find((text): text is string => typeof text === "string" && text !== "");
};

const thumbnailOf = ({ admin, imageAltText, imageURL }: PlainObject) => {
  const images = isPlainObject(admin) && isPlainObject(admin.images) ? admin.images : {};
  const { thumbnail } = images;
  if (typeof thumbnail === "string") return { alt: imageAltText, url: thumbnail };
  return isPlainObject(thumbnail) ? thumbnail : { alt: imageAltText, url: imageURL };
};

const groupOf = ({ admin }: PlainObject): unknown =>
  isPlainObject(admin) ? admin.group : undefined;

const blockOptionOf = (block: PlainObject, req: PayloadRequest): VeBlockOption => {
  const labels = isPlainObject(block.labels) ? block.labels : {};
  const { alt, url } = thumbnailOf(block);
  const language = req.i18n?.language ?? DEFAULT_LANGUAGE;
  const group = textIn(groupOf(block), language);
  return {
    label: textIn(labels.singular, language) ?? slugOfBlock(block),
    slug: slugOfBlock(block),
    ...(group !== undefined && { group }),
    ...(typeof url === "string" && url !== "" && { imageURL: urlOnTheServer(url, req) }),
    ...(typeof alt === "string" && alt !== "" && { imageAltText: alt }),
  };
};

export const optionsOf = (
  { blocks, field, readOnly, rows }: StoredRows,
  canUpdate: boolean,
  req: PayloadRequest
): VeRowOptions => {
  const { visibilityField } = field;
  const isHidable = (row: PlainObject): boolean =>
    field.kind === "array"
      ? field.isHidableArray
      : field.hidableBlockSlugs.includes(String(row.blockType));
  const hidable = canUpdate && !readOnly ? rows.filter(isHidable) : [];
  return {
    addsRows: true,
    blocks: blocks.map((block) => blockOptionOf(block, req)),
    canUpdate,
    hidableRowIds: hidable.map(({ id }) => String(id)),
    hiddenRowIds: hidable
      .filter((row) => visibilityField !== null && row[visibilityField] === true)
      .map(({ id }) => String(id)),
    isSortable: field.isSortable,
    kind: field.kind,
    maxRows: field.maxRows,
    minRows: field.minRows,
    readOnly,
    rowIds: rows.map(({ id }) => String(id)),
  };
};
