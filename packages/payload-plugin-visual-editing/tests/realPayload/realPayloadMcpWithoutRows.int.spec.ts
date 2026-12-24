import type { CollectionConfig, Config, Payload, PayloadRequest } from "payload";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  VE_FIELD_EDIT_PATH,
  VE_ROW_OPERATION_PATH,
  VE_ROW_OPTIONS_PATH,
} from "../../src/shared/protocol";
import { START_TIMEOUT_MS, startRealPayload } from "../support/realPayload";

type McpTool = {
  name: string;
  handler: (
    args: Record<string, unknown>,
    req: PayloadRequest
  ) => Promise<{ content: { text: string }[]; isError?: boolean }>;
};

const mcpOptions: { mcp?: { tools?: McpTool[]; serverOptions?: { instructions?: string } } } = {};

const fakeMcpPlugin = Object.assign((config: Config) => config, {
  options: mcpOptions,
  slug: "@payloadcms/plugin-mcp",
});

const SITES = "sites";

const sites: CollectionConfig = {
  admin: { livePreview: { url: ({ data }) => `http://site.test/${String(data.title)}` } },
  fields: [
    { name: "title", type: "text" },
    {
      blocks: [{ fields: [{ name: "heading", type: "text" }], slug: "plain" }],
      name: "layout",
      type: "blocks",
    },
  ],
  slug: SITES,
  versions: { drafts: true },
};

describe("visual editing over MCP without row operations", () => {
  let payload: Payload;

  beforeAll(async () => {
    payload = await startRealPayload({
      collections: [sites],
      name: "mcp-without-rows",
      plugin: { inlineEditing: true, instantPreview: true, rowOperations: false },
      pluginsAfter: [fakeMcpPlugin],
    });
  }, START_TIMEOUT_MS);

  afterAll(async () => {
    await payload.db.destroy?.();
  });

  it("registers neither the row tools nor the row endpoints", () => {
    expect(mcpOptions.mcp?.tools?.map(({ name }) => name).sort()).toEqual([
      "getSkill",
      "visual-editing_editField",
      "visual-editing_getPreviewUrl",
    ]);
    const paths = payload.config.endpoints.map(({ path }) => path);
    expect(paths).toContain(VE_FIELD_EDIT_PATH);
    expect(paths).not.toContain(VE_ROW_OPERATION_PATH);
    expect(paths).not.toContain(VE_ROW_OPTIONS_PATH);
  });
});
