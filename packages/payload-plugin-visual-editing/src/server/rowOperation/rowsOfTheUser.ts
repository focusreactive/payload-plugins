import type { PayloadRequest } from "payload";

import type { PlainObject } from "../../shared/plainObject.js";
import type { StoredRows } from "./storedRows.js";

import { validateBlocksFilterOptions } from "payload";

import { isPlainObject } from "../../shared/plainObject.js";
import { listOf, namedFieldIn, slugOfBlock } from "../../shared/rowsFieldSchema.js";

export type RowsOfTheUser = StoredRows & { mayUpdateTheField: boolean };

type Asked = { req: PayloadRequest; data: unknown };

type FilterOptions = Parameters<typeof validateBlocksFilterOptions>[0]["filterOptions"];

type FieldAccess = (args: object) => boolean | Promise<boolean>;

const NO_BLOCKS: readonly string[] = [];

const updateAccessOf = ({ access }: PlainObject): FieldAccess | null =>
  isPlainObject(access) && typeof access.update === "function"
    ? (access.update as FieldAccess)
    : null;

const idOf = (data: unknown): unknown => (isPlainObject(data) ? data.id : undefined);

const mayUpdate = async (
  field: PlainObject | null,
  { data, req }: Asked,
  siblingData: unknown
): Promise<boolean> => {
  const update = field && updateAccessOf(field);
  if (!update) return field !== null;
  try {
    return Boolean(await update({ data, doc: data, id: idOf(data), req, siblingData }));
  } catch {
    return false;
  }
};

const allowedBlockSlugsOf = async (
  { config, siblingData }: StoredRows,
  { data, req }: Asked
): Promise<readonly string[] | undefined> => {
  if (config.filterOptions === undefined) return undefined;
  try {
    const { allowedBlockSlugs } = await validateBlocksFilterOptions({
      data: data as never,
      filterOptions: config.filterOptions as FilterOptions,
      id: idOf(data) as never,
      req,
      siblingData: (isPlainObject(siblingData) ? siblingData : {}) as never,
      value: [],
    });
    return allowedBlockSlugs;
  } catch {
    return NO_BLOCKS;
  }
};

const hidableSlugsOf = async (held: StoredRows, asked: Asked): Promise<string[]> => {
  const { visibilityField } = held.field;
  if (visibilityField === null) return [];
  const hidable: string[] = [];
  for (const block of held.blocks) {
    const slug = slugOfBlock(block);
    const field = namedFieldIn(listOf(block.fields), visibilityField);
    if (held.field.hidableBlockSlugs.includes(slug) && (await mayUpdate(field, asked, {}))) {
      hidable.push(slug);
    }
  }
  return hidable;
};

const isHidableArrayFor = async (held: StoredRows, asked: Asked): Promise<boolean> => {
  const { isHidableArray, visibilityField } = held.field;
  if (!isHidableArray || visibilityField === null) return false;
  return mayUpdate(namedFieldIn(listOf(held.config.fields), visibilityField), asked, {});
};

export const rowsOfTheUser = async (held: StoredRows, asked: Asked): Promise<RowsOfTheUser> => {
  const allowed = await allowedBlockSlugsOf(held, asked);
  const blocks = allowed
    ? held.blocks.filter((block) => allowed.includes(slugOfBlock(block)))
    : held.blocks;
  return {
    ...held,
    blocks,
    field: {
      ...held.field,
      blockSlugs: blocks.map(slugOfBlock),
      hidableBlockSlugs: await hidableSlugsOf(held, asked),
      isHidableArray: await isHidableArrayFor(held, asked),
    },
    mayUpdateTheField: await mayUpdate(held.config, asked, held.siblingData),
  };
};
