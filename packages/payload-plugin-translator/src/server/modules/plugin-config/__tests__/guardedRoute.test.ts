import { describe, expect, it, vi } from "vitest";
import type { Endpoint } from "payload";

import { APIError } from "payload";

import type { TranslationModule } from "../TranslationModule.interface.js";
import type { ModuleRoute } from "../ModuleRoute.types.js";

import { boot, find, requestBy } from "./bootWith.js";

const ana = requestBy({ id: "ana", collection: "users", role: "admin" });
const ed = requestBy({ id: "ed", collection: "users", role: "staff" });

const adminsOnly = ({ req }: { req: { user?: { role?: string } } }) => req.user?.role === "admin";

async function exportRoute(
  handler: ModuleRoute["handler"],
  gate: unknown = adminsOnly
): Promise<Endpoint> {
  const audit: TranslationModule = {
    name: "audit",
    rights: { exportAudit: gate as never },
    setup: (ctx) =>
      ctx.addRoute({
        method: "get",
        path: "/export",
        right: { module: "audit", right: "exportAudit" },
        handler,
      }),
  };
  return find(await boot({ modules: [audit] }), "get", "/translator/audit/export")!;
}

describe("a route added through addRoute", () => {
  it("answers 401 without a user, before the right is asked", async () => {
    const gate = vi.fn().mockReturnValue(true);
    const endpoint = await exportRoute(async () => Response.json({}), gate);

    const response = await endpoint.handler(requestBy(null));

    expect(response.status).toBe(401);
    expect(gate).not.toHaveBeenCalled();
  });

  it("answers 403 to staff and 200 to an admin", async () => {
    const handler = vi.fn(async () => Response.json({ ok: true }));
    const endpoint = await exportRoute(handler);

    expect((await endpoint.handler(ed)).status).toBe(403);
    expect(handler).not.toHaveBeenCalled();
    expect((await endpoint.handler(ana)).status).toBe(200);
  });

  it("answers 403 when the gate throws", async () => {
    const endpoint = await exportRoute(
      async () => Response.json({}),
      () => {
        throw new Error("boom");
      }
    );

    expect((await endpoint.handler(ana)).status).toBe(403);
  });

  it("lets an APIError keep its status", async () => {
    const endpoint = await exportRoute(async () => {
      throw new APIError("no such audit", 404);
    });

    expect((await endpoint.handler(ana)).status).toBe(404);
  });

  it("sanitises any other throw into a 500", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const endpoint = await exportRoute(async () => {
      throw new Error("secret-key-123 leaked");
    });

    const response = await endpoint.handler(ana);

    expect(response.status).toBe(500);
    expect(JSON.stringify(await response.json())).not.toContain("secret-key-123");
    vi.unstubAllEnvs();
  });

  it("answers 500 when the handler returns no Response", async () => {
    const endpoint = await exportRoute((async () => undefined) as never);

    expect((await endpoint.handler(ana)).status).toBe(500);
  });

  it("lets a navigation signal thrown by the gate reach the framework", async () => {
    const navigating = Object.assign(new Error("NEXT_REDIRECT"), {
      digest: "NEXT_REDIRECT;push;/login;307;",
    });
    const endpoint = await exportRoute(
      async () => Response.json({}),
      () => {
        throw navigating;
      }
    );

    await expect(endpoint.handler(ana)).rejects.toBe(navigating);
  });
});
