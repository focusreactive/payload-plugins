import { describe, expect, it, vi } from "vitest";

import type { ExperimentContext } from "../../src/experiment/context";
import { manifestStore } from "../../src/manifest/store";

interface Stored {
  manifest: Record<string, object[]>;
}

/** A database where a transaction locks the row it changes until the commit, as Postgres does. */
const database = () => {
  let committed: Stored = { manifest: {} };
  let lockedUntil = Promise.resolve();

  const save = (transactionID?: string) => {
    let own: Stored | undefined;
    let commit = () => {};
    const lockGlobal = async () => {
      if (own) return;
      const before = lockedUntil;
      let unlock = () => {};
      lockedUntil = new Promise((resolve) => {
        unlock = resolve;
      });
      await before;
      own = committed;
      commit = () => {
        committed = own as Stored;
        unlock();
      };
    };
    const system = {
      lockGlobal: vi.fn(lockGlobal),
      findGlobal: async () => own ?? committed,
      updateGlobal: async ({ data }: { data: Stored }) => {
        if (transactionID) own = data;
        else committed = data;
      },
    };
    const store = manifestStore({
      req: { transactionID },
      system: () => system,
      options: { storage: { globalSlug: "_abManifest" } },
    } as unknown as ExperimentContext);
    return { ...store, system, commit: () => commit() };
  };
  return { save, keys: () => new Set(Object.keys(committed.manifest)) };
};

describe("the manifest global with two saves at the same moment", () => {
  it("finishes both transactions with several entries each and keeps all of them", async () => {
    const { save, keys } = database();
    const saveWith = async (path: string) => {
      const transaction = save(path);
      await transaction.write(`/en${path}`, [{}]);
      await transaction.write(`/de${path}`, [{}]);
      transaction.commit();
    };
    await Promise.all([saveWith("/a"), saveWith("/b")]);
    expect(keys()).toEqual(new Set(["/de/a", "/de/b", "/en/a", "/en/b"]));
  });

  it("runs writes without a transaction one after another", async () => {
    const { save, keys } = database();
    const [first, second] = [save(), save()];
    await Promise.all([first.write("/a", [{}]), second.write("/b", [{}])]);
    expect(keys()).toEqual(new Set(["/a", "/b"]));
    expect(first.system.lockGlobal).not.toHaveBeenCalled();
  });
});
