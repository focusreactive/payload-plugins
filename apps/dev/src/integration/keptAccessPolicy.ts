import {
  defineAccessPolicy,
  filter,
  gate,
  nobody,
  type Filter,
  type Gate,
} from "@focus-reactive/payload-plugin-guard";
import type { SanitizedConfig, Where } from "payload";

type Access = (args: unknown) => boolean | Where | Promise<boolean | Where>;
type AccessRecord = Record<string, Access | undefined>;
type FieldRules = Record<string, Partial<Record<"create" | "read" | "update", Gate>>>;
type PolicyInput = Parameters<typeof defineAccessPolicy>[0];

interface BlockNode {
  slug: string;
  fields?: FieldNode[];
}

interface FieldNode {
  name?: string;
  access?: AccessRecord;
  fields?: FieldNode[];
  tabs?: { name?: string; fields?: FieldNode[] }[];
  blocks?: (BlockNode | string)[];
  blockReferences?: (BlockNode | string)[];
}

interface Entity {
  slug: string;
  access: AccessRecord;
  fields: unknown[];
  versions?: unknown;
  auth?: unknown;
}

const FIELD_OPERATIONS = ["create", "read", "update"] as const;
const PAYLOAD_DEFAULT = new Set([
  "payload-jobs",
  "payload-kv",
  "payload-locked-documents",
  "payload-preferences",
]);

const gates = new WeakMap<Access, Gate>();
const filters = new WeakMap<Access, Filter>();

// A block referenced by slug must get the same gate wherever it is reached, so one access function maps to one gate.
const keptGate = (access: Access): Gate => {
  const known = gates.get(access) ?? gate(async (args) => Boolean(await access(args)));
  gates.set(access, known);
  return known;
};

const kept = (access: Access | undefined): Filter => {
  if (!access) return nobody;
  const known = filters.get(access) ?? filter(async (args) => access(args));
  filters.set(access, known);
  return known;
};

const fieldRules = (entity: Entity, blocks: ReadonlyMap<string, BlockNode>): FieldRules => {
  const rules: FieldRules = {};
  const inside = new Set<BlockNode>();
  const visit = (fields: readonly FieldNode[] | undefined, prefix: string): void => {
    for (const field of fields ?? []) {
      const path = field.name ? `${prefix}${field.name}` : "";
      for (const operation of FIELD_OPERATIONS) {
        const access = field.access?.[operation];
        if (path && access) rules[path] = { ...rules[path], [operation]: keptGate(access) };
      }
      const childPrefix = field.name ? `${path}.` : prefix;
      visit(field.fields, childPrefix);
      for (const tab of field.tabs ?? [])
        visit(tab.fields, tab.name ? `${prefix}${tab.name}.` : prefix);
      for (const entry of [...(field.blocks ?? []), ...(field.blockReferences ?? [])]) {
        const block = typeof entry === "string" ? blocks.get(entry) : entry;
        if (!block || inside.has(block)) continue;
        inside.add(block);
        visit(block.fields, `${path}.${block.slug}.`);
        inside.delete(block);
      }
    }
  };
  visit(entity.fields as FieldNode[], "");
  return rules;
};

const withFields = (entry: Record<string, unknown>, rules: FieldRules) =>
  Object.keys(rules).length > 0 ? { ...entry, fields: rules } : entry;

/**
 * A policy that keeps the access each collection, global and field of a test config was written
 * with, so a suite keeps testing a plugin against the host's own rules; `own` gives the entries of
 * the plugin under test and anything else the suite decides itself.
 */
export const keptAccessPolicy = (
  config: SanitizedConfig,
  own: Pick<PolicyInput, "plugins"> & Partial<Omit<PolicyInput, "plugins">>
) => {
  const isConfigUser = gate(({ req }) => req.user?.collection === config.admin.user);
  const adminFallback = (slug: string) => (slug === config.admin.user ? isConfigUser : nobody);
  const blocks = new Map(
    ((config.blocks ?? []) as unknown as BlockNode[]).map((block) => [block.slug, block])
  );
  const folders = config.folders ? config.folders.slug : undefined;
  const ownCollections = (own.collections ?? {}) as Record<string, unknown>;
  const ownGlobals = (own.globals ?? {}) as Record<string, unknown>;
  const collections = (config.collections as unknown as Entity[])
    .filter(({ slug }) => !(slug in ownCollections) && slug !== "payload-migrations")
    .map((collection) => {
      if (PAYLOAD_DEFAULT.has(collection.slug) || collection.slug === folders) {
        return [collection.slug, "payload-default"];
      }
      const { access } = collection;
      const entry = {
        create: access.create ? keptGate(access.create) : nobody,
        read: kept(access.read),
        update: kept(access.update),
        delete: kept(access.delete),
        ...(collection.versions ? { readVersions: kept(access.readVersions) } : {}),
        ...(collection.auth
          ? {
              admin: access.admin ? keptGate(access.admin) : adminFallback(collection.slug),
              unlock: kept(access.unlock),
            }
          : {}),
      };
      return [collection.slug, withFields(entry, fieldRules(collection, blocks))];
    });
  const globals = (config.globals as unknown as Entity[])
    .filter(({ slug }) => !(slug in ownGlobals))
    .map((global) => {
      if (global.slug === "payload-jobs-stats")
        return [global.slug, { read: nobody, update: nobody }];
      const { access } = global;
      const entry = {
        read: kept(access.read),
        update: kept(access.update),
        ...(global.versions ? { readVersions: kept(access.readVersions) } : {}),
      };
      return [global.slug, withFields(entry, fieldRules(global, blocks))];
    });
  return defineAccessPolicy({
    jobs: { run: isConfigUser, queue: isConfigUser, cancel: isConfigUser },
    ...own,
    collections: {
      ...Object.fromEntries(collections),
      "payload-migrations": { create: nobody, read: nobody, update: nobody, delete: nobody },
      ...ownCollections,
    },
    globals: { ...Object.fromEntries(globals), ...ownGlobals },
  } as PolicyInput);
};
