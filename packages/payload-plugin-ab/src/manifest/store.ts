import type { System } from "@focus-reactive/payload-plugin-guard";
import type { CollectionSlug, GlobalSlug } from "payload";

import type { StorageAdapter } from "../types/config";
import type { Manifest } from "../types/manifest";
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

const globalStore = (
  slug: GlobalSlug,
  system: System<CollectionSlug | GlobalSlug>
): ManifestStore => {
  const change = (edit: (manifest: Manifest) => Manifest | null) =>
    serialized(slug, async () => {
      const current = await system.findGlobal({ slug, depth: 0 });
      const manifest = edit(asManifest((current as { manifest?: unknown }).manifest));
      if (manifest) {
        await system.updateGlobal({ slug, data: { manifest }, depth: 0 });
      }
    });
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
  };
};

export const manifestStore = (
  storage: StorageAdapter,
  system: System<CollectionSlug | GlobalSlug>
): ManifestStore =>
  storage.globalSlug !== undefined
    ? globalStore(storage.globalSlug as GlobalSlug, system)
    : {
        write: (path, variants) => storage.write(path, variants),
        clear: (path) => storage.clear(path),
      };
