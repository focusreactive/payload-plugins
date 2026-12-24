import type { PayloadRequest } from "payload";
import { describe, expect, it, vi } from "vitest";

import { createGetAllDocumentsTool } from "@/lib/plugins/mcp/tools/getAllDocuments";
import type { McpToolsRegistry } from "@/lib/plugins/mcp/tools";

const callWith = async (limit: number | undefined) => {
  const find = vi.fn(async () => ({ docs: [], limit: 1, page: 1, totalDocs: 0 }));
  const registry = {
    collections: { page: { buildUrl: () => "", tableFields: [], titleField: "title" } },
  } as unknown as McpToolsRegistry;
  const tool = createGetAllDocumentsTool(registry, new Set(["page"] as never));
  const req = { payload: { find, config: { admin: {} } } } as unknown as PayloadRequest;
  await tool.handler({ collectionSlug: "page", limit }, req).catch(() => undefined);
  return (find.mock.calls[0] as unknown as [{ limit: number }])[0].limit;
};

describe("getAllDocuments tool limit", () => {
  it.each([
    [undefined, 10],
    [5, 5],
    [100, 100],
    [1_000_000, 100],
    [0, 1],
    [-4, 1],
    [Number.NaN, 10],
    [2.9, 2],
  ])("maps %s to %s", async (given, used) => {
    expect(await callWith(given)).toBe(used);
  });
});
