import { TranslatorConfigError } from "../../../core/errors/index.js";

import type { Route } from "./Route.types.js";

const isParameter = (segment: string): boolean => {
  return segment.startsWith(":");
};

const segmentsOf = (path: string): string[] => {
  return path.split("/").filter(Boolean);
};

export function routesOverlap(a: Route, b: Route): boolean {
  if (a.method !== b.method) return false;
  const left = segmentsOf(a.path);
  const right = segmentsOf(b.path);
  if (left.length !== right.length) return false;
  return left.every((segment, index) => {
    const other = right[index] ?? "";
    return isParameter(segment) || isParameter(other) || segment === other;
  });
}

export function refuseAnOverlap(route: Route, held: readonly Route[]): void {
  const clash = held.find((other) => routesOverlap(other, route));
  if (!clash) return;
  throw new TranslatorConfigError(
    `payload-plugin-translator: ${route.method} ${route.path} overlaps ${clash.method} ` +
      `${clash.path}, which the plugin already serves. Only one handler can answer a URL; ` +
      "change the path of the later route."
  );
}
