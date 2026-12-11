import { describe, expect, it } from "vitest";

import { ENDPOINTS } from "../../../../types/wire/endpoints.js";
import { RESERVED_MODULE_NAMES } from "../builtInNames.js";
import { loadPathMatcher } from "../loadPathMatcher.js";
import { routesOverlap } from "../routeOverlap.js";
import type { Route } from "../Route.types.js";

const BUILT_IN: Route[] = [
  ...Object.values(ENDPOINTS),
  { method: "get", path: "/document/:collection_slug/:collection_id" },
  { method: "get", path: "/collection/:collection_slug" },
  { method: "get", path: "/stale/:collection_slug/:collection_id" },
];
const HOST_MODULES: Route[] = [
  { method: "get", path: "/audit/export" },
  { method: "get", path: "/terms/:term" },
  { method: "post", path: "/terms/:term" },
  { method: "get", path: "/audit/:x/:y" },
];
const ROUTES = [...BUILT_IN, ...HOST_MODULES];

const segments = (path: string): string[] => path.split("/").filter(Boolean);

function probeSegment(own: string, other: string | undefined): string {
  if (!own.startsWith(":")) {
    return own;
  }
  if (other === undefined || other.startsWith(":")) {
    return "probe";
  }
  return other;
}

function urlBothCouldReach(a: Route, b: Route): string {
  const other = segments(b.path);
  return `/${segments(a.path)
    .map((segment, index) => probeSegment(segment, other[index]))
    .join("/")}`;
}

describe("the overlap rule agrees with the installed matcher", () => {
  const match = loadPathMatcher()!;
  const reaches = (route: Route, url: string): boolean =>
    Boolean(match(route.path, { decode: decodeURIComponent })(url));

  const pairs = ROUTES.flatMap((a, index) => ROUTES.slice(index).map((b) => [a, b] as const));

  it.each(pairs.map(([a, b]) => [`${a.method} ${a.path}`, `${b.method} ${b.path}`, a, b] as const))(
    "%s against %s",
    (_a, _b, a, b) => {
      const url = urlBothCouldReach(a, b);
      const matcherSaysSo = a.method === b.method && reaches(a, url) && reaches(b, url);

      expect(routesOverlap(a, b)).toBe(matcherSaysSo);
    }
  );

  it("never meets a host module's route from a built-in route under a reserved first segment", () => {
    for (const name of RESERVED_MODULE_NAMES) {
      const nested: Route = { method: "get", path: `/${name}/:x/:y` };
      const spare: Route = { method: "get", path: `/${name}` };
      for (const host of HOST_MODULES) {
        expect(routesOverlap(nested, host)).toBe(false);
        expect(routesOverlap(spare, host)).toBe(false);
      }
    }
  });
});
