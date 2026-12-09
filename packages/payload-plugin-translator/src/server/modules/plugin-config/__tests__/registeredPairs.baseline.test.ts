import { describe, expect, it } from "vitest";

import { endpointsOf, boot } from "./bootWith.js";
import { routesOverlap } from "../routeOverlap.js";

const BASELINE = [
  "delete /translator/cancel",
  "get /translator/collection/:collection_slug",
  "get /translator/document-state/:collection_slug/:collection_id",
  "get /translator/document/:collection_slug/:collection_id",
  "get /translator/list-state/:collection_slug",
  "get /translator/stale/:collection_slug/:collection_id",
  "post /translator/enqueue",
  "post /translator/enqueue-list",
  "post /translator/field",
  "post /translator/run/:collection_slug/:collection_id",
  "post /translator/stale/dismiss",
  "post /translator/view-documents/:collection_slug",
];

describe("the registered method and path pairs", () => {
  it("equal the pairs the plugin registered before routes went through addRoute", async () => {
    const pairs = endpointsOf(await boot({ provenance: true })).map(
      (endpoint) => `${endpoint.method} ${endpoint.path}`
    );

    expect([...pairs].sort()).toEqual(BASELINE);
  });

  it("overlap nowhere", async () => {
    const endpoints = endpointsOf(await boot({ provenance: true }));

    const overlapping = endpoints.flatMap((a, index) =>
      endpoints
        .slice(index + 1)
        .filter((b) => routesOverlap(a, b))
        .map((b) => `${a.path} ~ ${b.path}`)
    );

    expect(overlapping).toEqual([]);
  });

  it("puts every built-in route under a custom basePath", async () => {
    const endpoints = endpointsOf(await boot({ basePath: "/i18n", provenance: true }));

    expect(endpoints.length).toBeGreaterThan(0);
    expect(endpoints.filter(({ path }) => !path.startsWith("/i18n/"))).toEqual([]);
  });
});
