import {
  type CollectionConfig,
  type Config,
  type Payload,
  type PayloadRequest,
  type TypedUser,
  createLocalReq,
} from "payload";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { withoutMarker } from "../../src/shared/stegaText";
import { START_TIMEOUT_MS, startRealPayload } from "../support/realPayload";
import { EDITOR, signIn } from "../support/unsavedRichTextRequests";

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

const REFUSALS: [tool: string, args: Record<string, unknown>][] = [
  ["getPreviewUrl", {}],
  ["editField", { key: "title", value: "No" }],
  ["getRows", { path: "layout" }],
  [
    "changeRows",
    { base: ["a", "b"], operation: { by: 1, rowId: "a", type: "move" }, path: "layout" },
  ],
];

const SITES = "sites";
const DENIED = { email: "denied@example.com", password: "denied-password" };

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

describe("visual editing over MCP", () => {
  let payload: Payload;
  let editor: TypedUser;
  let denied: TypedUser;
  let siteId: string;

  const call = async (name: string, user: TypedUser, args: Record<string, unknown>) => {
    const tool = mcpOptions.mcp?.tools?.find((entry) => entry.name === `visual-editing_${name}`);
    const req = await createLocalReq(
      { user: { ...user, _strategy: "mcp-api-key", collection: "users" } as TypedUser },
      payload
    );
    const result = await tool!.handler(args, req as PayloadRequest);
    return {
      isError: result.isError === true,
      value: JSON.parse(result.content[0]?.text ?? "null") as Record<string, any>,
    };
  };

  const draft = async () =>
    JSON.parse(
      JSON.stringify(
        await payload.findByID({
          collection: SITES as never,
          depth: 0,
          draft: true,
          id: siteId,
          locale: "en" as never,
        })
      ),
      (_name, value: unknown) => (typeof value === "string" ? withoutMarker(value) : value)
    ) as { title: string; layout: { id: string; heading: string }[] };

  const document = () => ({
    collectionSlug: SITES,
    docId: siteId,
    kind: "collection",
    locale: "en",
  });

  beforeAll(async () => {
    payload = await startRealPayload({
      collections: [sites],
      name: "mcp",
      plugin: { inlineEditing: true, instantPreview: true },
      pluginsAfter: [fakeMcpPlugin],
    });
    await signIn(payload, EDITOR);
    await payload.create({
      collection: "users",
      data: { ...DENIED, deniedCapabilities: ["editInline", "preview"] } as never,
    });
    const find = async (email: string) =>
      (await payload.find({ collection: "users", where: { email: { equals: email } } }))
        .docs[0] as unknown as TypedUser;
    editor = await find(EDITOR.email);
    denied = await find(DENIED.email);
    const site = await payload.create({
      collection: SITES as never,
      data: {
        _status: "published",
        layout: [
          { blockType: "plain", heading: "A", id: "a" },
          { blockType: "plain", heading: "B", id: "b" },
        ],
        title: "Home",
      } as never,
    });
    siteId = String(site.id);
  }, START_TIMEOUT_MS);

  afterAll(async () => {
    await payload.db.destroy?.();
  });

  it("registers the tools and announces the skill", () => {
    expect(mcpOptions.mcp?.tools?.map(({ name }) => name).sort()).toEqual([
      "getSkill",
      "visual-editing_changeRows",
      "visual-editing_editField",
      "visual-editing_getPreviewUrl",
      "visual-editing_getRows",
    ]);
    expect(mcpOptions.mcp?.serverOptions?.instructions).toContain("- visual-editing:");
  });

  it("gives the admin link and the live preview link", async () => {
    const { isError, value } = await call("getPreviewUrl", editor, document());
    expect(isError).toBe(false);
    expect(value.editUrl).toContain(`/admin/collections/${SITES}/${siteId}`);
    expect(value.previewUrl).toBe("http://site.test/Home");
  });

  it("changes one field in the latest draft and leaves the published document", async () => {
    const { isError, value } = await call("editField", editor, {
      ...document(),
      key: "title",
      value: "Welcome",
    });
    expect(isError).toBe(false);
    expect(value.saved).toBe(true);
    expect((await draft()).title).toBe("Welcome");
    const published = await payload.findByID({ collection: SITES as never, depth: 0, id: siteId });
    expect((published as unknown as { title: string }).title).toBe("Home");
  });

  it("edits a field inside a row addressed by its id", async () => {
    await call("editField", editor, { ...document(), key: "layout.b.heading", value: "Bee" });
    expect((await draft()).layout.map(({ heading }) => heading)).toEqual(["A", "Bee"]);
  });

  it("reads the rows and moves one", async () => {
    const field = { ...document(), path: "layout" };
    const rows = await call("getRows", editor, field);
    expect(rows.value.options.rowIds).toEqual(["a", "b"]);
    const moved = await call("changeRows", editor, {
      ...field,
      base: rows.value.options.rowIds,
      operation: { by: 1, rowId: "a", type: "move" },
    });
    expect(moved.isError).toBe(false);
    expect(moved.value.rowIds).toEqual(["b", "a"]);
    expect((await draft()).layout.map(({ id }) => id)).toEqual(["b", "a"]);
  });

  it("refuses rows that changed since they were read", async () => {
    const result = await call("changeRows", editor, {
      ...document(),
      base: ["a", "b"],
      operation: { by: 1, rowId: "a", type: "move" },
      path: "layout",
    });
    expect(result.isError).toBe(true);
  });

  it("refuses an edit whose base is no longer the field's value and saves nothing", async () => {
    const stale = await call("editField", editor, {
      ...document(),
      base: "Home",
      key: "title",
      value: "Overwritten",
    });
    expect(stale.isError).toBe(true);
    expect((await draft()).title).toBe("Welcome");
    const fresh = await call("editField", editor, {
      ...document(),
      base: "Welcome",
      key: "title",
      value: "Welcome",
    });
    expect(fresh.isError).toBe(false);
  });

  it("covers every registered tool in the refusal table", () => {
    const registered = (mcpOptions.mcp?.tools ?? [])
      .map(({ name }) => name)
      .filter((name) => name !== "getSkill")
      .sort();
    expect(REFUSALS.map(([tool]) => `visual-editing_${tool}`).sort()).toEqual(registered);
  });

  it.each(REFUSALS)("%s refuses a user without the capability", async (tool, args) => {
    expect(await call(tool, denied, { ...document(), ...args })).toEqual({
      isError: true,
      value: { error: "Forbidden" },
    });
    expect((await draft()).title).toBe("Welcome");
  });

  it("refuses a user without the capability", async () => {
    for (const [name, args] of [
      ["getPreviewUrl", document()],
      ["editField", { ...document(), key: "title", value: "No" }],
    ] as const) {
      expect(await call(name, denied, args)).toEqual({
        isError: true,
        value: { error: "Forbidden" },
      });
    }
    expect((await draft()).title).toBe("Welcome");
  });
});
