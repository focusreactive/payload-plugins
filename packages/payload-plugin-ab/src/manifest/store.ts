import type { GlobalSlug } from "payload";

import type { ExperimentContext } from "../experiment/context";
import type { Manifest } from "../types/manifest";
import { isInTransaction } from "../utils/runEach";
import { serialQueue } from "../utils/serialQueue";

export interface ManifestStore {
  write(path: string, variants: object[]): Promise<void>;
  clear(path: string): Promise<void>;
}

const serialized = serialQueue();

/** Runs one rebuild of a test at a time. Each one reads the pages first and then rewrites the whole manifest, so two at once would drop each other's changes. */
export const withManifestLock = async <T>(
  { req, system }: ExperimentContext,
  run: () => Promise<T>
): Promise<T> => {
  // In a transaction the queue is not enough: it moves on before the commit, and the next save would not see this one.
  if (!(await isInTransaction(req))) return await serialized(run);
  await system("wait for other saves that change the A/B manifest").lockUntilCommit("manifest");
  return await run();
};

const asManifest = (value: unknown): Manifest =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? { ...(value as Manifest) }
    : {};

const globalStore = (slug: GlobalSlug, { system: systemFor }: ExperimentContext) => {
  const system = systemFor("write the A/B manifest");
  const change = async (edit: (manifest: Manifest) => Manifest | null) => {
    const current = await system.findGlobal({ slug, depth: 0 });
    const manifest = edit(asManifest((current as { manifest?: unknown }).manifest));
    if (manifest) {
      await system.updateGlobal({ slug, data: { manifest }, depth: 0 });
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

/** Use it only inside `withManifestLock`. */
export const manifestStore = (ctx: ExperimentContext): ManifestStore => {
  const { storage } = ctx.options;
  return storage.globalSlug !== undefined
    ? globalStore(storage.globalSlug as GlobalSlug, ctx)
    : {
        write: (path, variants) => storage.write(path, variants),
        clear: (path) => storage.clear(path),
      };
};
