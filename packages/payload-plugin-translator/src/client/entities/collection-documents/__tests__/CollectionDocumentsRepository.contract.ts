import { describe, expect, it } from "vitest";

import type { CollectionDocumentsRepository } from "../model/CollectionDocumentsRepository.interface.js";

export type ContractBinding = { repository: CollectionDocumentsRepository };

export const CONTRACT_DOCUMENTS = {
  pages: [
    { id: "1", title: "Home" },
    { id: "2", title: null },
    { id: "3", title: "Contact" },
  ],
  posts: [{ id: "9", title: "Hello" }],
};
export const CONTRACT_LIMIT = 2;

const AT_ENGLISH = { locale: "en" };

export function describeCollectionDocumentsContract(
  name: string,
  create: (
    held: typeof CONTRACT_DOCUMENTS,
    limit: number
  ) => ContractBinding | Promise<ContractBinding>
): void {
  const matching = async (
    collection: string,
    query: Omit<Parameters<CollectionDocumentsRepository["matching"]>[0]["query"], "locale"> = {},
    signal?: AbortSignal
  ) => {
    const { repository } = await create(CONTRACT_DOCUMENTS, CONTRACT_LIMIT);
    return repository.matching({ collection, query: { ...AT_ENGLISH, ...query }, signal });
  };

  describe(`CollectionDocumentsRepository contract: ${name}`, () => {
    describe("matching", () => {
      it("names the documents of a narrowed query, ids as text, an empty title as null", async () => {
        const view = await matching("pages", { where: { id: { in: ["1", "2"] } } });

        expect(view).toEqual({
          total: 2,
          docs: [
            { id: "1", title: "Home" },
            { id: "2", title: null },
          ],
        });
      });

      it("answers a different set for a different query", async () => {
        const view = await matching("pages", { where: { id: { in: ["3"] } } });

        expect(view).toEqual({ total: 1, docs: [{ id: "3", title: "Contact" }] });
      });

      it("narrows by the search text", async () => {
        const view = await matching("pages", { search: "cont" });

        expect(view).toEqual({ total: 1, docs: [{ id: "3", title: "Contact" }] });
      });

      it("keeps the narrowing of a where made of several constraints", async () => {
        const view = await matching("pages", {
          where: { and: [{ id: { in: ["1", "3"] } }, { id: { in: ["3", "2"] } }] },
        });

        expect(view).toEqual({ total: 1, docs: [{ id: "3", title: "Contact" }] });
      });

      it("gives no documents, only the total, when more match than one answer may name", async () => {
        const view = await matching("pages");

        expect(view).toEqual({ total: 3, docs: null });
      });

      it("reads one collection without the other's documents", async () => {
        const view = await matching("posts");

        expect(view).toEqual({ total: 1, docs: [{ id: "9", title: "Hello" }] });
      });

      it("rejects at once when the signal is already aborted", async () => {
        const controller = new AbortController();
        controller.abort();

        await expect(matching("posts", {}, controller.signal)).rejects.toBeDefined();
      });
    });

    describe("titles", () => {
      const titles = async (collection: string, ids: readonly string[]) => {
        const { repository } = await create(CONTRACT_DOCUMENTS, CONTRACT_LIMIT);
        return repository.titles({ collection, ids, locale: "en", titleField: "title" });
      };

      it("gives each readable id its title, and null for an empty one", async () => {
        const found = await titles("pages", ["1", "2"]);

        expect(found).toEqual(
          new Map([
            ["1", "Home"],
            ["2", null],
          ])
        );
      });

      it("leaves an id that does not exist out of the map", async () => {
        const found = await titles("pages", ["3", "never-created"]);

        expect([...found.keys()]).toEqual(["3"]);
      });

      it("answers an empty map for no ids", async () => {
        expect((await titles("pages", [])).size).toBe(0);
      });

      it("does not read another collection's documents", async () => {
        expect((await titles("posts", ["1"])).size).toBe(0);
      });
    });
  });
}
