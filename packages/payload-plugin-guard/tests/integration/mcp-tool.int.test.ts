import { createLocalReq, type Plugin, type PayloadRequest, type TypedUser } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";

import { buildTool, contributeToMcp } from "../../src/mcp";
import { createGuardedPlugin, type Gate, gate, GuardError, system } from "../../src";
import { bootFixture, type Booted, createUser, isEditor, PASSWORD } from "../support/fixture";

let booted: Booted;
let otherPageId: number | string;
let ownPageId: number | string;

const requestAs = async (user: object | undefined, collection = "users", strategy?: string) =>
  await createLocalReq(
    {
      user: user
        ? ({
            ...user,
            collection,
            ...(strategy && { _strategy: strategy }),
          } as unknown as TypedUser)
        : undefined,
    },
    booted.payload
  );

const viaMcp = (user: object | undefined, collection = "users") =>
  requestAs(user, collection, "mcp-api-key");

const readPage = buildTool(
  "notes",
  {
    name: "readPage",
    capability: "publish",
    description: "Reads a page.",
    parameters: { id: z.union([z.string(), z.number()]) },
    input: (raw) => {
      const { id } = (raw ?? {}) as { id?: unknown };
      if (typeof id !== "string" && typeof id !== "number") {
        throw new GuardError(400, "id is required");
      }
      return { id };
    },
    handler: async ({ input, caller }) => {
      const page = await caller.findByID({ collection: "pages", id: input.id });
      return { title: page.title };
    },
  },
  isEditor
);

const run = async (req: PayloadRequest, args: Record<string, unknown>) => {
  const result = await readPage.handler(args, req);
  return { isError: result.isError === true, value: JSON.parse(result.content[0]?.text ?? "") };
};

let editorUser: object;

beforeAll(async () => {
  booted = await bootFixture();
  editorUser = await createUser(booted.payload, "editor@test.local", ["editor"]);
  const page = (owner: unknown, title: string) =>
    booted.payload.create({
      collection: "pages",
      data: { title, owner } as never,
      overrideAccess: true,
    });
  ownPageId = (await page((editorUser as { id: unknown }).id, "own")).id;
  otherPageId = (await page(999, "other")).id;
});

afterAll(async () => {
  await booted?.cleanup();
});

describe("a guarded MCP tool", () => {
  it("is named after its plugin", () => {
    expect(readPage.name).toBe("notes_readPage");
  });

  it("runs for a panel user on the mcp channel who holds the capability", async () => {
    expect(await run(await viaMcp(editorUser), { id: ownPageId })).toEqual({
      isError: false,
      value: { title: "own" },
    });
  });

  it("refuses anonymous callers, foreign users, other channels and users without the capability", async () => {
    const customer = await booted.payload.create({
      collection: "customers",
      data: { email: "customer@test.local", password: PASSWORD },
      overrideAccess: true,
    });
    const viewer = await createUser(booted.payload, "viewer@test.local", ["viewer"]);
    const refused = { isError: true, value: { error: "Forbidden" } };
    for (const req of [
      await requestAs(undefined),
      await viaMcp(customer, "customers"),
      await requestAs(editorUser),
      await requestAs(editorUser, "users", "api-key"),
      await viaMcp(viewer),
    ]) {
      expect(await run(req, { id: ownPageId })).toEqual(refused);
    }
  });

  it("acts with the caller's rights on the document", async () => {
    expect(await run(await viaMcp(editorUser), { id: otherPageId })).toEqual({
      isError: true,
      value: { error: "Not found" },
    });
  });

  it("refuses to return a system() result that was not projected", async () => {
    const leak = buildTool(
      "notes",
      {
        name: "leakPages",
        capability: "publish",
        description: "Returns every page.",
        parameters: {},
        input: () => ({}),
        handler: async ({ req }) =>
          await system(req, "read every page for a test", ["pages"]).find({ collection: "pages" }),
      },
      isEditor
    );
    const result = await leak.handler({}, await viaMcp(editorUser));
    expect(result.isError).toBe(true);
    expect(JSON.parse(result.content[0]?.text ?? "")).toEqual({
      error: "The tool failed. Try again later.",
    });
  });

  it("answers invalid input with the parser's public message", async () => {
    expect(await run(await viaMcp(editorUser), {})).toEqual({
      isError: true,
      value: { error: "id is required" },
    });
  });
});

