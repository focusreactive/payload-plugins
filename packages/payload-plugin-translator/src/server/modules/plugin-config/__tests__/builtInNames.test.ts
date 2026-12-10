import { describe, expect, it } from "vitest";

import {
  BUILT_IN_MODULE_NAMES,
  RESERVED_MODULE_NAMES,
  FIRST_SEGMENTS_IN_USE,
  FIRST_SEGMENTS_HELD_BACK,
} from "../builtInNames.js";
import { ENDPOINTS } from "../../../../types/wire/endpoints.js";

const PINNED = [
  "cancel",
  "collection",
  "document",
  "document-state",
  "enqueue",
  "enqueue-list",
  "field",
  "global",
  "list-state",
  "run",
  "stale",
  "view-documents",
  "abilities",
  "admin",
  "batch",
  "bulk",
  "collections",
  "config",
  "documents",
  "fields",
  "glossary",
  "health",
  "job",
  "jobs",
  "locale",
  "locales",
  "provenance",
  "publish",
  "queue",
  "retry",
  "review",
  "runs",
  "settings",
  "state",
  "status",
  "translate",
  "translation",
  "translations",
  "usage",
  "webhook",
  "webhooks",
  "translator",
];

const firstSegment = (path: string): string => path.split("/").filter(Boolean)[0] ?? "";

describe("the names the plugin owns", () => {
  it("carries the translator: prefix on every built-in and internal module", () => {
    for (const name of Object.values(BUILT_IN_MODULE_NAMES)) {
      expect(name.startsWith("translator:")).toBe(true);
    }
  });

  it("starts every built-in route with a literal in the reserved set", () => {
    for (const { path } of Object.values(ENDPOINTS)) {
      expect(RESERVED_MODULE_NAMES).toContain(firstSegment(path));
    }
  });

  it("pins the set: 12 in use, 29 spare, and translator", () => {
    expect(FIRST_SEGMENTS_IN_USE).toHaveLength(12);
    expect(FIRST_SEGMENTS_HELD_BACK).toHaveLength(29);
    expect([...RESERVED_MODULE_NAMES]).toEqual(PINNED);
    expect(RESERVED_MODULE_NAMES).toHaveLength(42);
  });
});
