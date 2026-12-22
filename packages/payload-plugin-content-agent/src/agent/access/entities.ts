import type {
  Block,
  Field,
  Payload,
  SanitizedCollectionConfig,
  SanitizedGlobalConfig,
} from "payload";
import { isRecord } from "../../borders.js";
import { embeddedBlocksOf } from "../../schema/introspectFields.js";

export type AccessOperation = "read" | "create" | "update";

export interface AccessTarget {
  collection?: string;
  global?: string;
}

/** A field access rule of Payload, called with the arguments Payload gives it. */
type FieldRule = (args: Record<string, unknown>) => unknown;

type NamedField = Field & { name: string };

/** One collection or global of the config, with what its field rules make necessary. */
export interface AccessEntity {
  target: AccessTarget;
  slug: string;
  config: SanitizedCollectionConfig | SanitizedGlobalConfig;
  /** A field with a read rule: a read can hide a part of a document. */
  readRules: boolean;
  createRules: boolean;
  updateRules: boolean;
  /** The collections whose documents a join field lists. */
  joined: string[];
}

export type BlocksBySlug = Map<string, Block>;

export const blocksOf = (payload: Payload): BlocksBySlug =>
  new Map((payload.config.blocks ?? []).map((block) => [block.slug, block]));

export function fieldRule(field: object, operation: AccessOperation): FieldRule | undefined {
  const access: unknown = "access" in field ? field.access : undefined;
  const rule: unknown = isRecord(access) ? access[operation] : undefined;

  return typeof rule === "function" ? (rule as FieldRule) : undefined;
}

const isBlock = (entry: Block | undefined): entry is Block => entry !== undefined;

/** The block types a `blocks` field takes. */
export function blockTypesOf(
  field: Extract<Field, { type: "blocks" }>,
  bySlug: BlocksBySlug
): Block[] {
  return [...(field.blockReferences ?? []), ...(field.blocks ?? [])]
    .map((entry) => (typeof entry === "string" ? bySlug.get(entry) : entry))
    .filter(isBlock);
}

export const isNamed = (field: Field): field is NamedField =>
  "name" in field && typeof field.name === "string" && field.name !== "";

/** A layout field holds no value: its fields belong to the object around it. */
export function layoutFields(field: Field): Field[] | null {
  if (field.type === "tabs")
    return field.tabs.map((tab) =>
      "name" in tab && tab.name
        ? ({ ...tab, type: "group", name: tab.name } as Field)
        : ({ type: "row", fields: tab.fields } as Field)
    );
  if (field.type === "row" || field.type === "collapsible") return field.fields;

  return field.type === "group" && !isNamed(field) ? field.fields : null;
}

interface FieldFacts {
  read: boolean;
  create: boolean;
  update: boolean;
  joined: Set<string>;
}

function noteFields(
  fields: Field[],
  bySlug: BlocksBySlug,
  facts: FieldFacts,
  seen: Set<Block>
): void {
  for (const field of fields) {
    const layout = layoutFields(field);

    if (layout) {
      noteFields(layout, bySlug, facts, seen);
      continue;
    }

    for (const operation of ["read", "create", "update"] as const)
      if (fieldRule(field, operation)) facts[operation] = true;
    if (field.type === "join") for (const slug of [field.collection].flat()) facts.joined.add(slug);
    if (field.type === "group" || field.type === "array")
      noteFields(field.fields, bySlug, facts, seen);
    const blocks =
      field.type === "blocks"
        ? blockTypesOf(field, bySlug)
        : field.type === "richText"
          ? embeddedBlocksOf(field, bySlug)
          : [];

    for (const block of blocks) {
      if (seen.has(block)) continue;
      seen.add(block);
      noteFields(block.fields, bySlug, facts, seen);
    }
  }
}

function entityOf(
  target: AccessTarget,
  config: AccessEntity["config"],
  bySlug: BlocksBySlug
): AccessEntity {
  const facts: FieldFacts = { read: false, create: false, update: false, joined: new Set() };

  noteFields(config.fields, bySlug, facts, new Set());

  return {
    target,
    slug: config.slug,
    config,
    readRules: facts.read,
    createRules: facts.create,
    updateRules: facts.update,
    joined: [...facts.joined],
  };
}

const byConfig = new WeakMap<object, AccessEntity[]>();

/** Every collection and global of the site. The config does not change while the site runs. */
export function accessEntities(payload: Payload): AccessEntity[] {
  const { config } = payload;
  const known = byConfig.get(config);

  if (known) return known;
  const bySlug = blocksOf(payload);
  const entities = [
    ...(config.collections ?? []).map((entry) =>
      entityOf({ collection: entry.slug }, entry, bySlug)
    ),
    ...(config.globals ?? []).map((entry) => entityOf({ global: entry.slug }, entry, bySlug)),
  ];

  byConfig.set(config, entities);

  return entities;
}
