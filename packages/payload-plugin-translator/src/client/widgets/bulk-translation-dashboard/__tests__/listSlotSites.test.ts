import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

const resolve = createRequire(import.meta.url).resolve;
const packageRoot = (entry: string): string => entry.slice(0, entry.indexOf(`${sep}dist${sep}`));
const UI = packageRoot(resolve("@payloadcms/ui"));
const NEXT = packageRoot(resolve("@payloadcms/next/views"));

const jsIn = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return jsIn(full);
    return entry.name.endsWith(".js") ? [full] : [];
  });

const read = (root: string, path: string) => readFileSync(join(root, path), "utf-8");
const filesMatching = (root: string, dir: string, pattern: RegExp) =>
  jsIn(join(root, dir))
    .filter((file) => pattern.test(readFileSync(file, "utf-8")))
    .map((file) => relative(root, file).split(sep).join("/"))
    .sort();

describe("where Payload 3.90 renders the slot the bulk widget sits in, and how its list reads", () => {
  it("renders the beforeListTable slot only in the list view's table, from slots built for the list", () => {
    expect(filesMatching(UI, "dist/views", /\bBeforeListTable\b/u)).toEqual([
      "dist/views/List/index.js",
    ]);
    expect(filesMatching(NEXT, "dist/views", /\bBeforeListTable\b/u)).toEqual([
      "dist/views/List/renderListViewSlots.js",
    ]);
  });

  it("builds a list view in exactly three places: the list, the trash and the relationship drawer", () => {
    expect(filesMatching(NEXT, "dist", /await renderListView\(/u)).toEqual([
      "dist/views/CollectionTrash/index.js",
      "dist/views/List/handleServerFunction.js",
      "dist/views/List/index.js",
    ]);
  });

  it("has no live call that renders the slot in the folder views", () => {
    const liveCalls = jsIn(join(NEXT, "dist"))
      .flatMap((file) => readFileSync(file, "utf-8").split("\n"))
      .filter((line) => /renderFolderViewSlots\(/u.test(line))
      .filter((line) => !/^\s*\/\//u.test(line) && !/^\s*export\s/u.test(line));

    expect(liveCalls).toEqual([]);
  });

  it("reads the list's documents as drafts, in the asked locale only, through the host's base filter", () => {
    const list = read(NEXT, "dist/views/List/index.js");

    expect(list).toMatch(/draft: true,\s*fallbackLocale: false/u);
    expect(list).toMatch(
      /\(collectionConfig\.admin\?\.baseFilter \?\? collectionConfig\.admin\?\.baseListFilter\)\?\.\(\{\s*limit: query\.limit,\s*page: query\.page,\s*req,\s*sort: query\.sort\s*\}\)/u
    );
    expect(list).toMatch(/mergeListSearchAndWhere\(/u);
    expect(list).toMatch(/overrideAccess: false/u);
  });
});
