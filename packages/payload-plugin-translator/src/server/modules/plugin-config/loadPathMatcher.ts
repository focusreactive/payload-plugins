import { createRequire } from "node:module";

import type { MakePathMatcher } from "./hostCoverage.types.js";

const PAYLOAD_ENTRY: string = "payload";

const hostWorkingDirectory = (): string => {
  return `${process.cwd()}/`;
};
const thisPackage = (): string => {
  return import.meta.url;
};
const ANCHORS: readonly (() => string)[] = [hostWorkingDirectory, thisPackage];

let cachedMatcher: MakePathMatcher | undefined;

function matcherFrom(anchor: string): MakePathMatcher {
  const entry = createRequire(anchor).resolve(PAYLOAD_ENTRY);
  return (createRequire(entry)("path-to-regexp") as { match: MakePathMatcher }).match;
}

/**
 * Resolved through the host's `payload`, never imported: Payload 3.90 pins path-to-regexp 6.3, and another major parses paths differently.
 */
export function loadPathMatcher(): MakePathMatcher | undefined {
  if (cachedMatcher) return cachedMatcher;
  for (const anchor of ANCHORS) {
    try {
      cachedMatcher = matcherFrom(anchor());
      return cachedMatcher;
    } catch {
      continue;
    }
  }
  return undefined;
}
