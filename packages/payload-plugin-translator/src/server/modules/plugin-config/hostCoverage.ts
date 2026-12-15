import type {
  HostCoverageFinding,
  HostCoverageKind,
  MakePathMatcher,
} from "./hostCoverage.types.js";
import { loadPathMatcher } from "./loadPathMatcher.js";
import { hasOnlyOpenSegments } from "./openSegments.js";
import type { Route } from "./Route.types.js";

const PROBE_SEGMENT = "probe-segment";
const PARAMETER = /:\w+(?:\([^)]*\))?[*+?]?|\([^)]*\)[*+?]?/gu;

const hasCustomPattern = (path: string): boolean => {
  return /[()]/u.test(path);
};

const asUrl = (path: string): string => {
  return path.replace(PARAMETER, PROBE_SEGMENT);
};

function classify(
  match: MakePathMatcher,
  host: Route,
  route: Route,
  basePath: string
): HostCoverageKind | undefined {
  const underBase = host.path.startsWith(`${basePath}/`);
  const decode = decodeURIComponent;
  let hostMatcher;
  try {
    hostMatcher = match(host.path, { decode });
  } catch {
    return underBase ? "unclassified" : undefined;
  }

  if (hostMatcher(asUrl(route.path))) {
    return hasOnlyOpenSegments(host.path) ? "covers" : "partial";
  }

  const routeMatcher = match(route.path, { decode });
  if (routeMatcher(asUrl(host.path))) return "partial";
  return underBase && hasCustomPattern(host.path) ? "unclassified" : undefined;
}

export function hostCoverage(
  route: Route,
  hostEndpoints: readonly Route[],
  basePath: string
): HostCoverageFinding[] {
  const findings: HostCoverageFinding[] = [];
  const match = loadPathMatcher();
  if (!match) return findings;
  for (const host of hostEndpoints) {
    if (host.method !== route.method) continue;
    const kind = classify(match, host, route, basePath);
    if (kind) findings.push({ kind, host });
  }
  return findings;
}

export const hostEndpointsAreCompared = (hostEndpoints: readonly Route[]): boolean => {
  return hostEndpoints.length === 0 || loadPathMatcher() !== undefined;
};

const isCovered = (findings: readonly HostCoverageFinding[]): boolean => {
  return findings.some((finding) => finding.kind === "covers");
};

export function withoutRoutesTheHostOverrides<Plugin extends Route>(
  routes: readonly Plugin[],
  hostEndpoints: readonly Route[],
  basePath: string,
  componentsNeeding: (route: Plugin) => string = () => ""
): Plugin[] {
  if (!hostEndpointsAreCompared(hostEndpoints)) return [...routes];
  return routes.filter((route) => {
    const findings = hostCoverage(route, hostEndpoints, basePath);
    for (const { kind, host } of findings) {
      console.warn(
        `[translator] host endpoint ${host.method} ${host.path} ${kind} the plugin route ${route.method} ${route.path}${componentsNeeding(route)}`
      );
    }
    return !isCovered(findings);
  });
}
