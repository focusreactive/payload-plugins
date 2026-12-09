import { describe, expect, it } from "vitest";

import type { BulkSelectionRepository } from "../model/BulkSelectionRepository.interface.js";
import type { SelectionEntry, UserId } from "../model/SelectionEntry.types.js";

/**
 * Every `forUser` call must share one backing, as two users in one browser tab do.
 */
export type ContractBinding = { forUser: (userId: UserId) => BulkSelectionRepository };

const entry = (id: string, title: string | null = `Title ${id}`): SelectionEntry => ({ id, title });

export function describeBulkSelectionContract(name: string, create: () => ContractBinding): void {
  const setUp = () => create().forUser("u7");

  describe(`BulkSelectionRepository contract: ${name}`, () => {
    it("reads an untouched collection as empty", () => {
      expect(setUp().read("posts")).toEqual([]);
    });

    it("keeps ids and titles, a null title included, in insertion order", () => {
      const repository = setUp();

      const after = repository.add("posts", [entry("3"), entry("1", null), entry("2")]);

      expect(after).toEqual([entry("3"), entry("1", null), entry("2")]);
      expect(repository.read("posts")).toEqual(after);
    });

    it("adds the union: an entry already picked keeps its place and its title", () => {
      const repository = setUp();
      repository.add("posts", [entry("1", "First"), entry("2")]);

      const after = repository.add("posts", [entry("2", "Renamed"), entry("3")]);

      expect(after).toEqual([entry("1", "First"), entry("2"), entry("3")]);
    });

    it("keeps the first of two entries with one id in the same call", () => {
      const repository = setUp();

      const after = repository.add("posts", [entry("1", "First"), entry("1", "Second")]);

      expect(after).toEqual([entry("1", "First")]);
    });

    it("answers the current list for an empty add", () => {
      const repository = setUp();
      repository.add("posts", [entry("1")]);

      expect(repository.add("posts", [])).toEqual([entry("1")]);
    });

    it("removes the listed ids only and ignores ids that were not picked", () => {
      const repository = setUp();
      repository.add("posts", [entry("1"), entry("2"), entry("3")]);

      const after = repository.remove("posts", ["2", "9"]);

      expect(after).toEqual([entry("1"), entry("3")]);
      expect(repository.read("posts")).toEqual(after);
    });

    it("clears one collection and nothing else", () => {
      const repository = setUp();
      repository.add("posts", [entry("1")]);
      repository.add("pages", [entry("1")]);

      expect(repository.clear("posts")).toEqual([]);

      expect(repository.read("posts")).toEqual([]);
      expect(repository.read("pages")).toEqual([entry("1")]);
    });

    it("keeps two collections apart", () => {
      const repository = setUp();

      repository.add("posts", [entry("1")]);
      repository.add("pages", [entry("2")]);
      repository.remove("posts", ["1"]);

      expect(repository.read("posts")).toEqual([]);
      expect(repository.read("pages")).toEqual([entry("2")]);
    });

    it("keeps two users apart", () => {
      const binding = create();
      const first = binding.forUser("u7");
      const second = binding.forUser("u8");

      first.add("posts", [entry("1")]);
      second.add("posts", [entry("2")]);
      first.clear("posts");

      expect(first.read("posts")).toEqual([]);
      expect(second.read("posts")).toEqual([entry("2")]);
    });

    it("lands two adds made back to back", () => {
      const repository = setUp();

      repository.add("posts", [entry("1")]);
      repository.add("posts", [entry("2")]);

      expect(repository.read("posts")).toEqual([entry("1"), entry("2")]);
    });
  });
}
