// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

import { SessionStorageBulkSelectionRepository } from "../api/SessionStorageBulkSelectionRepository.js";
import { SelectionWriteRefusedError } from "../model/SelectionWriteRefusedError.js";

const KEY = "translator.bulk-selection.v1:u7:posts";
const entry = { id: "1", title: "First" };

beforeEach(() => {
  sessionStorage.clear();
});

describe("the selection in session storage", () => {
  it("keeps one list per user and collection under a versioned key", () => {
    new SessionStorageBulkSelectionRepository("u7").add("posts", [entry]);

    expect(JSON.parse(sessionStorage.getItem(KEY) ?? "null")).toEqual([entry]);
  });

  it("touches no storage until the first call", () => {
    const getStorage = vi.fn(() => sessionStorage);

    const repository = new SessionStorageBulkSelectionRepository("u7", getStorage);
    expect(getStorage).not.toHaveBeenCalled();

    repository.read("posts");
    expect(getStorage).toHaveBeenCalled();
  });

  it.each([
    ["text that is not JSON", "{not json"],
    ["JSON that is not a list", '{"id":"1"}'],
    ["entries without a title", '[{"id":"1"}]'],
    ["entries whose id is not a string", '[{"id":1,"title":null}]'],
  ])("reads %s as empty and removes the key", (_name, stored) => {
    sessionStorage.setItem(KEY, stored);

    expect(new SessionStorageBulkSelectionRepository("u7").read("posts")).toEqual([]);

    expect(sessionStorage.getItem(KEY)).toBeNull();
  });

  it("removes the selections of other users on its first read and keeps everything else", () => {
    sessionStorage.setItem("translator.bulk-selection.v1:u7:posts", "[]");
    sessionStorage.setItem("translator.bulk-selection.v1:u8:posts", "[]");
    sessionStorage.setItem("translator.bulk-selection.v1:u8:pages", "[]");
    sessionStorage.setItem("translator.bulk-selection.v2:u8:posts", "[]");
    sessionStorage.setItem("unrelated", "x");

    new SessionStorageBulkSelectionRepository("u7").read("posts");

    expect(Object.keys(sessionStorage).sort()).toEqual([
      "translator.bulk-selection.v1:u7:posts",
      "translator.bulk-selection.v2:u8:posts",
      "unrelated",
    ]);
  });

  it("keeps the selection of a user whose id holds a colon when it reads again", () => {
    new SessionStorageBulkSelectionRepository("a:b").add("posts", [entry]);

    expect(new SessionStorageBulkSelectionRepository("a:b").read("posts")).toEqual([entry]);
  });
});

const unusable = (overrides: Partial<Storage>): (() => Storage) => {
  const working = {
    getItem: (key: string) => sessionStorage.getItem(key),
    setItem: (key: string, value: string) => sessionStorage.setItem(key, value),
    removeItem: (key: string) => sessionStorage.removeItem(key),
    key: (index: number) => sessionStorage.key(index),
    length: 0,
  };
  return () => ({ ...working, ...overrides }) as Storage;
};

describe("the selection when storage is not usable", () => {
  it.each([
    [
      "a getter that throws",
      () => {
        throw new DOMException("denied", "SecurityError");
      },
    ],
    [
      "a storage whose writes throw",
      unusable({
        setItem: () => {
          throw new DOMException("full", "QuotaExceededError");
        },
      }),
    ],
  ])("falls back to memory with %s, and still works", (_name, getStorage) => {
    const repository = new SessionStorageBulkSelectionRepository("u7", getStorage);

    expect(repository.survivesReload).toBe(false);
    expect(repository.add("posts", [entry])).toEqual([entry]);
    expect(repository.read("posts")).toEqual([entry]);
  });

  it("is in memory for a tab where no user has been seen", () => {
    const repository = new SessionStorageBulkSelectionRepository(null);

    repository.add("posts", [entry]);

    expect(repository.survivesReload).toBe(false);
    expect(repository.read("posts")).toEqual([entry]);
    expect(sessionStorage.length).toBe(0);
  });

  it("refuses a write the browser rejects after the probe, leaves the stored list unchanged and stays persisted", () => {
    const repository = new SessionStorageBulkSelectionRepository("u7");
    repository.add("posts", [entry]);
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });

    expect(() => repository.add("posts", [{ id: "2", title: null }])).toThrow(
      SelectionWriteRefusedError
    );

    setItem.mockRestore();
    expect(repository.survivesReload).toBe(true);
    expect(repository.read("posts")).toEqual([entry]);
    expect(JSON.parse(sessionStorage.getItem(KEY) ?? "null")).toEqual([entry]);
  });
});
