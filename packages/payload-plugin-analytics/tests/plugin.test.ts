import { gate } from "@focus-reactive/payload-plugin-guard";
import type { Config } from "payload";
import { afterEach, describe, expect, it, vi } from "vitest";
import { analyticsPlugin } from "../src/plugin";
import type { AnalyticsOptions } from "../src/types/config";

const nobody = gate(() => false);
const access = { viewAnalytics: nobody, viewSessions: nobody, viewAbResults: nobody };

const validConfig: AnalyticsOptions = {
  access,
  ga4: {
    measurementId: "G-ABC123",
    propertyId: "12345",
    serviceAccount: { clientEmail: "x@x.iam.gserviceaccount.com", privateKey: "pk" },
  },
};

const CAPABILITIES_PATH = "/analytics/capabilities";
const queryEndpoints = (out: Config) =>
  (out.endpoints ?? []).filter((endpoint) => endpoint.path !== CAPABILITIES_PATH);

const incoming = {} as Config;

afterEach(() => {
  vi.restoreAllMocks();
});

// Without usable GA4 credentials the plugin adds no endpoints, but keeps its admin components
// registered so the generated import map does not depend on env vars.
const expectAdminComponentsOnly = (out: Config) => {
  expect(queryEndpoints(out)).toHaveLength(0);
  expect((out.admin?.components?.views as Record<string, { path?: string }>)?.analytics?.path).toBe(
    "/analytics"
  );
  expect(out.admin?.components?.actions).toEqual([
    "@focus-reactive/payload-plugin-analytics/components/AnalyticsView/AnalyticsHeaderAction#default",
  ]);
};

describe("analyticsPlugin", () => {
  it("happy path — adds 10 endpoints to incoming config", async () => {
    const out = await analyticsPlugin(validConfig)(incoming);
    expect(queryEndpoints(out)).toHaveLength(10);
  });

  it("refuses to start without an access option", async () => {
    await expect(
      analyticsPlugin({ ...validConfig, access: undefined } as never)(incoming)
    ).rejects.toThrow(/"access" option is required/u);
  });

  it("disabled — short-circuits with no validation", async () => {
    const out = await analyticsPlugin({ disabled: true, access } as AnalyticsOptions)(incoming);
    expect(queryEndpoints(out)).toHaveLength(0);
    expect(out.admin).toBeUndefined();
  });

  it("warns and disables on invalid measurementId regex", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const out = await analyticsPlugin({
      ...validConfig,
      ga4: { ...validConfig.ga4, measurementId: "invalid" },
    })(incoming);
    expectAdminComponentsOnly(out);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("not a valid GA4 ID"));
  });

  it("warns and disables on missing propertyId", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const out = await analyticsPlugin({
      ...validConfig,
      ga4: { ...validConfig.ga4, propertyId: "" },
    })(incoming);
    expectAdminComponentsOnly(out);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("propertyId is missing"));
  });

  it("warns on missing serviceAccount fields but does not throw", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const out = await analyticsPlugin({
      ...validConfig,
      ga4: { ...validConfig.ga4, serviceAccount: { clientEmail: "", privateKey: "" } },
    })(incoming);
    expectAdminComponentsOnly(out);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("serviceAccount"));
  });

  it("warns and disables when ga4 is missing entirely (and disabled is not set)", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const out = await analyticsPlugin({ access } as AnalyticsOptions)(incoming);
    expectAdminComponentsOnly(out);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("ga4 config is missing"));
  });
});

describe("analyticsPlugin import map stability", () => {
  it("registers the same admin components with and without GA4 credentials", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const withGa4 = await analyticsPlugin(validConfig)({} as Config);
    const withoutGa4 = await analyticsPlugin({ ...validConfig, ga4: undefined } as never)(
      {} as Config
    );
    expect(withoutGa4.admin?.components).toEqual(withGa4.admin?.components);
    expect(withoutGa4.admin?.dependencies).toEqual(withGa4.admin?.dependencies);
  });
});

describe("analyticsPlugin endpoint registration", () => {
  it("registers all 10 endpoints with correct paths and POST method", async () => {
    const out = await analyticsPlugin(validConfig)({
      admin: {},
      collections: [],
      endpoints: [],
    } as Config);
    expect(queryEndpoints(out)).toHaveLength(10);
    expect(
      queryEndpoints(out)
        .map((e) => e.path)
        .sort()
    ).toEqual([
      "/analytics/journeys",
      "/analytics/kpis",
      "/analytics/lead-actions",
      "/analytics/sessions",
      "/analytics/sessions/:id",
      "/analytics/top-countries",
      "/analytics/top-devices",
      "/analytics/top-events",
      "/analytics/top-pages",
      "/analytics/top-sources",
    ]);
    for (const e of queryEndpoints(out)) expect(e.method).toBe("post");
  });

  it("preserves existing endpoints in incomingConfig", async () => {
    const incomingWithEndpoint = {
      endpoints: [{ path: "/keep", method: "get", handler: async () => Response.json({}) }],
    } as unknown as Config;
    const out = await analyticsPlugin(validConfig)(incomingWithEndpoint);
    expect(out.endpoints?.[0]?.path).toBe("/keep");
    expect(queryEndpoints(out)).toHaveLength(11);
  });

  it("registers no query endpoints when disabled", async () => {
    const out = await analyticsPlugin({ ...validConfig, disabled: true })({
      endpoints: [],
    } as Config);
    expect(queryEndpoints(out)).toHaveLength(0);
  });

  it("registers /admin/analytics view", async () => {
    const result = await analyticsPlugin(validConfig)({} as Config);
    const views = result.admin?.components?.views as Record<string, { path?: string }> | undefined;
    expect(views?.analytics?.path).toBe("/analytics");
  });

  it("registers leadActions.adminRegistry into admin.components.providers", async () => {
    const result = await analyticsPlugin({
      ...validConfig,
      leadActions: { adminRegistry: "@/lead-actions-admin#default" },
    })({} as Config);
    expect(result.admin?.components?.providers).toContain("@/lead-actions-admin#default");
  });

  it("does not add a provider when leadActions.adminRegistry is unset", async () => {
    const result = await analyticsPlugin(validConfig)({} as Config);
    expect(result.admin?.components?.providers ?? []).not.toContain("@/lead-actions-admin#default");
  });
});
