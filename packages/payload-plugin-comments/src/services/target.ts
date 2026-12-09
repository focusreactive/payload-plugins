import { type Caller, GuardError } from "@focus-reactive/payload-plugin-guard";
import type { CollectionSlug, GlobalSlug, Where } from "payload";
import type { CommentsServer } from "./context";
import { isId } from "./input";
import { relationId, type TenantId } from "./tenancy";

export type Target =
  | { kind: "collection"; collection: CollectionSlug; id: number }
  | { kind: "global"; global: GlobalSlug };

export interface TargetInput {
  collectionSlug?: unknown;
  documentId?: unknown;
  globalSlug?: unknown;
}

export interface TargetRef {
  collectionSlug?: string | null;
  documentId?: number | null;
  globalSlug?: string | null;
}

type SlugCheck = (input: unknown) => string;

export const parseTarget = (
  server: CommentsServer,
  slug: SlugCheck,
  { collectionSlug, documentId, globalSlug }: TargetInput
): Target => {
  if (globalSlug != null) {
    const global = slug(globalSlug);
    if (!server.globals.has(global)) {
      throw new GuardError(400, "Unknown global");
    }
    return { kind: "global", global: global as GlobalSlug };
  }
  const collection = slug(collectionSlug);
  if (!server.collections.has(collection)) {
    throw new GuardError(400, "Unknown collection");
  }
  if (!isId(documentId)) {
    throw new GuardError(400, "documentId is required");
  }
  return { kind: "collection", collection: collection as CollectionSlug, id: documentId };
};

export const parseOptionalTarget = (
  server: CommentsServer,
  slug: SlugCheck,
  input: TargetInput
): Target | null =>
  input.globalSlug == null && input.collectionSlug == null
    ? null
    : parseTarget(server, slug, input);

export const targetWhere = (target: Target): Where =>
  target.kind === "global"
    ? { globalSlug: { equals: target.global } }
    : {
        and: [
          { collectionSlug: { equals: target.collection } },
          { documentId: { equals: target.id } },
        ],
      };

export const configuredTargetsWhere = ({ collections, globals }: CommentsServer): Where => ({
  or: [
    ...(collections.size > 0 ? [{ collectionSlug: { in: [...collections] } }] : []),
    ...(globals.size > 0 ? [{ globalSlug: { in: [...globals] } }] : []),
  ],
});

export const targetOf = (ref: TargetRef): Target | null => {
  if (ref.globalSlug) {
    return { kind: "global", global: ref.globalSlug as GlobalSlug };
  }
  if (ref.collectionSlug && isId(ref.documentId)) {
    return {
      kind: "collection",
      collection: ref.collectionSlug as CollectionSlug,
      id: ref.documentId,
    };
  }
  return null;
};

export const targetKey = (target: Target) =>
  target.kind === "global" ? `global:${target.global}` : `${target.collection}:${target.id}`;

const notFound = () => new GuardError(404, "Not Found");

const readableGlobal = async (caller: Caller, global: GlobalSlug) =>
  (await caller.findGlobalOrNull({ slug: global, depth: 0 })) !== null;

export const readTarget = async (
  { tenancy }: CommentsServer,
  caller: Caller,
  target: Target
): Promise<TenantId | null> => {
  if (target.kind === "global") {
    if (!(await readableGlobal(caller, target.global))) {
      throw notFound();
    }
    return null;
  }
  const doc = await caller.findByIDOrNull({
    collection: target.collection,
    id: target.id,
    depth: 0,
    draft: true,
  });
  if (!doc) {
    throw notFound();
  }
  return tenancy ? relationId((doc as Record<string, unknown>)[tenancy.documentField]) : null;
};

export const canReadTarget = async (caller: Caller, target: Target) =>
  target.kind === "global"
    ? await readableGlobal(caller, target.global)
    : (await caller.findByIDOrNull({
        collection: target.collection,
        id: target.id,
        depth: 0,
        draft: true,
        select: { id: true },
      })) !== null;

export const readableTargetKeys = async (caller: Caller, refs: readonly TargetRef[]) => {
  const ids = new Map<CollectionSlug, Set<number>>();
  const globals = new Set<GlobalSlug>();
  for (const target of refs.map(targetOf)) {
    if (target?.kind === "global") {
      globals.add(target.global);
    } else if (target) {
      ids.set(target.collection, (ids.get(target.collection) ?? new Set()).add(target.id));
    }
  }
  const readable = new Set<string>();
  await Promise.all([
    ...[...ids].map(async ([collection, set]) => {
      const { docs } = await caller.find({
        collection,
        where: { id: { in: [...set] } },
        depth: 0,
        draft: true,
        limit: set.size,
        pagination: false,
        select: { id: true },
      });
      for (const doc of docs as { id: number }[]) {
        readable.add(targetKey({ kind: "collection", collection, id: Number(doc.id) }));
      }
    }),
    ...[...globals].map(async (global) => {
      if (await readableGlobal(caller, global)) {
        readable.add(targetKey({ kind: "global", global }));
      }
    }),
  ]);
  return readable;
};
