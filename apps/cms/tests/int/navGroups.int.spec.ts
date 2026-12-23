import type { SanitizedConfig } from "payload";
import { beforeAll, expect, it, vi } from "vitest";

let config: SanitizedConfig;

beforeAll(async () => {
  vi.stubEnv("PAYLOAD_SECRET", "nav-groups-test-secret");
  vi.stubEnv("DATABASE_URL", "postgres://nav-groups-test@localhost:1/never-connected");
  config = await (await import("@payload-config")).default;
}, 60_000);

it("shows the nav groups in order, each with its collections and globals", () => {
  const groups = new Map<string, string[]>();
  for (const { slug, admin } of [...config.collections, ...config.globals]) {
    if (admin?.hidden) continue;
    const group = typeof admin?.group === "object" ? admin.group.en : String(admin?.group);
    groups.set(group, [...(groups.get(group) ?? []), slug]);
  }

  expect([...groups]).toEqual([
    ["Content", ["media", "page", "testimonials"]],
    ["Blog", ["categories", "authors", "posts"]],
    ["Visual sections", ["header", "footer", "globalBlock", "presets", "page-templates"]],
    ["Editorial", ["workflow-instances"]],
    ["Site", ["redirects", "site-settings"]],
    ["Team & access", ["users", "audit-events", "payload-mcp-api-keys"]],
    ["System", ["document-embeddings"]],
  ]);
});
