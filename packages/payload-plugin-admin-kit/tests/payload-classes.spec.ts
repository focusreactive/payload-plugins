import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const SRC = fileURLToPath(new URL("../src", import.meta.url));
const PAYLOAD = ["@payloadcms/ui", "@payloadcms/next"].map((name) => {
  const roots = createRequire(import.meta.url).resolve.paths(name) ?? [];
  const found = roots.map((root) => join(root, name, "dist")).find((dir) => existsSync(dir));
  if (!found) {
    throw new Error(`${name} is not installed`);
  }
  return found;
});

const filesIn = (dir: string, ending: string) =>
  readdirSync(dir, { recursive: true, encoding: "utf-8" })
    .filter((file) => file.endsWith(ending))
    .map((file) => ({ file, text: readFileSync(join(dir, file), "utf-8") }));

const classesIn = (css: string) =>
  [...css.replaceAll(/\/\*[\s\S]*?\*\/|url\([^)]*\)/gu, "").matchAll(/\.([a-z][\w-]*)/giu)].map(
    ([, name = ""]) => name
  );

// Some classes have no style of their own; Payload's components build those from a baseClass.
const classesBuiltIn = (js: string) =>
  [...js.matchAll(/baseClass = ['"]([\w-]+)['"]/gu)].flatMap(([, base = ""]) => [
    base,
    ...[...js.matchAll(/\$\{baseClass\}([\w-]+)/gu)].map(([, suffix = ""]) => base + suffix),
  ]);

const isBorrowed = (name: string) => !name.startsWith("admin-kit");

const targeted = () => {
  const styled = filesIn(SRC, ".css").flatMap(({ file, text }) =>
    classesIn(text).map((name) => ({ file, name }))
  );
  const worn = filesIn(SRC, ".tsx").flatMap(({ file, text }) =>
    [...text.matchAll(/className="([^"]+)"/gu)].flatMap(([, names = ""]) =>
      names.split(" ").map((name) => ({ file, name }))
    )
  );
  return [...styled, ...worn].filter(({ name }) => isBorrowed(name));
};

describe("the Payload classes the kit styles or wears", () => {
  it("exist in the installed Payload packages", () => {
    const known = new Set(
      PAYLOAD.flatMap((dir) => [
        ...filesIn(dir, ".css").flatMap(({ text }) => classesIn(text)),
        ...filesIn(dir, ".js").flatMap(({ text }) => classesBuiltIn(text)),
      ])
    );

    const classes = targeted();
    expect(classes.length).toBeGreaterThan(20);
    expect(classes.filter(({ name }) => !known.has(name))).toEqual([]);
  });
});
