import type { Endpoint } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { census } from "../../src";
import { bootFixture, type Booted, policy } from "../support/fixture";

let booted: Booted;

beforeAll(async () => {
  booted = await bootFixture({
    policy: {
      ...policy,
      collections: { ...policy.collections, "payload-jobs": "payload-default" },
      allowedEndpoints: [
        { method: "get", path: "/health", reason: "Load balancer health check, returns no data" },
      ],
    },
    extend: (config) => ({
      ...config,
      endpoints: [
        ...(config.endpoints ?? []),
        { method: "get", path: "/health", handler: () => Response.json({ ok: true }) },
      ],
      graphQL: {
        queries: (graphQL) => ({
          healthQuery: { type: (graphQL as typeof import("graphql")).GraphQLString },
        }),
      },
      jobs: { tasks: [{ slug: "nightly", handler: () => ({ output: {} }) }] },
      admin: {
        ...config.admin,
        components: { views: { reports: { Component: "/Reports#default", path: "/reports" } } },
      },
    }),
  });
});

afterAll(async () => {
  await booted?.cleanup();
});

describe("census", () => {
  it("classifies every endpoint and lists the other server surfaces", () => {
    const report = census(booted.payload);
    const origin = (path: string) =>
      report.endpoints.find((endpoint) => endpoint.path === path)?.origin;
    expect(origin("/notes/echo")).toBe("guard");
    expect(origin("/health")).toBe("unregistered");
    expect(origin("/access")).toBe("core");
    expect(
      report.endpoints
        .filter((endpoint) => endpoint.scope !== "root")
        .every((e) => e.origin === "core")
    ).toBe(true);
    expect(report.graphQL.queries).toEqual(["healthQuery"]);
    expect(report.jobs.tasks).toContain("nightly");
    expect(report.adminViews).toContain("reports");
  });

  it("boots with an unregistered root endpoint that the policy allows", async () => {
    expect((await booted.request("/health")).status).toBe(200);
  });

  it("freezes the endpoint arrays after the census", () => {
    const late: Endpoint = { method: "get", path: "/late", handler: () => Response.json({}) };
    expect(() => booted.payload.config.endpoints.push(late)).toThrow();
    const pages = booted.payload.collections.pages.config;
    expect(() => (pages.endpoints as Endpoint[]).push(late)).toThrow();
  });
});
