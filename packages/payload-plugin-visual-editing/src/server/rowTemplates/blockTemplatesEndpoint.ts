import type { Endpoint } from "payload";

import type {
  VeBlockTemplateData,
  VeBlockTemplateOption,
  VeRowsField,
} from "../../shared/protocol.js";
import type { SignedInRequest } from "../fieldEdit/draftField.js";
import type { BlockTemplate, BlockTemplates } from "./blockTemplates.js";

import { isPlainObject } from "../../shared/plainObject.js";
import { VE_BLOCK_TEMPLATE_PATH, VE_BLOCK_TEMPLATES_PATH } from "../../shared/protocol.js";
import { readRowsField } from "../../shared/rowOperation.js";
import { blockSlugsAt } from "../../shared/rowsFieldSchema.js";
import { veDocumentOf } from "../../shared/veDocument.js";
import { BODY_UNREADABLE, signedInEndpoint } from "../fieldEdit/draftField.js";
import { isLocaleOf } from "../localeCodesKeyingValues.js";
import { storedDocumentOf } from "../storedDocument.js";
import { blockTemplatesOf, readBlockTemplate, withoutData } from "./blockTemplates.js";

type AskedTemplate = { field: VeRowsField; templateId: string };

type TemplatesAnswer = { templates: VeBlockTemplateOption[] };

type TemplateAnswer = { template: VeBlockTemplateData | null };

const NO_TEMPLATES: TemplatesAnswer = { templates: [] };

const NO_TEMPLATE: TemplateAnswer = { template: null };

const referencedBlocksOf = ({ payload }: SignedInRequest): Record<string, unknown> =>
  Object.fromEntries((payload.config.blocks ?? []).map((block) => [block.slug, block]));

const templatesFor = async (
  req: SignedInRequest,
  field: VeRowsField,
  ofThePlugin: BlockTemplates | undefined
): Promise<BlockTemplate[]> => {
  const provide = blockTemplatesOf(req.payload, ofThePlugin);
  const document = storedDocumentOf(req.payload, field);
  if (!provide || !document || !(await document.mayUpdate(req))) return [];
  const blockSlugs = blockSlugsAt(document.schemaFields(), field.path, referencedBlocksOf(req));
  if (blockSlugs.length === 0) return [];
  const provided: unknown = await provide({
    blockSlugs,
    document: veDocumentOf(field),
    locale: field.locale,
    path: field.path,
    req,
  });
  const templates = Array.isArray(provided) ? provided : [];
  return templates
    .flatMap((template: unknown) => readBlockTemplate(template) ?? [])
    .filter(({ blockType }) => blockSlugs.includes(blockType));
};

const readAskedTemplate = (body: unknown): AskedTemplate | null => {
  const field = readRowsField(body);
  if (!field || !isPlainObject(body) || typeof body.templateId !== "string") return null;
  return { field, templateId: body.templateId };
};

export const blockTemplatesEndpoint = (ofThePlugin: BlockTemplates | undefined): Endpoint =>
  signedInEndpoint({
    answer: async (req, field: VeRowsField) => {
      if (!isLocaleOf(req.payload, field.locale)) return BODY_UNREADABLE;
      const templates = await templatesFor(req, field, ofThePlugin);
      return { templates: templates.map(withoutData) };
    },
    path: VE_BLOCK_TEMPLATES_PATH,
    readAsked: readRowsField,
    refusedAnswer: NO_TEMPLATES,
  });

export const blockTemplateEndpoint = (ofThePlugin: BlockTemplates | undefined): Endpoint =>
  signedInEndpoint({
    answer: async (
      req,
      { field, templateId }: AskedTemplate
    ): Promise<TemplateAnswer | typeof BODY_UNREADABLE> => {
      if (!isLocaleOf(req.payload, field.locale)) return BODY_UNREADABLE;
      const templates = await templatesFor(req, field, ofThePlugin);
      const template = templates.find(({ id }) => id === templateId);
      if (!template) return NO_TEMPLATE;
      const { blockType, data, id } = template;
      return { template: { blockType, data, id } };
    },
    path: VE_BLOCK_TEMPLATE_PATH,
    readAsked: readAskedTemplate,
    refusedAnswer: NO_TEMPLATE,
  });
