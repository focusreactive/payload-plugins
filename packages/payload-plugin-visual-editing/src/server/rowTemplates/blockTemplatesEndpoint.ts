import type { RegisterEndpoint } from "../guarded.js";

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
import { projectLocaleOf } from "../localeCodesKeyingValues.js";
import { storedDocumentOf } from "../storedDocument.js";
import { blockTemplatesOf, offeredTemplates, withoutData } from "./blockTemplates.js";

type AskedTemplate = { field: VeRowsField; templateId: string };

type TemplatesAnswer = { templates: VeBlockTemplateOption[] };

type TemplateAnswer = { template: VeBlockTemplateData | null };

const NO_TEMPLATES: TemplatesAnswer = { templates: [] };

const NO_TEMPLATE: TemplateAnswer = { template: null };

const referencedBlocksOf = ({ payload }: SignedInRequest): Record<string, unknown> =>
  Object.fromEntries((payload.config.blocks ?? []).map((block) => [block.slug, block]));

export const templatesFor = async (
  req: SignedInRequest,
  field: VeRowsField,
  ofThePlugin: BlockTemplates | undefined,
  templateId?: string
): Promise<BlockTemplate[]> => {
  const provide = blockTemplatesOf(req.payload, ofThePlugin);
  const document = storedDocumentOf(req.payload, field);
  if (!provide || !document || !(await document.mayUpdate(req, field.locale))) return [];
  const blockSlugs = blockSlugsAt(document.schemaFields(), field.path, referencedBlocksOf(req));
  if (blockSlugs.length === 0) return [];
  const provided: unknown = await provide({
    blockSlugs,
    document: veDocumentOf(field),
    locale: field.locale,
    path: field.path,
    req,
    ...(templateId !== undefined && { templateId }),
  });
  return offeredTemplates(provided, blockSlugs, req);
};

const readAskedTemplate = (body: unknown): AskedTemplate | null => {
  const field = readRowsField(body);
  if (!field || !isPlainObject(body) || typeof body.templateId !== "string") return null;
  return { field, templateId: body.templateId };
};

const inTheProject = (
  req: SignedInRequest,
  { locale, ...field }: VeRowsField
): VeRowsField | null => {
  const inProject = projectLocaleOf(req.payload, locale);
  if (!inProject) return null;
  return { ...field, ...(inProject.locale !== undefined && { locale: inProject.locale }) };
};

export const blockTemplatesEndpoint = (ofThePlugin: BlockTemplates | undefined): RegisterEndpoint =>
  signedInEndpoint({
    answer: async (req, asked: VeRowsField) => {
      const field = inTheProject(req, asked);
      if (!field) return BODY_UNREADABLE;
      const templates = await templatesFor(req, field, ofThePlugin);
      return { templates: templates.map(withoutData) };
    },
    path: VE_BLOCK_TEMPLATES_PATH,
    readAsked: readRowsField,
    refusedAnswer: NO_TEMPLATES,
  });

export const blockTemplateEndpoint = (ofThePlugin: BlockTemplates | undefined): RegisterEndpoint =>
  signedInEndpoint({
    answer: async (
      req,
      { field: asked, templateId }: AskedTemplate
    ): Promise<TemplateAnswer | typeof BODY_UNREADABLE> => {
      const field = inTheProject(req, asked);
      if (!field) return BODY_UNREADABLE;
      const templates = await templatesFor(req, field, ofThePlugin, templateId);
      const template = templates.find(({ id }) => id === templateId);
      if (!template) return NO_TEMPLATE;
      const { blockType, data, id } = template;
      return { template: { blockType, data, id } };
    },
    fromTheAdminAlone: true,
    path: VE_BLOCK_TEMPLATE_PATH,
    readAsked: readAskedTemplate,
    refusedAnswer: NO_TEMPLATE,
  });