describe("contributeToMcp", () => {
  const mcpPlugin = (options: object) =>
    Object.assign((() => ({})) as unknown as Plugin, {
      slug: "@payloadcms/plugin-mcp",
      options,
    });

  it("adds the tools, getSkill and the skill index to the MCP plugin's options", async () => {
    const options = { mcp: { serverOptions: { instructions: "Project rules." } } } as {
      mcp: {
        tools?: { name: string; handler: typeof readPage.handler }[];
        serverOptions: { instructions: string };
      };
    };
    contributeToMcp({ plugins: [mcpPlugin(options)] } as never, "notes", [readPage], {
      description: "Notes and pages.",
      body: "# Notes",
    });
    expect(options.mcp.tools?.map((tool) => tool.name)).toEqual(["notes_readPage", "getSkill"]);
    expect(options.mcp.serverOptions.instructions).toMatch(
      /^Project rules\.\n.*call getSkill.*\n- notes: Notes and pages\.$/u
    );
    const getSkill = options.mcp.tools?.find((tool) => tool.name === "getSkill");
    const req = await viaMcp(editorUser);
    expect((await getSkill!.handler({ name: "notes" }, req)).content[0]?.text).toBe("# Notes");
    expect((await getSkill!.handler({ name: "ghost" }, req)).isError).toBe(true);
  });

  it("adds nothing twice when the config is built again", () => {
    const options = {} as {
      mcp?: { tools?: { name: string }[]; serverOptions?: { instructions?: string } };
    };
    const contribute = () =>
      contributeToMcp({ plugins: [mcpPlugin(options)] } as never, "notes", [readPage], {
        description: "Notes and pages.",
        body: "# Notes",
      });
    contribute();
    const instructions = options.mcp?.serverOptions?.instructions;
    contribute();
    expect(options.mcp?.tools?.map((tool) => tool.name)).toEqual(["notes_readPage", "getSkill"]);
    expect(options.mcp?.serverOptions?.instructions).toBe(instructions);
  });

  it("fails when the project already has a tool with the same name", () => {
    const options = { mcp: { tools: [{ name: "getSkill" }] } };
    expect(() =>
      contributeToMcp({ plugins: [mcpPlugin(options)] } as never, "notes", [readPage], {
        description: "Notes and pages.",
        body: "# Notes",
      })
    ).toThrow(/already has a tool named "getSkill"/u);
  });

  it("registers the skill when the policy has an mcp entry, and a tool only for a granted capability", async () => {
    const plugin = createGuardedPlugin<object, "publish">({
      name: "notes",
      capabilities: ["publish"],
      setup: ({ config, guard }) => {
        guard.tool({
          name: "readPage",
          capability: "publish",
          description: "Reads a page.",
          parameters: {},
          input: () => ({}),
          handler: async () => ({}),
        });
        guard.skill({ description: "Notes.", body: "# Notes" });
        return config;
      },
    });
    const toolsWith = async (access: Parameters<typeof plugin>[0]["access"]) => {
      const options = {} as { mcp?: { tools?: { name: string }[] } };
      await plugin({ access })({ plugins: [mcpPlugin(options)] } as never);
      return options.mcp?.tools?.map((tool) => tool.name);
    };
    expect(await toolsWith({ publish: isEditor })).toBeUndefined();
    expect(await toolsWith({ publish: isEditor, mcp: {} })).toEqual(["getSkill"]);
    expect(await toolsWith({ publish: isEditor, mcp: "all" })).toEqual([
      "notes_readPage",
      "getSkill",
    ]);
    expect(await toolsWith({ publish: isEditor, mcp: { publish: isEditor } })).toEqual([
      "notes_readPage",
      "getSkill",
    ]);
  });

  it("never gives an MCP caller more than the panel grant, and only with an MCP grant", async () => {
    let publish: Gate | undefined;
    const plugin = createGuardedPlugin<object, "publish">({
      name: "notes",
      capabilities: ["publish"],
      setup: ({ config, options }) => {
        publish = options.access.publish;
        return config;
      },
    });
    const viewer = await createUser(booted.payload, "channel-viewer@test.local", ["viewer"]);
    const grantedTo = async (
      mcp: Record<string, Gate> | "all" | undefined,
      req: PayloadRequest
    ) => {
      await plugin({ access: { publish: isEditor, ...(mcp && { mcp }) } })({} as never);
      return await publish?.({ req });
    };
    const anyUser = gate(({ req }) => req.user !== null);
    const nobodyAtAll = gate(() => false);
    expect(await grantedTo(undefined, await requestAs(editorUser))).toBe(true);
    expect(await grantedTo(undefined, await viaMcp(editorUser))).toBe(false);
    expect(await grantedTo("all", await viaMcp(editorUser))).toBe(true);
    expect(await grantedTo("all", await viaMcp(viewer))).toBe(false);
    expect(await grantedTo({ publish: anyUser }, await viaMcp(editorUser))).toBe(true);
    expect(await grantedTo({ publish: anyUser }, await viaMcp(viewer))).toBe(false);
    expect(await grantedTo({ publish: nobodyAtAll }, await viaMcp(editorUser))).toBe(false);
    expect(await grantedTo({ publish: nobodyAtAll }, await requestAs(editorUser))).toBe(true);
  });

  it("refuses a registered tool for an MCP caller the panel gate does not admit", async () => {
    const options = {} as {
      mcp?: { tools?: { name: string; handler: typeof readPage.handler }[] };
    };
    const anyUser = gate(({ req }) => req.user !== null);
    const plugin = createGuardedPlugin<object, "publish">({
      name: "notes",
      capabilities: ["publish"],
      setup: ({ config, guard }) => {
        guard.tool({
          name: "ping",
          capability: "publish",
          description: "Pings.",
          parameters: {},
          input: () => ({}),
          handler: async () => ({ ok: true }),
        });
        return config;
      },
    });
    await plugin({ access: { publish: isEditor, mcp: { publish: anyUser } } })({
      plugins: [mcpPlugin(options)],
    } as never);
    const ping = options.mcp?.tools?.find((tool) => tool.name === "notes_ping");
    const viewer = await createUser(booted.payload, "tool-viewer@test.local", ["viewer"]);
    expect((await ping?.handler({}, await viaMcp(viewer)))?.isError).toBe(true);
    expect((await ping?.handler({}, await viaMcp(editorUser)))?.isError).toBeUndefined();
  });

  it("does nothing without the MCP plugin", () => {
    expect(() =>
      contributeToMcp({ plugins: [] } as never, "notes", [readPage], undefined)
    ).not.toThrow();
  });

  it("fails when the MCP plugin already ran", () => {
    expect(() =>
      contributeToMcp(
        { plugins: [mcpPlugin({})], collections: [{ slug: "payload-mcp-api-keys" }] } as never,
        "notes",
        [readPage],
        undefined
      )
    ).toThrow(/must run before @payloadcms\/plugin-mcp/u);
  });
});
