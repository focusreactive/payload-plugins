import type { System } from "@focus-reactive/payload-plugin-guard";
import type { CollectionSlug, GlobalSlug, Payload } from "payload";

import type { ExperimentContext } from "../experiment/context";
import type { Manifest } from "../types/manifest";
import { isInTransaction } from "../utils/runEach";
import { serialQueue } from "../utils/serialQueue";

export interface ManifestStore {
  write(path: string, variants: object[]): Promise<void>;
  clear(path: string): Promise<void>;
}

const queues = new Map<string, ReturnType<typeof serialQueue>>();

// Each write rewrites the whole manifest, so writes from one process run one at a time to not drop each other's keys.
const serialized = <T>(slug: string, run: () => Promise<T>): Promise<T> => {
  const queue = queues.get(slug) ?? serialQueue();
  queues.set(slug, queue);
  return queue(run);
};

const asManifest = (value: unknown): Manifest =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? { ...(value as Manifest) }
    : {};

const globalStore = (slug: GlobalSlug, { req, system: systemFor }: ExperimentContext) => {
  const system = systemFor("write the A/B manifest");
  const change = async (edit: (manifest: Manifest) => Manifest | null) => {
    const rewrite = async () => {
      const current = await system.findGlobal({ slug, depth: 0 });
      const manifest = edit(asManifest((current as { manifest?: unknown }).manifest));
      if (manifest) {
        await system.updateGlobal({ slug, data: { manifest }, depth: 0 });
      }
    };
    // In a transaction the queue is not enough: it moves on before the commit, and the next save would read the old manifest, or wait here for a lock whose holder waits in the queue.
    if (await isInTransaction(req)) {
      await system.lockGlobal({ slug });
      await rewrite();
    } else {
      await serialized(slug, rewrite);
    }
  };
  return {
    write: (path, variants) =>
      change((manifest) =>
        JSON.stringify(manifest[path]) === JSON.stringify(variants)
          ? null
          : { ...manifest, [path]: variants }
      ),
    clear: (path) =>
      change((manifest) => {
        if (!Object.hasOwn(manifest, path)) {
          return null;
        }
        const { [path]: _cleared, ...rest } = manifest;
        return rest;
      }),
  } satisfies ManifestStore;
};

export const manifestStore = (ctx: ExperimentContext): ManifestStore => {
  const { storage } = ctx.options;
  return storage.globalSlug !== undefined
    ? globalStore(storage.globalSlug as GlobalSlug, ctx)
    : {
        write: (path, variants) => storage.write(path, variants),
        clear: (path) => storage.clear(path),
      };
};

/** Saves an empty manifest once, because a save can only lock a manifest that exists. */
export const createManifest = async (
  payload: Payload,
  slug: GlobalSlug,
  system: System<CollectionSlug | GlobalSlug>
) => {
  try {
    const stored = (await system.findGlobal({ slug, depth: 0 })) as { createdAt?: unknown };
    if (!stored.createdAt) await system.updateGlobal({ slug, data: { manifest: {} }, depth: 0 });
  } catch (error) {
    payload.logger.warn(
      { err: error },
      `[ab] cannot create the global ${slug}; run the migrations`
    );
  }
};
