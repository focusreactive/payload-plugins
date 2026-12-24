import {
  docAccessOperation,
  docAccessOperationGlobal,
  type PayloadRequest,
  type SanitizedPermissions,
} from "payload";

import { canReadGlobal } from "../data";
import {
  adminHref,
  canRead,
  collectionConfig,
  documentHref,
  documentTitle,
  globalName,
} from "./shared";

export const BATCH = 50;
const MAX_BATCHES = 5;

export type Target = { collection: string; id: string } | { global: string };

export type ReadableTargets = {
  docs: Map<string, Record<string, unknown>>;
  globals: Set<string>;
};

export const targetKey = (target: Target) =>
  "global" in target ? `global:${target.global}` : `${target.collection}:${target.id}`;

export const readableTargets = async (
  {
    req,
    permissions,
    rowsById,
  }: {
    req: PayloadRequest;
    permissions: SanitizedPermissions | undefined;
    rowsById: (collection: string, ids: string[]) => Promise<Record<string, unknown>[]>;
  },
  targets: Target[]
): Promise<ReadableTargets> => {
  const ids = new Map<string, Set<string>>();
  const globalSlugs = new Set<string>();
  for (const target of targets) {
    if ("global" in target) {
      globalSlugs.add(target.global);
    } else if (
      collectionConfig(req, target.collection) &&
      canRead(permissions, target.collection)
    ) {
      ids.set(target.collection, (ids.get(target.collection) ?? new Set()).add(target.id));
    }
  }
  const docs = new Map<string, Record<string, unknown>>();
  const globals = new Set<string>();
  await Promise.all([
    ...[...ids].map(async ([collection, wanted]) => {
      for (const doc of await rowsById(collection, [...wanted])) {
        docs.set(targetKey({ collection, id: String(doc.id) }), doc);
      }
    }),
    ...[...globalSlugs].map(async (slug) => {
      if (
        req.payload.config.globals.some((global) => global.slug === slug) &&
        (await canReadGlobal(req, slug))
      ) {
        globals.add(slug);
      }
    }),
  ]);
  return { docs, globals };
};

export const isReadable = (readable: ReadableTargets, target: Target) =>
  "global" in target ? readable.globals.has(target.global) : readable.docs.has(targetKey(target));

export const targetLink = (
  req: PayloadRequest,
  { docs }: ReadableTargets,
  target: Target
): { title: string; href: string } =>
  "global" in target
    ? {
        title: globalName(req, target.global),
        href: adminHref(req, `/globals/${target.global}`),
      }
    : {
        title: documentTitle(
          req,
          target.collection,
          docs.get(targetKey(target)) ?? { id: target.id }
        ),
        href: documentHref(req, target.collection, target.id),
      };

export const canPublishTarget = async (
  req: PayloadRequest,
  permissions: SanitizedPermissions | undefined,
  target: Target
): Promise<boolean> => {
  const data = { _status: "published" };
  if ("global" in target) {
    const globalConfig = req.payload.config.globals.find(({ slug }) => slug === target.global);
    if (!(globalConfig && permissions?.globals?.[target.global]?.update)) {
      return false;
    }
    return Boolean((await docAccessOperationGlobal({ data, globalConfig, req })).update);
  }
  const config = collectionConfig(req, target.collection);
  if (!(config && permissions?.collections?.[target.collection]?.update)) {
    return false;
  }
  const access = await docAccessOperation({
    id: target.id,
    collection: { config },
    data,
    req,
  } as Parameters<typeof docAccessOperation>[0]);
  return Boolean(access.update);
};

export const collectBatches = async <Raw, Kept>({
  fetch,
  keep,
  want,
}: {
  fetch: (page: number) => Promise<Raw[]>;
  keep: (rows: Raw[]) => Promise<Kept[]>;
  want: number;
}): Promise<{ rows: Kept[]; exhausted: boolean }> => {
  const rows: Kept[] = [];
  for (let page = 1; page <= MAX_BATCHES; page += 1) {
    const batch = await fetch(page);
    rows.push(...(await keep(batch)));
    if (batch.length < BATCH) {
      return { rows, exhausted: true };
    }
    if (rows.length >= want) {
      break;
    }
  }
  return { rows, exhausted: false };
};
