// @vitest-environment node
import { createLocalReq } from "payload";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { AnalyticsCapability } from "../../src/types/config";
import { __setGa4ClientForTests } from "../../src/services/ga4DataClient";
import { canViewAnalytics } from "../../src/utils/access/canViewAnalytics";
import { THROTTLE_MAX_REQUESTS } from "../../src/services/throttle";
import {
  boot,
  type Booted,
  createUser,
  CUSTOM_BLOCK,
  json,
  login,
  type Role,
} from "./support/fixture";
import { fakeGa4, row } from "./support/ga4";

const ga4 = fakeGa4();
let booted: Booted;
let headers: Record<Role | "customer" | "busy", Record<string, string>>;
let ids: { admin: number | string; analyst: number | string; ownPage: string; otherPage: string };

type Who = keyof typeof headers;

const QUERY = { dateRange: { preset: "last-7d" } };
const EXPERIMENT = { ...QUERY, manifestKey: "/en/pricing" };

const ENDPOINTS: Array<[path: string, capability: AnalyticsCapability, body: object]> = [
  ["/analytics/kpis", "viewAnalytics", QUERY],
  ["/analytics/top-pages", "viewAnalytics", QUERY],
  ["/analytics/top-events", "viewAnalytics", QUERY],
  ["/analytics/top-sources", "viewAnalytics", QUERY],
  ["/analytics/top-devices", "viewAnalytics", QUERY],
  ["/analytics/top-countries", "viewAnalytics", QUERY],
  ["/analytics/lead-actions", "viewAnalytics", QUERY],
  ["/analytics/journeys", "viewAnalytics", QUERY],
  [`/analytics/custom/${CUSTOM_BLOCK}`, "viewAnalytics", QUERY],
  ["/analytics/sessions", "viewSessions", QUERY],
  ["/analytics/sessions/s-1", "viewSessions", QUERY],
  ["/analytics/ab/kpis", "viewAbResults", QUERY],
  ["/analytics/ab/experiments", "viewAbResults", QUERY],
  ["/analytics/ab/experiment/header", "viewAbResults", EXPERIMENT],
  ["/analytics/ab/experiment/exposure", "viewAbResults", EXPERIMENT],
  ["/analytics/ab/experiment/outcome", "viewAbResults", EXPERIMENT],
  ["/analytics/ab/experiment/timeseries", "viewAbResults", EXPERIMENT],
  ["/analytics/ab/experiment/lead-breakdown", "viewAbResults", EXPERIMENT],
];

const post = (path: string, body: unknown, who?: Who) =>
  booted.request(path, json(body, who ? headers[who] : {}));

const page = (data: Record<string, unknown>) =>
  booted.payload.create({
    collection: "pages",
    data: { _status: "published", ...data } as never,
    overrideAccess: true,
  });

beforeAll(async () => {
  booted = await boot();
  const { payload } = booted;
  const admin = await createUser(payload, "users", "admin@test.local", ["admin"]);
  const analyst = await createUser(payload, "users", "analyst@test.local", ["analyst"]);
  await createUser(payload, "users", "busy@test.local", ["analyst"]);
  await createUser(payload, "users", "viewer@test.local", ["viewer"]);
  await createUser(payload, "users", "guest@test.local", ["guest"]);
  await createUser(payload, "customers", "customer@test.local");

  const own = await page({ title: "About us", slug: "about", owner: analyst.id });
  const other = await page({ title: "Secret pricing plan", slug: "pricing", owner: 999 });
  await page({
    title: "Annual",
    slug: "pricing--b",
    owner: 999,
    _abVariantOf: other.id,
    _abPassPercentage: 50,
  });
  ids = {
    admin: admin.id,
    analyst: analyst.id,
    ownPage: String(own.id),
    otherPage: String(other.id),
  };

  headers = {
    admin: await login(booted, "users", "admin@test.local"),
    analyst: await login(booted, "users", "analyst@test.local"),
    busy: await login(booted, "users", "busy@test.local"),
    viewer: await login(booted, "users", "viewer@test.local"),
    guest: await login(booted, "users", "guest@test.local"),
    customer: await login(booted, "customers", "customer@test.local"),
  };
});

