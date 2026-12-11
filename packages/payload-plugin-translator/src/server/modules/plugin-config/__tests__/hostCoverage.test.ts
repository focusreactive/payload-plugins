import { describe, expect, it } from "vitest";

import type { Route } from "../Route.types.js";
import { hostCoverage, withoutRoutesTheHostOverrides } from "../hostCoverage.js";

const BASE = "/translator";
const pluginRoute: Route = { method: "get", path: "/translator/list-state/:collection_slug" };

const coverageOf = (hostPath: string, method = "get") =>
  hostCoverage(pluginRoute, [{ method, path: hostPath } as Route], BASE).map(
    (finding) => finding.kind
  );

describe("host coverage by Payload's own matcher", () => {
  it.each([
    "/translator/:rest*",
    "/translator/(.*)",
    "/translator/:rest(.*)",
    "/:tenant/:rest*",
    "/translator/list-state/:collection_slug",
  ])("%s covers", (path) => {
    expect(coverageOf(path)).toEqual(["covers"]);
  });

  it.each([
    "/translator/list-state/:slug([a-z_]+)",
    "/translator/list-state/_:slug",
    "/translator/list-state/:id(\\d+)",
    "/translator/list-state/posts",
  ])("%s is partial", (path) => {
    expect(coverageOf(path)).toEqual(["partial"]);
  });

  it("leaves a path matcher cannot parse unclassified", () => {
    expect(coverageOf("/translator/*rest")).toEqual(["unclassified"]);
  });

  it("warns a custom pattern under basePath that nothing classifies", () => {
    expect(coverageOf("/translator/zzz/:id(\\d+)")).toEqual(["unclassified"]);
  });

  it("leaves a plugin route registered when the host writes the method in capitals", () => {
    expect(coverageOf("/translator/:rest*", "GET")).toEqual([]);
  });

  it("ignores unrelated host paths", () => {
    expect(coverageOf("/health")).toEqual([]);
  });

  it("drops only the covered plugin routes", () => {
    const kept = withoutRoutesTheHostOverrides(
      [pluginRoute],
      [{ method: "get", path: "/translator/:rest*" }],
      BASE
    );
    expect(kept).toEqual([]);
    const partial = withoutRoutesTheHostOverrides(
      [pluginRoute],
      [{ method: "get", path: "/translator/list-state/_:s" }],
      BASE
    );
    expect(partial).toEqual([pluginRoute]);
  });
});
