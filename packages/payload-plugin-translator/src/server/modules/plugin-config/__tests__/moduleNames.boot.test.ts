import { describe, expect, it } from "vitest";

import { TranslatorConfigError } from "../../../../core/errors/index.js";
import type { TranslationModule } from "../TranslationModule.interface.js";

import type { ModuleContext } from "../types.js";
import { boot, endpointsOf, find, requestBy } from "./bootWith.js";
import { component } from "./componentFixtures.js";

const named = (name: string): TranslationModule => ({ name, setup: () => undefined });

describe("a hand-written module's name", () => {
  it.each([
    ["Audit", /one lowercase path segment/u],
    ["@acme/audit", /one lowercase path segment/u],
    ["a/b", /one lowercase path segment/u],
    ["translator", /belong to the plugin/u],
    ["translator:audit", /belong to the plugin/u],
    ["run", /first segment of a built-in route/u],
    ["jobs", /first segment of a built-in route/u],
    ["glossary", /first segment of a built-in route/u],
  ])("refuses %s", async (name, rule) => {
    const error = await boot({ modules: [named(name)] }).catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(TranslatorConfigError);
    expect((error as Error).message).toMatch(rule);
  });

  it.each(["audit", "terms", "acme-audit", "a1_b"])("accepts %s", async (name) => {
    await expect(boot({ modules: [named(name)] })).resolves.toBeDefined();
  });

  it("refuses a setup that returns a promise", async () => {
    const asynchronous: TranslationModule = {
      name: "audit",
      setup: (async () => undefined) as never,
    };

    await expect(boot({ modules: [asynchronous] })).rejects.toThrow(/promise/u);
  });
});

const alternating = (): TranslationModule => {
  let reads = 0;
  return {
    get name() {
      reads += 1;
      return reads % 2 === 1 ? "audit" : "other";
    },
    rights: { read: () => true },
    setup: (ctx) =>
      ctx.addRoute({
        method: "get",
        path: "/export",
        right: { module: "audit", right: "read" },
        handler: async () => Response.json({}),
      }),
    beforeTranslation: async () => ({ moduleState: { seen: true } }),
  };
};

describe("a module's name is read once as far as the result goes", () => {
  it("boots with the route prefix, the right and the component's need all under the first name", async () => {
    const config = await boot({
      modules: [alternating()],
      components: [component(() => undefined, ["audit"])],
    });

    const response = await find(config, "get", "/translator/audit/export")!.handler(
      requestBy({ id: "ed", collection: "users" })
    );

    expect(response.status).toBe(200);
    expect(endpointsOf(config).filter((endpoint) => endpoint.path.includes("other"))).toEqual([]);
  });
});

describe("a hand-written module's methods keep the module as `this`", () => {
  class Audit {
    readonly name = "audit";
    #routes = 0;
    setup(ctx: ModuleContext): void {
      this.#routes += 1;
      ctx.addRoute({
        method: "get",
        path: "/export",
        right: { module: "translator", right: "translate" },
        handler: async () => Response.json({ routes: this.#routes }),
      });
    }
  }

  it("runs setup against the host's own instance", async () => {
    const config = await boot({ modules: [new Audit()] });

    const response = await find(config, "get", "/translator/audit/export")!.handler(
      requestBy({ id: "ed", collection: "users" })
    );

    expect(await response.json()).toEqual({ routes: 1 });
  });
});
