import { existsSync } from "node:fs";

import { afterEach, describe, expect, it, vi } from "vitest";

import vercelConfig from "../../vercel.json";

const ROUTE_FILE = "src/app/(payload)/api/scheduled-publish/run/route.ts";

const { runScheduledPublish } = vi.hoisted(() => ({ runScheduledPublish: vi.fn() }));

vi.mock("@payload-config", () => ({ default: {} }));
vi.mock("@focus-reactive/payload-plugin-scheduling/next", () => ({
  runScheduledPublish,
  scheduledPublishRoute: () => async () => new Response(null, { status: 401 }),
}));

const call = async (method: "GET" | "POST") => {
  vi.resetModules();
  const route = await import("@/app/(payload)/api/scheduled-publish/run/route");
  return await route[method](new Request("http://localhost/api/scheduled-publish/run", { method }));
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("the scheduled publish run route", () => {
  it("lets the scheduler in without a secret on Vercel", async () => {
    vi.stubEnv("VERCEL_DEPLOYMENT_ID", "dpl_test");
    expect((await call("POST")).status).toBe(200);
    expect(runScheduledPublish).toHaveBeenCalledTimes(1);
    expect((await call("GET")).status).toBe(401);
    expect(runScheduledPublish).toHaveBeenCalledTimes(1);
  });

  it("is a private function on Vercel, which is why it needs no secret there", () => {
    expect(existsSync(ROUTE_FILE)).toBe(true);
    expect(vercelConfig.functions[ROUTE_FILE].experimentalTriggers).toEqual([
      { type: "schedule/v1beta" },
    ]);
    expect(vercelConfig.schedules["scheduled-publish"].function).toBe("api/scheduled-publish/run");
  });

  it("asks for the secret on any other host, also when it names itself production", async () => {
    vi.stubEnv("VERCEL_DEPLOYMENT_ID", "");
    vi.stubEnv("VERCEL_ENV", "production");
    expect((await call("POST")).status).toBe(401);
    expect((await call("GET")).status).toBe(401);
    expect(runScheduledPublish).not.toHaveBeenCalled();
  });
});