beforeEach(() => {
  ga4.reset();
  __setGa4ClientForTests(ga4.client as never);
});

afterAll(async () => {
  await booted?.cleanup();
});

describe("who may call the analytics endpoints", () => {
  it.each(ENDPOINTS)("%s refuses callers without %s", async (path, capability, body) => {
    expect((await post(path, body)).status).toBe(401);
    expect((await post(path, body, "customer")).status).toBe(403);
    expect((await post(path, body, "guest")).status).toBe(403);
    if (capability !== "viewAnalytics") {
      expect((await post(path, body, "viewer")).status).toBe(403);
    }
    expect(ga4.requests).toHaveLength(0);
  });

  it.each(ENDPOINTS)("%s answers a user who holds %s", async (path, _capability, body) => {
    const response = await post(path, body, "admin");
    expect(response.status).toBe(200);
  });

  it("tells each user which capabilities they hold", async () => {
    const held = async (who: Who) =>
      (await booted.request("/analytics/capabilities", { headers: headers[who] })).json();
    expect(await held("analyst")).toEqual({
      viewAnalytics: true,
      viewSessions: true,
      viewAbResults: true,
    });
    expect(await held("viewer")).toEqual({
      viewAnalytics: true,
      viewSessions: false,
      viewAbResults: false,
    });
    expect(await held("guest")).toEqual({
      viewAnalytics: false,
      viewSessions: false,
      viewAbResults: false,
    });
  });

  it("shows the admin view and header link only with the capability", async () => {
    const { payload } = booted;
    const user = async (collection: "users" | "customers", email: string) => {
      const { docs } = await payload.find({ collection, where: { email: { equals: email } } });
      return { ...docs[0], collection } as never;
    };
    const can = async (
      collection: "users" | "customers",
      email: string,
      capability?: AnalyticsCapability
    ) =>
      canViewAnalytics(
        await createLocalReq({ user: await user(collection, email) }, payload),
        capability
      );

    expect(await canViewAnalytics(await createLocalReq({}, payload))).toBe(false);
    expect(await can("customers", "customer@test.local")).toBe(false);
    expect(await can("users", "guest@test.local")).toBe(false);
    expect(await can("users", "viewer@test.local")).toBe(true);
    expect(await can("users", "viewer@test.local", "viewSessions")).toBe(false);
    expect(await can("users", "analyst@test.local", "viewAbResults")).toBe(true);
  });
});

describe("requests", () => {
  it("refuses a body that is not JSON", async () => {
    const response = await booted.request("/analytics/kpis", {
      method: "POST",
      headers: { ...headers.admin, "content-type": "text/plain" },
      body: JSON.stringify(QUERY),
    });
    expect(response.status).toBe(415);
  });

  it("refuses a body that fails validation, and query sizes past the caps", async () => {
    expect((await post("/analytics/kpis", {}, "admin")).status).toBe(400);
    expect((await post("/analytics/top-pages", { ...QUERY, limit: 1000 }, "admin")).status).toBe(
      400
    );
    expect(
      (await post("/analytics/journeys", { ...QUERY, sampleLimit: 1_000_000 }, "admin")).status
    ).toBe(400);
    expect((await post("/analytics/sessions/bad%20id", QUERY, "admin")).status).toBe(400);
    expect(ga4.requests).toHaveLength(0);
  });

  it("answers a GA4 failure with a generic message, never the upstream text", async () => {
    ga4.failWith("3 INVALID_ARGUMENT: detail about properties/123456 and the key");
    const response = await post("/analytics/top-events", QUERY, "admin");
    expect(response.status).toBe(400);
    const text = await response.text();
    expect(JSON.parse(text)).toEqual({ error: "GA4 rejected the analytics query" });
    expect(text).not.toContain("properties/123456");

    ga4.failWith("8 RESOURCE_EXHAUSTED: quota of project 42");
    const exhausted = await post("/analytics/top-events", QUERY, "admin");
    expect(exhausted.status).toBe(429);
    expect(await exhausted.text()).not.toContain("project 42");
  });

  it("passes the date range and the caller to a custom block", async () => {
    const response = await post(`/analytics/custom/${CUSTOM_BLOCK}`, QUERY, "admin");
    expect(await response.json()).toEqual({ dateRange: QUERY.dateRange, user: ids.admin });
  });

  it("refuses a user past the request limit", async () => {
    for (let i = 0; i < THROTTLE_MAX_REQUESTS; i += 1) {
      expect((await post("/analytics/top-devices", QUERY, "busy")).status).toBe(200);
    }
    const refused = await post("/analytics/top-devices", QUERY, "busy");
    expect(refused.status).toBe(429);
    expect((await post("/analytics/top-devices", QUERY, "analyst")).status).toBe(200);
  });
});

