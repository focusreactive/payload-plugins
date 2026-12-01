import type { Payload, PayloadRequest } from "payload";

import type { VeBlockTemplateOption, VeDocument } from "../../shared/protocol.js";

import { isPlainObject } from "../../shared/plainObject.js";

export type BlockTemplate = VeBlockTemplateOption & {
  data: Record<string, unknown>;
};

export type BlockTemplatesArgs = {
  req: PayloadRequest;
  blockSlugs: string[];
  locale: string | undefined;
  document: VeDocument;
  path: string;
};

export type BlockTemplates = (
  args: BlockTemplatesArgs
) => BlockTemplate[] | Promise<BlockTemplate[]>;

export const VISUAL_EDITING_CUSTOM_KEY = "visualEditing";

export const BLOCK_TEMPLATES_CUSTOM_KEY = "blockTemplates";

const isBlockTemplates = (value: unknown): value is BlockTemplates => typeof value === "function";

export const blockTemplatesOf = (
  payload: Payload,
  ofThePlugin: BlockTemplates | undefined
): BlockTemplates | null => {
  if (ofThePlugin) return ofThePlugin;
  const custom: unknown = payload.config.custom;
  const ofVisualEditing = isPlainObject(custom) ? custom[VISUAL_EDITING_CUSTOM_KEY] : undefined;
  const ofAnotherPlugin = isPlainObject(ofVisualEditing)
    ? ofVisualEditing[BLOCK_TEMPLATES_CUSTOM_KEY]
    : undefined;
  return isBlockTemplates(ofAnotherPlugin) ? ofAnotherPlugin : null;
};

const optionalText = (value: unknown): string | undefined =>
  typeof value === "string" && value !== "" ? value : undefined;

export const readBlockTemplate = (template: unknown): BlockTemplate | null => {
  if (!isPlainObject(template)) return null;
  const { blockType, data, id, label } = template;
  if (typeof id !== "string" || id === "" || typeof blockType !== "string") return null;
  if (!isPlainObject(data)) return null;
  const imageURL = optionalText(template.imageURL);
  const imageAltText = optionalText(template.imageAltText);
  return {
    blockType,
    data,
    id,
    label: optionalText(label) ?? id,
    ...(imageURL !== undefined && { imageURL }),
    ...(imageAltText !== undefined && { imageAltText }),
  };
};

export const withoutData = ({ data: _data, ...option }: BlockTemplate): VeBlockTemplateOption =>
  option;
