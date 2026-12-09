import { describe, expect, it } from "vitest";

import { modulePathPrefix } from "../modulePathPrefix.js";
import type { TranslationModule } from "../TranslationModule.interface.js";

import { boot, endpointsOf, everyoneInDocuments } from "./bootWith.js";
import { routesOverlap } from "../routeOverlap.js";
import { documentTranslation, fieldTranslation } from "../../../../composition/modules/index.js";

const audit: TranslationModule = {
  name: "audit",
  rights: { read: () => true },
  setup: (ctx) =>
    ctx.addRoute({
      method: "get",
      path: "/export",
      right: { module: "audit", right: "read" },
      handler: async () => Response.json({}),
    }),
};
const terms: TranslationModule = {
  name: "terms",
  rights: { read: () => true },
  setup: (ctx) => {
    for (const method of ["get", "post"] as const) {
      ctx.addRoute({
        method,
        path: "/:term",
        right: { module: "terms", right: "read" },
        handler: async () => Response.json({}),
      });
    }
  },
};

describe("where a module's routes are served", () => {
  it("is /{name} for a hand-written module and nothing for a built-in", () => {
    expect(modulePathPrefix("audit", false)).toBe("/audit");
    expect(modulePathPrefix("translator:document-translation", true)).toBe("");
  });

  it.each(["/translator", "/i18n", ""])(
    "starts every path with %s plus the module's prefix",
    async (basePath) => {
      const config = await boot({
        basePath,
        provenance: true,
        modules: [
          documentTranslation({ access: everyoneInDocuments }),
          fieldTranslation(),
          audit,
          terms,
        ],
      });
      const paths = endpointsOf(config).map((endpoint) => `${endpoint.method} ${endpoint.path}`);

      expect(paths).toContain(`get ${basePath}/audit/export`);
      expect(paths).toContain(`get ${basePath}/terms/:term`);
      expect(paths).toContain(`post ${basePath}/terms/:term`);
      expect(paths).toContain(`post ${basePath}/enqueue`);
      expect(paths.every((path) => path.split(" ")[1]!.startsWith(`${basePath}/`))).toBe(true);
    }
  );

  it("leaves no pair overlapping", async () => {
    const endpoints = endpointsOf(
      await boot({
        provenance: true,
        modules: [
          documentTranslation({ access: everyoneInDocuments }),
          fieldTranslation(),
          audit,
          terms,
        ],
      })
    );

    const clashes = endpoints.flatMap((a, index) =>
      endpoints.slice(index + 1).filter((b) => routesOverlap(a, b))
    );

    expect(clashes).toEqual([]);
  });
});
