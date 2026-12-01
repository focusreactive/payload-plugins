import type { PayloadRequest, SanitizedPermissions } from "payload";

import { canReadGlobal, findAsViewer } from "../data.js";
import { canRead, collectionConfig } from "./shared.js";

export type Target = { collection: string; id: string } | { global: string };

export type ReadableTargets = {
  docs: Map<string, Record<string, unknown>>;
  globals: Set<string>;
};

export const targetKey = (target: Target) =>
  "global" in target ? `global:${target.global}` : `${target.collection}:${target.id}`;

export const readableTargets = async (
  req: PayloadRequest,
  permissions: SanitizedPermissions | undefined,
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
      const { docs: found } = await findAsViewer(req, {
        collection,
        where: { id: { in: [...wanted] } },
        limit: wanted.size,
        pagination: false,
        draft: true,
        depth: 0,
      });
      for (const doc of found as Record<string, unknown>[]) {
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
