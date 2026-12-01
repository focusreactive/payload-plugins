import type { CollectionSlug, Config, PayloadRequest } from "payload";

import { cleanPresetData } from "./components/utils.js";

export type BlockTemplate = {
  id: string;
  label: string;
  blockType: string;
  imageURL?: string;
  imageAltText?: string;
  data: Record<string, unknown>;
};

export type BlockTemplatesArgs = {
  req: PayloadRequest;
  blockSlugs: string[];
  locale: string | undefined;
};

export type BlockTemplates = (args: BlockTemplatesArgs) => Promise<BlockTemplate[]>;

type PresetBlockTemplatesOptions = {
  slug: string;
  excludeKeys: string[];
};

type CustomConfig = Config["custom"];

export const VISUAL_EDITING_CUSTOM_KEY = "visualEditing";

export const BLOCK_TEMPLATES_CUSTOM_KEY = "blockTemplates";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const textOf = (value: unknown): string | undefined =>
  typeof value === "string" && value !== "" ? value : undefined;

const BLOCK_TYPE_KEY = "blockType";

const dataOf = (block: Record<string, unknown>, excludeKeys: Set<string>) => {
  const excludedInsideTheBlock = new Set(excludeKeys);
  excludedInsideTheBlock.delete(BLOCK_TYPE_KEY);
  return Object.fromEntries(
    Object.entries(block)
      .filter(([key]) => !excludeKeys.has(key))
      .map(([key, value]) => [key, cleanPresetData(value, excludedInsideTheBlock)])
  );
};

const templateOf = (preset: unknown, excludeKeys: Set<string>): BlockTemplate | null => {
  if (!isRecord(preset) || !Array.isArray(preset.presetBlock)) return null;
  const [block]: unknown[] = preset.presetBlock;
  const id = typeof preset.id === "string" || typeof preset.id === "number" ? preset.id : null;
  if (!isRecord(block) || typeof block.blockType !== "string" || id === null) return null;
  const preview = isRecord(preset.preview) ? preset.preview : {};
  const imageURL = textOf(preview.url);
  const imageAltText = textOf(preview.alt);
  return {
    blockType: block.blockType,
    data: dataOf(block, excludeKeys),
    id: String(id),
    label: textOf(preset.name) ?? String(id),
    ...(imageURL !== undefined && { imageURL }),
    ...(imageAltText !== undefined && { imageAltText }),
  };
};

export const createPresetBlockTemplates =
  ({ excludeKeys, slug }: PresetBlockTemplatesOptions): BlockTemplates =>
  async ({ blockSlugs, locale, req }) => {
    const { docs } = await req.payload.find({
      collection: slug as CollectionSlug,
      depth: 1,
      overrideAccess: false,
      pagination: false,
      req,
      user: req.user,
      ...(locale !== undefined && { locale: locale as never }),
    });
    const excluded = new Set(excludeKeys);
    return docs
      .map((preset) => templateOf(preset, excluded))
      .filter(
        (template): template is BlockTemplate =>
          template !== null && blockSlugs.includes(template.blockType)
      );
  };

export const withBlockTemplates = (custom: CustomConfig, provide: BlockTemplates): CustomConfig => {
  const ofVisualEditing: unknown = custom?.[VISUAL_EDITING_CUSTOM_KEY];
  const known = isRecord(ofVisualEditing) ? ofVisualEditing : {};
  return {
    ...custom,
    [VISUAL_EDITING_CUSTOM_KEY]: {
      ...known,
      [BLOCK_TEMPLATES_CUSTOM_KEY]: known[BLOCK_TEMPLATES_CUSTOM_KEY] ?? provide,
    },
  };
};
