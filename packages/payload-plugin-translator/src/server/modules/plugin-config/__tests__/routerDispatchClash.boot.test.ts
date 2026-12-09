import { describe, expect, it } from "vitest";
import type { CollectionConfig } from "payload";

import { TranslatorConfigError } from "../../../../core/errors/index.js";
import type { TranslationModule } from "../TranslationModule.interface.js";

import { boot, endpointsOf, posts } from "./bootWith.js";

const collection = (slug: string): CollectionConfig => ({ slug, fields: [] });

const moduleNamed = (name: string, ...paths: `/${string}`[]): TranslationModule => ({
  name,
  rights: { read: () => true },
  setup: (ctx) => {
    for (const path of paths) {
      ctx.addRoute({
        method: "get",
        path,
        right: { module: name, right: "read" },
        handler: async () => Response.json({}),
      });
    }
  },
});

const refusal = async (options: Parameters<typeof boot>[0]): Promise<string> => {
  const error = await boot(options).catch((caught: unknown) => caught);
  expect(error).toBeInstanceOf(TranslatorConfigError);
  return (error as Error).message;
};

describe("a basePath whose first segment Payload's router reads elsewhere", () => {
  it.each([
    ["/translator", "translator"],
    ["/ext/translator", "ext"],
    ["/globalsearch", "globalsearch"],
    ["/constructor", "constructor"],
  ])("refuses %s, naming basePath", async (basePath, slug) => {
    const message = await refusal({
      basePath,
      host: { collections: [posts, collection(slug)] },
    });

    expect(message).toContain("basePath");
    expect(message).toContain(basePath);
  });

  it("refuses an empty basePath beside a collection named like a built-in first segment", async () => {
    const message = await refusal({
      basePath: "",
      host: { collections: [posts, collection("document")] },
    });

    expect(message).toContain("basePath");
  });
});

describe("a module whose name Payload's router reads elsewhere", () => {
  it.each([
    ["terms", [collection("terms")]],
    ["globalsearch", []],
    ["globals", []],
    ["constructor", []],
  ])("refuses the module %s under an empty basePath, naming the module", async (name, extra) => {
    const message = await refusal({
      basePath: "",
      modules: [moduleNamed(name, "/export")],
      host: { collections: [posts, ...extra] },
    });

    expect(message).toContain(`"${name}"`);
    expect(message).toContain("module");
  });
});

describe("what boots", () => {
  it("accepts a collection named jobs when no registered route starts with jobs", async () => {
    const config = await boot({ basePath: "", host: { collections: [posts, collection("jobs")] } });

    expect(endpointsOf(config).length).toBeGreaterThan(0);
  });

  it("accepts a module called access with GET /check", async () => {
    await expect(boot({ modules: [moduleNamed("access", "/check")] })).resolves.toBeDefined();
  });

  it("accepts a module terms with GET /:term beside the built-ins", async () => {
    await expect(
      boot({ basePath: "", modules: [moduleNamed("terms", "/:term")] })
    ).resolves.toBeDefined();
  });
});
