import type {
  CollectionSlug,
  Config,
  GlobalSlug,
  PayloadRequest,
  SelectType,
  Where,
} from "payload";

import { cleanPresetData } from "./components/utils.js";

type BlockTemplate = {
  id: string;
  label: string;
  blockType: string;
  imageURL?: string;
  imageAltText?: string;
  data: Record<string, unknown>;
};

type DocumentOfThePage = {
  kind: "collection" | "global";
  collectionSlug: string;
  docId?: string;
};

export type BlockTemplatesArgs = {
  req: PayloadRequest;
  blockSlugs: string[];
  locale: string | undefined;
  document?: DocumentOfThePage;
  templateId?: string;
};

export type BlockTemplates = (args: BlockTemplatesArgs) => Promise<BlockTemplate[]>;

type PresetBlockTemplatesOptions = {
  slug: string;
  mediaCollection: string;
  presetTypes: string[];
  excludeKeys: string[];
};

type CustomConfig = Config["custom"];

type DocumentId = number | string;

type Picture = { imageURL?: string; imageAltText?: string };

type PresetTemplate = { template: BlockTemplate; preview: DocumentId | undefined };

export const VISUAL_EDITING_CUSTOM_KEY = "visualEditing";

export const BLOCK_TEMPLATES_CUSTOM_KEY = "blockTemplates";

export const PRESET_TEMPLATES_LIMIT = 100;

const TENANT_FIELD = "tenant";

const BLOCK_TYPE_KEY = "blockType";

const BLOCK_TYPE_OF_A_PRESET = "presetBlock.blockType";

const PRESET_FIELDS: SelectType = { name: true, presetBlock: true, preview: true };

const TENANT_ALONE: SelectType = { [TENANT_FIELD]: true };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const textOf = (value: unknown): string | undefined =>
  typeof value === "string" && value !== "" ? value : undefined;

const idOf = (value: unknown): DocumentId | undefined => {
  if (typeof value === "string" && value !== "") return value;
  if (typeof value === "number") return value;
  return isRecord(value) ? idOf(value.id) : undefined;
};

const dataOf = (block: Record<string, unknown>, excludeKeys: Set<string>) => {
  const excludedInsideTheBlock = new Set(excludeKeys);
  excludedInsideTheBlock.delete(BLOCK_TYPE_KEY);
  return Object.fromEntries(
    Object.entries(block)
      .filter(([key]) => !excludeKeys.has(key))
      .map(([key, value]) => [key, cleanPresetData(value, excludedInsideTheBlock)])
  );
};

const templateOf = (
  preset: unknown,
  excludeKeys: Set<string>,
  isNamedInTheLocale: boolean
): PresetTemplate | null => {
  if (!isRecord(preset) || !Array.isArray(preset.presetBlock)) return null;
  const [block]: unknown[] = preset.presetBlock;
  const id = idOf(preset.id);
  const name = textOf(preset.name);
  if (!isRecord(block) || typeof block.blockType !== "string" || id === undefined) return null;
  if (isNamedInTheLocale && name === undefined) return null;
  return {
    preview: idOf(preset.preview),
    template: {
      blockType: block.blockType,
      data: dataOf(block, excludeKeys),
      id: String(id),
      label: name ?? String(id),
    },
  };
};

const holdsTenant = (fields: readonly { name: string }[] | undefined): boolean =>
  Boolean(fields?.some(({ name }) => name === TENANT_FIELD));

const tenantOfTheDocument = async (
  req: PayloadRequest,
  { collectionSlug, docId, kind }: DocumentOfThePage
): Promise<unknown> => {
  const { payload, user } = req;
  const read = {
    depth: 0,
    draft: true,
    overrideAccess: false,
    req,
    select: TENANT_ALONE,
    user,
  };
  if (kind === "global") {
    const global = payload.globals.config.find(({ slug }) => slug === collectionSlug);
    if (!holdsTenant(global?.flattenedFields)) return undefined;
    const found: unknown = await payload.findGlobal({
      ...read,
      slug: collectionSlug as GlobalSlug,
    });
    return isRecord(found) ? found[TENANT_FIELD] : undefined;
  }
  const collection = payload.collections[collectionSlug as CollectionSlug]?.config;
  if (docId === undefined || !holdsTenant(collection?.flattenedFields)) return undefined;
  const found: unknown = await payload.findByID({
    ...read,
    collection: collectionSlug as CollectionSlug,
    disableErrors: true,
    id: docId,
  });
  return isRecord(found) ? found[TENANT_FIELD] : undefined;
};

