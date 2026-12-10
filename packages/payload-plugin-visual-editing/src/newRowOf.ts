import type { DefaultValue, Payload, PayloadRequest } from "payload";

import { holdsCapability } from "@focus-reactive/payload-plugin-guard";
import { createLocalReq, getDefaultValue } from "payload";

import type { PlainObject } from "./shared/plainObject.js";
import type { VeRowsField } from "./shared/protocol.js";
import type { SignedInRequest } from "./server/fieldEdit/draftField.js";
import type { BlockTemplates } from "./server/rowTemplates/blockTemplates.js";
import type { RowsOfTheUser } from "./server/rowOperation/rowsOfTheUser.js";

import { isPlainObject } from "./shared/plainObject.js";
import { readRowsField } from "./shared/rowOperation.js";
import { newRowId } from "./shared/rowId.js";
import { listOf, slugOfBlock } from "./shared/rowsFieldSchema.js";
import { PLUGIN_NAME } from "./server/guarded.js";
import { projectLocaleOf } from "./server/localeCodesKeyingValues.js";
import { referencedBlocksOf } from "./server/rowOperation/rowOperationEndpoint.js";
import { rowsOfTheUser } from "./server/rowOperation/rowsOfTheUser.js";
import { storedRowsAt } from "./server/rowOperation/storedRows.js";
import { templatesFor } from "./server/rowTemplates/blockTemplatesEndpoint.js";
import { storedDocumentOf } from "./server/storedDocument.js";

export type NewRow = Record<string, unknown> & { id: string; blockType?: string };

export type NewRowOfArgs = {
  payload: Payload;
  headers: Headers;
  row: unknown;
  blockTemplates?: BlockTemplates;
};

type AskedRow = VeRowsField & { blockType?: string; templateId?: string };

type Defaults = { locale: string | undefined; req: PayloadRequest };

const UNNAMED_HOLDERS: ReadonlySet<unknown> = new Set(["row", "collapsible"]);

const LISTS: ReadonlySet<unknown> = new Set(["array", "blocks"]);

const optionalText = (value: unknown): string | undefined | null => {
  if (value === undefined) return undefined;
  return typeof value === "string" && value !== "" ? value : null;
};

const readAskedRow = (row: unknown): AskedRow | null => {
  const field = readRowsField(row);
  if (!field || !isPlainObject(row)) return null;
  const blockType = optionalText(row.blockType);
  const templateId = optionalText(row.templateId);
  if (blockType === null || templateId === null) return null;
  return {
    ...field,
    ...(blockType !== undefined && { blockType }),
    ...(templateId !== undefined && { templateId }),
  };
};

const defaultOf = async (field: PlainObject, { locale, req }: Defaults): Promise<unknown> => {
  if (field.defaultValue === undefined) return LISTS.has(field.type) ? [] : undefined;
  return getDefaultValue({
    defaultValue: field.defaultValue as DefaultValue,
    locale,
    req,
    user: req.user,
  });
};

const defaultsIn = async (fields: readonly unknown[], defaults: Defaults): Promise<PlainObject> => {
  let held: PlainObject = {};
  for (const field of fields.filter(isPlainObject)) {
    const { name, type } = field;
    if (type === "tabs") {
      for (const tab of listOf(field.tabs).filter(isPlainObject)) {
        const ofTheTab = await defaultsIn(listOf(tab.fields), defaults);
        held =
          typeof tab.name === "string"
            ? { ...held, [tab.name]: ofTheTab }
            : { ...held, ...ofTheTab };
      }
    } else if (typeof name !== "string") {
      if (UNNAMED_HOLDERS.has(type) || type === "group") {
        held = { ...held, ...(await defaultsIn(listOf(field.fields), defaults)) };
      }
    } else if (type === "group") {
      held = { ...held, [name]: await defaultsIn(listOf(field.fields), defaults) };
    } else if (type !== "ui") {
      const value = await defaultOf(field, defaults);
      if (value !== undefined) held = { ...held, [name]: value };
    }
  }
  return held;
};

const fieldsOfTheRow = (held: RowsOfTheUser, blockType: string | undefined) => {
  if (held.config.type === "array")
    return blockType === undefined ? listOf(held.config.fields) : null;
  const block = held.blocks.find((offered) => slugOfBlock(offered) === blockType);
  return block ? listOf(block.fields) : null;
};

const templateDataOf = async (
  req: SignedInRequest,
  asked: AskedRow,
  blockTemplates: BlockTemplates | undefined
): Promise<PlainObject | null> => {
  const { blockType: _blockType, templateId, ...field } = asked;
  if (templateId === undefined) return {};
  const templates = await templatesFor(req, field, blockTemplates, templateId);
  const template = templates.find(({ id }) => id === templateId);
  return template && template.blockType === asked.blockType ? template.data : null;
};

export const newRowOf = async ({
  blockTemplates,
  headers,
  payload,
  row,
}: NewRowOfArgs): Promise<NewRow | null> => {
  const read = readAskedRow(row);
  const inProject = read && projectLocaleOf(payload, read.locale);
  if (!read || !inProject) return null;
  const { locale: _read, ...ofTheRow } = read;
  const asked: AskedRow = {
    ...ofTheRow,
    ...(inProject.locale !== undefined && { locale: inProject.locale }),
  };
  const { user } = await payload.auth({ headers });
  if (!user) return null;
  const req = (await createLocalReq({ locale: asked.locale, user }, payload)) as SignedInRequest;
  if (!(await holdsCapability(req, { capability: "editInline", plugin: PLUGIN_NAME }))) return null;
  const document = storedDocumentOf(payload, asked);
  if (!document) return null;
  const [stored, mayUpdate] = await Promise.all([
    document.readAsStored({ depth: 0, locale: asked.locale, user }),
    document.mayUpdate(req, asked.locale),
  ]);
  const found = storedRowsAt(document.schemaFields(), stored, asked, referencedBlocksOf(req), null);
  if (!mayUpdate || !found || found.readOnly) return null;
  const held = await rowsOfTheUser(found, { data: stored, req });
  const fields = held.mayUpdateTheField ? fieldsOfTheRow(held, asked.blockType) : null;
  const data = fields && (await templateDataOf(req, asked, blockTemplates));
  if (!fields || !data) return null;
  const { blockType: _blockType, id: _id, ...ofTheTemplate } = data;
  return {
    ...(await defaultsIn(fields, { locale: asked.locale, req })),
    ...ofTheTemplate,
    id: newRowId(),
    ...(asked.blockType !== undefined && { blockType: asked.blockType }),
  };
};
