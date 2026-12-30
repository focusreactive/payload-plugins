import { describe, expect, it, vi } from "vitest";

import type { ExperimentContext } from "../../src/experiment/context";
import { manifestStore, withManifestLock } from "../../src/manifest/store";

interface Stored {
  manifest: Record<string, object[]>;
}

/** A database where a transaction sees what was committed before it took the lock, as Postgres does. */
const database = () => {
  let committed: Stored = { manifest: {} };
  let lockedUntil = Promise.resolve();

  const save = (transactionID?: string) => {
    let own: Stored | undefined;
    let commit = () => {};
    const system = {
      lockUntilCommit: vi.fn(async () => {
        const before = lockedUntil;
        let unlock = () => {};
        lockedUntil = new Promise((resolve) => {
          unlock = resolve;
        });
        await before;
        commit = () => {
          committed = own ?? committed;
          unlock();
        };
      }),
      findGlobal: async () => own ?? committed,
      updateGlobal: async ({ data }: { data: Stored }) => {
        if (transactionID) own = data;
        else committed = data;
      },
    };
    const ctx = {
      req: { transactionID },
      system: () => system,
      options: { storage: { globalSlug: "_abManifest" } },
    } as unknown as ExperimentContext;
    const write = (...paths: string[]) =>
      withManifestLock(ctx, async () => {
        for (const path of paths) await manifestStore(ctx).write(path, [{}]);
      });
    return { write, system, commit: () => commit() };
  };
  return { save, keys: () => new Set(Object.keys(committed.manifest)) };
};

describe("the manifest global with two saves at the same moment", () => {
  it("keeps the entries of both transactions", async () => {
    const { save, keys } = database();
    const saveWith = async (path: string) => {
      const transaction = save(path);
      await transaction.write(`/en${path}`, `/de${path}`);
      transaction.commit();
    };
    await Promise.all([saveWith("/a"), saveWith("/b")]);
    expect(keys()).toEqual(new Set(["/de/a", "/de/b", "/en/a", "/en/b"]));
  });

  it("runs writes without a transaction one after another", async () => {
    const { save, keys } = database();
    const [first, second] = [save(), save()];
    await Promise.all([first.write("/a"), second.write("/b")]);
    expect(keys()).toEqual(new Set(["/a", "/b"]));
    expect(first.system.lockUntilCommit).not.toHaveBeenCalled();
  });
});
