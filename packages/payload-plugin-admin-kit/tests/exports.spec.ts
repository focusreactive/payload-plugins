import { readdirSync, readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import * as icons from "../src/icons";
import * as kit from "../src/index";

const SRC = new URL("../src/", import.meta.url);

const namesIn = (file: string, pattern: RegExp) =>
  [...readFileSync(new URL(file, SRC), "utf-8").matchAll(pattern)].map(([, name]) => name);

describe("package root", () => {
  it("exports the viewer list, and no longer countAsViewer", () => {
    expect(kit.viewerList).toBeTypeOf("function");
    expect(kit.findAsViewer).toBeTypeOf("function");
    expect(kit).not.toHaveProperty("countAsViewer");
  });
});

describe("kitIcon", () => {
  it("names an icon the icons entry exports", () => {
    expect(kit.kitIcon("Folder")).toBe("@focus-reactive/payload-plugin-admin-kit/icons#Folder");
    for (const [name, icon] of Object.entries(icons)) {
      expect(icon, name).toBeDefined();
    }
  });
});

describe("the rsc entry", () => {
  it("exports every component the plugin registers", () => {
    const registered = readdirSync(SRC, { recursive: true, encoding: "utf-8" })
      .filter((file) => file.endsWith(".ts"))
      .flatMap((file) => namesIn(file, /\$\{RSC\}#(\w+)/gu));

    expect(registered).toContain("KitWidget");
    expect(namesIn("rsc.ts", /export \{ (\w+) \}/gu)).toEqual(expect.arrayContaining(registered));
  });
});
