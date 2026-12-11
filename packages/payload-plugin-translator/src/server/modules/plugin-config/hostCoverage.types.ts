import type { Route } from "./Route.types.js";

export type HostCoverageKind = "covers" | "partial" | "unclassified";

export type HostCoverageFinding = {
  kind: HostCoverageKind;
  host: Route;
};

export type PathMatcher = (path: string) => { path: string } | false;

export type MakePathMatcher = (
  path: string,
  options: { decode: (value: string) => string }
) => PathMatcher;
