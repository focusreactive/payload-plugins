import type { GlobalConfig } from "payload";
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
  "post /translator/retry/:collection_slug",
  "post /translator/retry/:collection_slug/:collection_id",
  "post /translator/run/:collection_slug/:collection_id",
  "post /translator/stale/dismiss",
  "post /translator/view-documents/:collection_slug",
];

const WITH_GLOBALS = [
  ...BASELINE,
  "delete /translator/global/:global_slug/cancel",
  "get /translator/global/:global_slug/document",
  "get /translator/global/:global_slug/document-state",
  "get /translator/global/:global_slug/stale",
  "post /translator/global/:global_slug/enqueue",
  "post /translator/global/:global_slug/field",
  "post /translator/global/:global_slug/retry",
  "post /translator/global/:global_slug/run",
  "post /translator/global/:global_slug/stale/dismiss",
].sort();

describe("the registered method and path pairs", () => {
  it("add exactly the nine global routes when a global is listed", async () => {
    const header: GlobalConfig = { slug: "header", fields: [] };
    const config = await boot({ provenance: true, globals: [header], host: { globals: [header] } });

    const pairs = endpointsOf(config).map((endpoint) => `${endpoint.method} ${endpoint.path}`);

    expect([...pairs].sort()).toEqual(WITH_GLOBALS);
  });

  it("overlap nowhere, global routes included", async () => {
    const header: GlobalConfig = { slug: "header", fields: [] };
    const endpoints = endpointsOf(
      await boot({ provenance: true, globals: [header], host: { globals: [header] } })
    );

    const overlapping = endpoints.flatMap((a, index) =>
      endpoints
        .slice(index + 1)
        .filter((b) => routesOverlap(a, b))
        .map((b) => `${a.path} ~ ${b.path}`)
    );

    expect(overlapping).toEqual([]);
  });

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