describe("page analytics follow what the user may read", () => {
  const pageRows = () => {
    ga4.respondWith(() => ({
      rows: [
        row([`pages:${ids.ownPage}`], ["10", "5", "50"]),
        row([`pages:${ids.otherPage}`], ["20", "8", "80"]),
      ],
    }));
  };
  const askedRefs = () =>
    (
      ga4.requests.at(-1) as {
        dimensionFilter?: { filter?: { inListFilter?: { values?: string[] } } };
      }
    ).dimensionFilter?.filter?.inListFilter?.values;

  it("filters and labels pages by the caller's read access, also after another user filled the caches", async () => {
    pageRows();
    const forAdmin = await (await post("/analytics/top-pages", QUERY, "admin")).text();
    expect(forAdmin).toContain("Secret pricing plan");
    expect(askedRefs()).toEqual(
      expect.arrayContaining([`pages:${ids.ownPage}`, `pages:${ids.otherPage}`])
    );

    const response = await post("/analytics/top-pages", QUERY, "analyst");
    expect(askedRefs()).toEqual([`pages:${ids.ownPage}`]);
    const text = await response.text();
    expect(text).toContain("About us");
    expect(text).toContain(`/path-of/pages:${ids.ownPage}`);
    expect(text).not.toContain("Secret pricing plan");
    expect(text).not.toContain(`/path-of/pages:${ids.otherPage}`);
  });

  it("shows no page of the property to a user who may read none", async () => {
    pageRows();
    await post("/analytics/top-pages", QUERY, "viewer");
    const refs = askedRefs();
    expect(refs).toHaveLength(1);
    expect(refs?.[0]).not.toMatch(/^pages:/u);
  });
});

describe("A/B results follow the experiments the user may read", () => {
  const keys = async (who: Who) =>
    (
      (await (await post("/analytics/ab/experiments", QUERY, who)).json()) as {
        rows: Array<{ manifestKey: string }>;
      }
    ).rows
      .map((r) => r.manifestKey)
      .sort();

  it("lists only readable experiments", async () => {
    expect(await keys("admin")).toEqual(["/de/pricing", "/en/pricing"]);
    expect(await keys("analyst")).toEqual(["/en/pricing"]);
  });

  it("answers an unreadable experiment as missing, before querying GA4", async () => {
    const response = await post(
      "/analytics/ab/experiment/header",
      { ...QUERY, manifestKey: "/de/pricing" },
      "analyst"
    );
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "No such experiment" });
    expect(ga4.requests).toHaveLength(0);
    expect((await post("/analytics/ab/experiment/header", EXPERIMENT, "analyst")).status).toBe(200);
  });

  it("shows the configured variants only from pages the user may read", async () => {
    const exposure = async (who: Who) =>
      JSON.stringify(
        await (await post("/analytics/ab/experiment/exposure", EXPERIMENT, who)).json()
      );
    expect(await exposure("admin")).toContain("pricing--b");
    expect(await exposure("analyst")).not.toContain("pricing--b");
  });

  it("does not follow an experiment record into a collection without variants", async () => {
    await booted.payload.create({
      collection: "ab-experiments" as never,
      data: {
        manifestKey: "/en/forged",
        parentDocId: String(ids.admin),
        parentCollection: "users",
        locale: "en",
        startedAt: new Date().toISOString(),
      } as never,
      overrideAccess: true,
    });
    const response = await post(
      "/analytics/ab/experiment/exposure",
      { ...QUERY, manifestKey: "/en/forged" },
      "admin"
    );
    expect(response.status).toBe(200);
    expect(await response.text()).not.toContain("admin@test.local");
  });
});
