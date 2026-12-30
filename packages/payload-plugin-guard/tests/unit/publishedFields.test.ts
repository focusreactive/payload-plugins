import type { PayloadRequest } from "payload";
import { describe, expect, it, vi } from "vitest";

import { updatePublishedWithoutDraft } from "../../src/publishedFields";

const text = (name: string) => ({ name, type: "text" });
const group = (name: string, flattenedFields: object[], extra = {}) => ({
  name,
  type: "group",
  flattenedFields,
  ...extra,
});

const setup = (statusOfLatest = "published") => {
  const stored = {
    id: 1,
    _status: "published",
    title: "T",
    meta: { key: "raw", deep: { a: "1" } },
  };
  const updateOne = vi.fn();
  const updateVersion = vi.fn();
  const latest = { id: 7, version: { ...stored, _status: statusOfLatest } };
  const flattenedFields = [
    text("title"),
    group("meta", [text("key"), text("path"), group("deep", [text("a"), text("b")])]),
    group("perLocale", [text("path")], { localized: true }),
    { name: "rows", type: "array", flattenedFields: [text("path")] },
    { name: "place", type: "point" },
  ];
  const req = {
    payload: {
      config: { localization: { localeCodes: ["en", "de"] } },
      collections: { pages: { config: { versions: { drafts: true }, flattenedFields } } },
      db: {
        findOne: async () => stored,
        findVersions: async () => ({ docs: [latest] }),
        updateOne,
        updateVersion,
      },
    },
  } as unknown as PayloadRequest;
  const write = (data: Record<string, string>) =>
    updatePublishedWithoutDraft(req, { collection: "pages", id: 1, data });
  return { stored, updateOne, updateVersion, write };
};

describe("updatePublishedWithoutDraft", () => {
  it("sets a field of a group and keeps the rest of the group as it is stored", async () => {
    const { stored, updateOne, write } = setup();
    await write({ "meta.path": "/new", "meta.deep.b": "2" });
    expect(updateOne.mock.calls[0]?.[0].data).toEqual({
      ...stored,
      meta: { key: "raw", path: "/new", deep: { a: "1", b: "2" } },
    });
  });

  it("gives the latest version the same values unless it is a draft", async () => {
    const live = setup();
    await live.write({ title: "New" });
    expect(live.updateVersion.mock.calls[0]?.[0]).toMatchObject({
      id: 7,
      versionData: { version: { title: "New", meta: live.stored.meta } },
    });
    const edited = setup("draft");
    await edited.write({ title: "New" });
    expect(edited.updateOne).toHaveBeenCalled();
    expect(edited.updateVersion).not.toHaveBeenCalled();
  });

  it.each(["meta.missing", "perLocale.path", "rows.path", "title.path", "place", "__proto__.path"])(
    "refuses %s",
    async (path) => {
      const { updateOne, write } = setup();
      await expect(write({ [path]: "x" })).rejects.toThrow(/takes only stored fields/u);
      expect(updateOne).not.toHaveBeenCalled();
    }
  );
});
