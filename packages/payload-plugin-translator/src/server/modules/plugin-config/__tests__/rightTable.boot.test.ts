import { describe, expect, it, vi } from "vitest";

import { TranslatorConfigError } from "../../../../core/errors/index.js";
import type { TranslationModule } from "../TranslationModule.interface.js";
import type { ModuleContext } from "../types.js";

import { boot, find, requestBy } from "./bootWith.js";

const audit = (
  rights: Record<string, unknown>,
  setup: (ctx: ModuleContext) => void
): TranslationModule => ({ name: "audit", rights: rights as never, setup });

const ana = requestBy({ id: "ana", collection: "users", role: "admin" });
const ed = requestBy({ id: "ed", collection: "users", role: "staff" });
const route = (right: { module: string; right: string }) => (ctx: ModuleContext) =>
  ctx.addRoute({ method: "get", path: "/export", right, handler: async () => Response.json({}) });

describe("a right named by a module and a right name", () => {
  it("resolves a right called translate to the module's own gate, not the plugin's", async () => {
    const plugin = vi.fn().mockReturnValue(true);
    const own = vi.fn().mockReturnValue(false);
    const config = await boot({
      access: {
        translate: plugin,
        translateInBulk: () => true,
        publish: () => true,
        manageJobs: () => true,
      },
      modules: [audit({ translate: own }, route({ module: "audit", right: "translate" }))],
    });

    const response = await find(config, "get", "/translator/audit/export")!.handler(ed);

    expect(response.status).toBe(403);
    expect(own).toHaveBeenCalled();
    expect(plugin).not.toHaveBeenCalled();
  });

  it("still lets the plugin's own translate admit a staff user", async () => {
    const config = await boot({
      modules: [audit({}, route({ module: "translator", right: "translate" }))],
    });

    const response = await find(config, "get", "/translator/audit/export")!.handler(ed);

    expect(response.status).toBe(200);
  });

  it.each(["constructor", "__proto__", "toString"])(
    "finds nothing under the name %s",
    async (name) => {
      await expect(
        boot({ modules: [audit({}, route({ module: "audit", right: name }))] })
      ).rejects.toBeInstanceOf(TranslatorConfigError);
    }
  );

  it("ignores a rights object mutated after setup", async () => {
    const rights: Record<string, unknown> = { read: () => true };
    const config = await boot({
      modules: [audit(rights, route({ module: "audit", right: "read" }))],
    });
    rights.read = () => false;

    const response = await find(config, "get", "/translator/audit/export")!.handler(ana);

    expect(response.status).toBe(200);
  });

  it("refuses a gate that is not a function", async () => {
    await expect(
      boot({ modules: [audit({ read: "yes" }, () => undefined)] })
    ).rejects.toBeInstanceOf(TranslatorConfigError);
  });
});

describe("a reference the plugin cannot resolve", () => {
  it("refuses a foreign reference", async () => {
    const other: TranslationModule = {
      name: "terms",
      rights: { read: () => true },
      setup: () => undefined,
    };
    await expect(
      boot({ modules: [other, audit({}, route({ module: "terms", right: "read" }))] })
    ).rejects.toThrow(/own name or "translator"/);
  });

  it("refuses an unknown right", async () => {
    await expect(
      boot({
        modules: [
          audit({ exportAudit: () => true }, route({ module: "audit", right: "exportAudit2" })),
        ],
      })
    ).rejects.toThrow(/exportAudit2/);
  });

  it("refuses an unknown right asked through rightCheck", async () => {
    await expect(
      boot({
        modules: [
          audit({ exportAudit: () => true }, (ctx) => {
            ctx.rightCheck({ module: "audit", right: "exprtAudit" });
          }),
        ],
      })
    ).rejects.toThrow(/exprtAudit/);
  });

  it("refuses a rightCheck on another module's right", async () => {
    const other: TranslationModule = {
      name: "terms",
      rights: { read: () => true },
      setup: () => undefined,
    };
    await expect(
      boot({
        modules: [
          other,
          audit({}, (ctx) => {
            ctx.rightCheck({ module: "terms", right: "read" });
          }),
        ],
      })
    ).rejects.toBeInstanceOf(TranslatorConfigError);
  });

  it("answers a rightCheck with the gate's own answer", async () => {
    let check: ((req: unknown) => Promise<boolean>) | undefined;
    await boot({
      modules: [
        audit(
          {
            exportAudit: ({ req }: { req: { user?: { role?: string } } }) =>
              req.user?.role === "admin",
          },
          (ctx) => {
            check = ctx.rightCheck({ module: "audit", right: "exportAudit" }) as never;
          }
        ),
      ],
    });

    expect(await check!(ana)).toBe(true);
    expect(await check!(ed)).toBe(false);
  });
});
