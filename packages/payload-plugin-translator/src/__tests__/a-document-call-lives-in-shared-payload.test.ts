import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { describe, expect, it } from "vitest";

/**
 * A host document's read or write call depends on its kind, so every such call lives in
 * `server/shared/payload/`: one written beside a handler would serve collections only, silently.
 */
const SRC = dirname(dirname(fileURLToPath(import.meta.url)));
const SHARED_PAYLOAD = join("server", "shared", "payload") + sep;
const FEATURES = join("server", "features") + sep;

const GLOBAL_CALLS = ["findGlobal", "updateGlobal", "findGlobalVersions"];
const COLLECTION_CALLS = ["findByID", "update", "findVersions"];

type Sources = ReadonlyArray<{ file: string; text: string }>;

const methodsCalledIn = (text: string): string[] => {
  const found: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      found.push(node.expression.name.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(ts.createSourceFile("scan.ts", text, ts.ScriptTarget.Latest, true));
  return found;
};

const callsOutside = (
  sources: Sources,
  zone: { allowedIn: string } | { onlyIn: string },
  names: readonly string[]
) =>
  sources
    .filter(({ file }) =>
      "allowedIn" in zone ? !file.startsWith(zone.allowedIn) : file.startsWith(zone.onlyIn)
    )
    .filter(({ text }) => methodsCalledIn(text).some((name) => names.includes(name)))
    .map(({ file }) => file);

const shipped = (): Sources =>
  readdirSync(SRC, { recursive: true, encoding: "utf-8" })
    .filter(
      (file) =>
        file.endsWith(".ts") &&
        !file.split(sep).includes("__tests__") &&
        !file.startsWith(`client${sep}`)
    )
    .map((file) => ({ file, text: readFileSync(join(SRC, file), "utf-8") }));

describe("a global's Local API calls are named only under server/shared/payload", () => {
  const fixture: Sources = [
    { file: join("server", "features", "x", "handler.ts"), text: "await payload.findGlobal({});" },
    { file: join("server", "shared", "payload", "ok.ts"), text: "await payload.findGlobal({});" },
  ];

  it("reports a call outside the folder, and not one inside it", () => {
    expect(callsOutside(fixture, { allowedIn: SHARED_PAYLOAD }, GLOBAL_CALLS)).toStrictEqual([
      join("server", "features", "x", "handler.ts"),
    ]);
  });

  it("holds over the shipped source", () => {
    expect(callsOutside(shipped(), { allowedIn: SHARED_PAYLOAD }, GLOBAL_CALLS)).toStrictEqual([]);
  });
});

describe("no feature reads or writes a host document with a collection call", () => {
  const fixture: Sources = [
    { file: join("server", "features", "x", "handler.ts"), text: "await req.payload.update({});" },
    { file: join("server", "features", "y", "handler.ts"), text: "await findByID({});" },
  ];

  it("reports a method call under features, and not a bare function of the same name", () => {
    expect(callsOutside(fixture, { onlyIn: FEATURES }, COLLECTION_CALLS)).toStrictEqual([
      join("server", "features", "x", "handler.ts"),
    ]);
  });

  it("holds over the shipped source", () => {
    expect(callsOutside(shipped(), { onlyIn: FEATURES }, COLLECTION_CALLS)).toStrictEqual([]);
  });
});
