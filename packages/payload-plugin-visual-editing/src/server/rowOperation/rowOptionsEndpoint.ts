import type { Endpoint, PayloadRequest } from "payload";

import type { PlainObject } from "../../shared/plainObject.js";
import type { VeBlockOption, VeRowOptions, VeRowsField } from "../../shared/protocol.js";
import type { SignedInRequest } from "../fieldEdit/draftField.js";
import type { RowEndpointOptions } from "./rowOperationEndpoint.js";
import type { StoredRows } from "./storedRows.js";

import { topLevelNameOf } from "../../shared/fieldKey.js";
import { isPlainObject } from "../../shared/plainObject.js";
import { VE_ROW_OPTIONS_PATH } from "../../shared/protocol.js";
import { readRowsField } from "../../shared/rowOperation.js";
import { slugOfBlock } from "../../shared/rowsFieldSchema.js";
import { BODY_UNREADABLE, signedInEndpoint } from "../fieldEdit/draftField.js";
import { isLocaleOf } from "../localeCodesKeyingValues.js";
import { urlOnTheServer } from "../rowTemplates/blockTemplates.js";
import { storedDocumentOf } from "../storedDocument.js";
import { referencedBlocksOf } from "./rowOperationEndpoint.js";
import { rowsOfTheUser } from "./rowsOfTheUser.js";
import { storedRowsAt } from "./storedRows.js";

type OptionsAnswer = { options: VeRowOptions | null };

const NO_OPTIONS: OptionsAnswer = { options: null };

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

const blockOptionOf = (block: PlainObject, req: PayloadRequest): VeBlockOption => {
  const labels = isPlainObject(block.labels) ? block.labels : {};
  const { alt, url } = thumbnailOf(block);
  return {
    label: textIn(labels.singular, req.i18n?.language ?? DEFAULT_LANGUAGE) ?? slugOfBlock(block),
    slug: slugOfBlock(block),
    ...(typeof url === "string" && url !== "" && { imageURL: urlOnTheServer(url, req) }),
    ...(typeof alt === "string" && alt !== "" && { imageAltText: alt }),
  };
};

const optionsOf = (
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

const answerOf = async (
  req: SignedInRequest,
  field: VeRowsField,
  { rowVisibilityField }: RowEndpointOptions
) => {
  if (!isLocaleOf(req.payload, field.locale)) return BODY_UNREADABLE;
  const document = storedDocumentOf(req.payload, field);
  if (!document) return NO_OPTIONS;
  const canUpdate = document.drafts() !== null && (await document.mayUpdate(req));
  const shown = await document.readAsTheEditor({
    depth: 0,
    locale: field.locale,
    select: { [topLevelNameOf(field.key ?? field.path)]: true },
    user: req.user,
  });
  const found = storedRowsAt(
    document.schemaFields(),
    shown,
    field,
    referencedBlocksOf(req),
    rowVisibilityField ?? null
  );
  const held = found && (await rowsOfTheUser(found, { data: shown, id: field.docId, req }));
  const answer: OptionsAnswer = {
    options: held && optionsOf(held, canUpdate && held.mayUpdateTheField, req),
  };
  return answer;
};

export const rowOptionsEndpoint = (options: RowEndpointOptions): Endpoint =>
  signedInEndpoint({
    answer: (req, field: VeRowsField) => answerOf(req, field, options),
    path: VE_ROW_OPTIONS_PATH,
    readAsked: readRowsField,
    refusedAnswer: NO_OPTIONS,
  });
