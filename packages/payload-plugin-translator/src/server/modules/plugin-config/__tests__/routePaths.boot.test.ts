import { describe, expect, it } from "vitest";

import { TranslatorConfigError } from "../../../../core/errors/index.js";
import type { ModuleRoute } from "../ModuleRoute.types.js";
import type { TranslationModule } from "../TranslationModule.interface.js";

import { boot } from "./bootWith.js";

const own = { module: "audit", right: "read" } as const;

const adding = (...routes: Array<Pick<ModuleRoute, "method" | "path">>): TranslationModule => ({
  name: "audit",
  rights: { read: () => true },
  setup: (ctx) => {
    for (const route of routes) {
      ctx.addRoute({ ...route, right: own, handler: async () => Response.json({}) });
    }
  },
});

describe("a route path outside the grammar", () => {
  it.each([
    "/export/",
    "/Export",
    "/export/:id*",
    "//export",
    "/../export",
    "/export?x=1",
    "/(.*)",
    "export",
  ])("refuses %s", async (path) => {
    const error = await boot({
      modules: [adding({ method: "get", path: path as `/${string}` })],
    }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(TranslatorConfigError);
  });

  it("accepts literal segments and parameters", async () => {
    await expect(
      boot({ modules: [adding({ method: "get", path: "/export/:id/rows_2" })] })
    ).resolves.toBeDefined();
  });
});

describe("two routes some URL reaches on both", () => {
  it("refuses the same route twice within one module", async () => {
    await expect(
      boot({
        modules: [adding({ method: "get", path: "/export" }, { method: "get", path: "/export" })],
      })
    ).rejects.toThrow(/overlaps/u);
  });

  it("refuses a parameter against a literal of the same shape", async () => {
    await expect(
      boot({
        modules: [adding({ method: "get", path: "/:x/:y" }, { method: "get", path: "/a/:y" })],
      })
    ).rejects.toThrow(/overlaps/u);
  });

  it("allows the same path under another method", async () => {
    await expect(
      boot({
        modules: [adding({ method: "get", path: "/export" }, { method: "post", path: "/export" })],
      })
    ).resolves.toBeDefined();
  });

  it("does not meet a built-in route, which a module's own name keeps apart", async () => {
    await expect(
      boot({ modules: [adding({ method: "get", path: "/:slug/:id" })] })
    ).resolves.toBeDefined();
  });
});