const tenantOf = async ({ document, req }: BlockTemplatesArgs): Promise<DocumentId | undefined> => {
  const ofTheDocument = document ? idOf(await tenantOfTheDocument(req, document)) : undefined;
  const user: unknown = req.user;
  return ofTheDocument ?? (isRecord(user) ? idOf(user[TENANT_FIELD]) : undefined);
};

const tenantOfThePresets = (
  args: BlockTemplatesArgs,
  slug: string
): Promise<DocumentId | undefined> | undefined => {
  const presets = args.req.payload.collections[slug as CollectionSlug]?.config;
  return holdsTenant(presets?.flattenedFields) ? tenantOf(args) : undefined;
};

const presetsFor = (
  presetTypes: string[],
  tenant: DocumentId | undefined,
  templateId: string | undefined
): Where => ({
  or: presetTypes.map((presetType) => ({ [BLOCK_TYPE_OF_A_PRESET]: { equals: presetType } })),
  ...(tenant !== undefined && { [TENANT_FIELD]: { equals: tenant } }),
  ...(templateId !== undefined && { id: { equals: templateId } }),
});

const pictureOf = (media: Record<string, unknown>): Picture => {
  const imageURL = textOf(media.url);
  const imageAltText = textOf(media.alt);
  return {
    ...(imageURL !== undefined && { imageURL }),
    ...(imageAltText !== undefined && { imageAltText }),
  };
};

const readableMedia = async (
  req: PayloadRequest,
  mediaCollection: string,
  ids: DocumentId[]
): Promise<unknown[]> => {
  try {
    const { docs } = await req.payload.find({
      collection: mediaCollection as CollectionSlug,
      depth: 0,
      limit: ids.length,
      overrideAccess: false,
      pagination: false,
      req,
      user: req.user,
      where: { id: { in: ids } },
    });
    return docs;
  } catch {
    return [];
  }
};

const picturesOf = async (
  req: PayloadRequest,
  mediaCollection: string,
  previews: DocumentId[]
): Promise<Map<string, Picture>> => {
  const pictures = new Map<string, Picture>();
  if (previews.length === 0) return pictures;
  for (const media of await readableMedia(req, mediaCollection, previews)) {
    const id = isRecord(media) ? idOf(media.id) : undefined;
    if (isRecord(media) && id !== undefined) pictures.set(String(id), pictureOf(media));
  }
  return pictures;
};

export const createPresetBlockTemplates =
  ({
    excludeKeys,
    mediaCollection,
    presetTypes,
    slug,
  }: PresetBlockTemplatesOptions): BlockTemplates =>
  async (args) => {
    const { blockSlugs, locale, req, templateId } = args;
    const askedTypes = presetTypes.filter((presetType) => blockSlugs.includes(presetType));
    if (askedTypes.length === 0) return [];
    const { docs } = await req.payload.find({
      collection: slug as CollectionSlug,
      depth: 0,
      limit: PRESET_TEMPLATES_LIMIT,
      overrideAccess: false,
      pagination: false,
      req,
      select: PRESET_FIELDS,
      user: req.user,
      where: presetsFor(askedTypes, await tenantOfThePresets(args, slug), templateId),
      ...(locale !== undefined && { fallbackLocale: false as const, locale: locale as never }),
    });
    const excluded = new Set(excludeKeys);
    const presets = (docs as unknown[])
      .map((preset) => templateOf(preset, excluded, locale !== undefined))
      .filter((preset): preset is PresetTemplate => preset !== null)
      .filter(({ template }) => blockSlugs.includes(template.blockType));
    if (templateId !== undefined) return presets.map(({ template }) => template);
    const previews = presets.flatMap(({ preview }) => (preview === undefined ? [] : [preview]));
    const pictures = await picturesOf(req, mediaCollection, [...new Set(previews)]);
    return presets.map(({ preview, template }) => ({
      ...template,
      ...pictures.get(String(preview)),
    }));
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
