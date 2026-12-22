import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { loadUserAccess } from "../src/agent/access/userAccess.js";
import { guardMcpTools } from "../src/agent/access/guardTools.js";
import { siteToolRule } from "../src/agent/access/siteToolRule.js";
import { createTurnApprovals, decideApproval } from "../src/agent/approvals.js";
import * as mcpClient from "../src/agent/mcpClient.js";
import { mcpText, parseMcpFind } from "../src/agent/mcpParse.js";
import * as systemPrompt from "../src/agent/systemPrompt.js";
import { runAgent } from "../src/agent/index.js";
import * as toolsIndex from "../src/agent/tools/index.js";
import { runReflection } from "../src/memory/reflect.js";
import type { McpToolAccess, SchemaCollection, SchemaContext } from "../src/types.js";
import { fakeMemory, openPayload, pluginOptions } from "./harness.js";

type Doc = Record<string, any>;

const admin: any = { id: 1, role: "admin", collection: "users" };
const editor: any = { id: 2, role: "editor", team: "north", collection: "users" };
const isAdmin = ({ req }: any) => req.user?.role === "admin";
const anyone = () => true;

const text = (name: string, access?: Doc) => ({
  name,
  type: "text",
  ...(access ? { access } : {}),
});

// Each collection has one kind of rule, so a test names the rule it is about.
const collections: Doc[] = [
  { slug: "open-notes", access: {}, fields: [text("title")] },
  {
    slug: "locked-notes",
    access: { read: anyone, create: isAdmin, update: isAdmin },
    fields: [text("title")],
  },
  { slug: "secret-notes", access: { read: isAdmin }, fields: [text("title")] },
  {
    slug: "team-notes",
    access: {
      read: ({ req }: any) => isAdmin({ req }) || { team: { equals: req.user.team } },
      create: anyone,
      update: ({ req }: any) => isAdmin({ req }) || { owner: { equals: req.user.id } },
    },
    fields: [text("title"), text("team"), { name: "owner", type: "number" }],
  },
  {
    slug: "priced-notes",
    access: {},
    fields: [
      text("title"),
      text("rating", { update: isAdmin, create: isAdmin }),
      text("margin", { read: isAdmin, update: isAdmin }),
      {
        name: "rows",
        type: "array",
        fields: [text("label"), text("cost", { read: isAdmin }), text("code", { update: isAdmin })],
      },
    ],
  },
];

const seed = (): Record<string, Doc[]> => ({
  "open-notes": [{ id: 1, title: "Open" }],
  "locked-notes": [{ id: 1, title: "Locked" }],
  "secret-notes": [{ id: 1, title: "Secret" }],
  "team-notes": [
    { id: 1, title: "North own", team: "north", owner: 2 },
    { id: 2, title: "North other", team: "north", owner: 9 },
    { id: 3, title: "South", team: "south", owner: 2 },
  ],
  "priced-notes": [
    {
      id: 1,
      title: "Priced",
      rating: "A",
      margin: "40",
      rows: [{ id: "r1", label: "One", cost: "10", code: "X" }],
    },
  ],
});

const schema: SchemaContext = {
  globals: [],
  collections: collections.map(({ slug, fields }): SchemaCollection => ({
    slug,
    fields: fields.map(({ name, type, fields: inner }: Doc) => ({
      name,
      type,
      ...(inner ? { fields: inner.map((field: Doc) => ({ name: field.name, type: "text" })) } : {}),
    })),
    hasVersions: true,
    hasDrafts: true,
    hasAuth: false,
    timestamps: true,
  })),
};

function matches(doc: Doc, where: any): boolean {
  return Object.entries(where ?? {}).every(([key, rule]: [string, any]) =>
    key === "and"
      ? rule.every((part: any) => matches(doc, part))
      : Object.entries(rule).every(([operator, value]: [string, any]) =>
          operator === "in"
            ? value.map(String).includes(String(doc[key]))
            : String(doc[key]) === String(value)
        )
  );
}

/** The part of the Local API the access layer uses, with the read rules of Payload. */
function site(stored = seed()) {
  const configOf = (slug: string) => collections.find((entry) => entry.slug === slug)!;

  const visible = (fields: Doc[], doc: Doc, user: any): Doc =>
    Object.fromEntries(
      Object.entries(doc).flatMap(([key, value]) => {
        const field = fields.find((entry) => entry.name === key);

        if (field?.access?.read && !field.access.read({ req: { user } })) return [];

        return [
          [
            key,
            field?.type === "array"
              ? value.map((row: Doc) => visible(field.fields, row, user))
              : value,
          ],
        ];
      })
    );

  const readable = ({ collection, overrideAccess, user, where }: any): Doc[] => {
    const { access, fields } = configOf(collection);
    const rule = overrideAccess ? true : (access.read?.({ req: { user } }) ?? !!user);

    if (!rule) return [];

    return stored[collection]
      .filter((doc) => (rule === true || matches(doc, rule)) && matches(doc, where))
      .map((doc) => structuredClone(overrideAccess ? doc : visible(fields, doc, user)));
  };

  const base = openPayload(schema);
  const payload = {
    ...base,
    config: { ...base.config, collections },
    find: vi.fn(async ({ limit = 10, page = 1, ...args }: any) => {
      const docs = readable(args);

      return {
        docs: docs.slice((page - 1) * limit, page * limit),
        totalDocs: docs.length,
        totalPages: Math.max(1, Math.ceil(docs.length / limit)),
        page,
      };
    }),
    findByID: vi.fn(
      async ({ id, ...args }: any) =>
        readable({ ...args, where: { id: { equals: id } } })[0] ?? null
    ),
    count: vi.fn(async (args: any) => ({ totalDocs: readable(args).length })),
  };

  return { payload, stored };
}

const params = (...names: string[]) => ({
  jsonSchema: { type: "object", properties: Object.fromEntries(names.map((name) => [name, {}])) },
});

const reply = (value: string) => ({ content: [{ type: "text", text: value }] });

/** The MCP tools of a key that may do everything, with the answers of the Payload MCP plugin. */
function keyTools(stored: Record<string, Doc[]>): Record<string, any> {
  const tools: Record<string, any> = {};

  for (const { slug, fields } of collections) {
    const name = slug.replace(/(^|-)(\w)/gu, (_all: string, _dash: string, char: string) =>
      char.toUpperCase()
    );
    const names = fields.map((field: Doc) => field.name);

    tools[`find${name}`] = {
      inputSchema: params("id", "where", "limit", "page", "sort", "draft", "depth", "locale"),
      execute: vi.fn(async ({ id, where, limit = 10 }: any) => {
        if (id !== undefined)
          return reply(
            `Resource from collection "${slug}":\n${JSON.stringify(stored[slug].find((doc) => String(doc.id) === String(id)))}`
          );
        const docs = stored[slug].filter((doc) => matches(doc, where ? JSON.parse(where) : {}));

        return reply(
          `Collection: "${slug}"\nTotal: ${docs.length} documents\nPage: 1 of 1\n${docs
            .slice(0, limit)
            .map((doc) => `\n\`\`\`json\n${JSON.stringify(doc)}\n\`\`\``)
            .join("")}`
        );
      }),
    };
    tools[`update${name}`] = {
      inputSchema: params("id", "draft", "locale", ...names),
      execute: vi.fn(async ({ id, draft: _draft, ...data }: any) => {
        const doc = stored[slug].find((entry) => String(entry.id) === String(id))!;

        Object.assign(doc, data);

        return reply(`Document updated\n\`\`\`json\n${JSON.stringify(doc)}\n\`\`\``);
      }),
    };
    tools[`create${name}`] = {
      inputSchema: params("draft", "locale", ...names),
      execute: vi.fn(async ({ draft: _draft, ...data }: any) => {
        const doc = { id: 100, ...data };

        stored[slug].push(doc);

        return reply(`Resource created\n\`\`\`json\n${JSON.stringify(doc)}\n\`\`\``);
      }),
    };
  }

  tools.purgeCache = { inputSchema: params(), execute: vi.fn(async () => reply("purged")) };

  return tools;
}

const call: any = { toolCallId: "call-1", messages: [] };

async function chatOf(user: any, mcpToolAccess?: McpToolAccess, mcpOnly = true) {
  const { payload, stored } = site();
  const raw = keyTools(stored);
  const access = await loadUserAccess({ payload: payload as any, user, schema });
  const guarded = await guardMcpTools(raw, access, siteToolRule(mcpToolAccess, { user } as any));
  const approvals = createTurnApprovals();
  const tools: Record<string, any> = toolsIndex.createTools(
    guarded,
    access.schema,
    pluginOptions({ mcpOnly }),
    { payload: payload as any, user, access, approvals }
  );

  return { access, approvals, guarded, payload, raw, stored, tools };
}

const update = (
  chat: Awaited<ReturnType<typeof chatOf>>,
  collection: string,
  id: number,
  data: Doc
) => chat.tools.updateDocument.execute({ collection, id, data }, call);

beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => undefined);
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

describe("a collection the person may not update", () => {
  it("is updated for an admin and refused for an editor, with the same key", async () => {
    const asAdmin = await chatOf(admin);
    const asEditor = await chatOf(editor);

    await update(asAdmin, "locked-notes", 1, { title: "Changed" });
    const refused = await update(asEditor, "locked-notes", 1, { title: "Changed" });

    expect(asAdmin.stored["locked-notes"][0].title).toBe("Changed");
    expect(asEditor.stored["locked-notes"][0].title).toBe("Locked");
    expect(asEditor.raw.updateLockedNotes.execute).not.toHaveBeenCalled();
    expect(refused.error).toContain('may not update collection "locked-notes"');
    expect(refused.error).toContain("They may update: open-notes, team-notes, priced-notes");
  });

  it("is refused by every write tool, and no card asks the person about it", async () => {
    const { approvals, raw, stored, tools } = await chatOf(editor);
    const target = { collection: "locked-notes", id: 1 };
    const calls: [string, Doc][] = [
      ["editContent", { ...target, instruction: "Change the title" }],
      ["findReplaceContent", { collection: "locked-notes", find: "Locked", replace: "x" }],
      ["copyBlock", { toCollection: "locked-notes", toId: 1, fromCollection: "open-notes" }],
      ["cloneDocument", { collection: "locked-notes", sourceId: 1, data: {} }],
      ["importArticle", { collection: "locked-notes", url: "https://example.com" }],
    ];

    for (const [name, input] of calls) {
      expect((await tools[name].execute(input, call)).error).toContain('"locked-notes"');
      expect(
        await decideApproval(approvals, { toolName: name, toolCallId: name, input })
      ).toBeUndefined();
    }

    expect(raw.updateLockedNotes.execute).not.toHaveBeenCalled();
    expect(stored["locked-notes"]).toEqual(seed()["locked-notes"]);
    expect(tools.createDocument.description).not.toContain("locked-notes");
  });

  it("is refused through the Local API too", async () => {
    const { tools } = await chatOf(editor, undefined, false);
    const answer = await tools.updateDocument.execute(
      { collection: "locked-notes", id: 1, data: { title: "x" } },
      call
    );

    expect(answer.error).toContain("may not update");
  });
});

describe("a collection the person may not read", () => {
  it("has no tool, and is not in the schema or in any tool text", async () => {
    const { access, guarded, tools } = await chatOf(editor);

    expect(access.schema.collections.map(({ slug }) => slug)).not.toContain("secret-notes");
    expect(Object.keys(guarded).filter((name) => /secret/iu.test(name))).toEqual([]);

    for (const [name, tool] of Object.entries(tools))
      expect(`${name} ${tool.description}`).not.toMatch(/secret/iu);
    expect(access.note).not.toContain("secret");
    expect(access.note).toContain("only the collections and globals this person may read");

    const answer = await tools.readDocument.execute({ collection: "secret-notes", id: 1 }, call);

    expect(JSON.stringify(answer)).not.toContain('"Secret"');
  });

  it("does not come back as a site tool when the agent's own list leaves it out", async () => {
    const { payload, stored } = site();
    const narrow = { ...schema, collections: schema.collections.slice(0, 1) };
    const access = await loadUserAccess({ payload: payload as any, user: editor, schema: narrow });
    const guarded = await guardMcpTools(keyTools(stored), access, async () => true);

    expect(guarded.findSecretNotes).toBeUndefined();
    expect(guarded.updateLockedNotes).toBeUndefined();
    expect(guarded.findLockedNotes).toBeDefined();
  });
});

describe("the model of a chat turn", () => {
  async function promptFor(user: any) {
    const { payload, stored } = site();

    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(mcpClient, "getMcpTools").mockResolvedValue(keyTools(stored) as any);
    const prompt = vi.spyOn(systemPrompt, "buildSystemPrompt");
    const memory = fakeMemory();
    const shared = { userId: "__shared__", body: "collections: secret-notes" };

    memory.assembleContext = async () => ({
      temporalView: [],
      backgroundReports: [],
      ltmIdentity: { ...shared },
      ltmBehavior: null,
    });
    memory.getSystemPromptAdditions = (context: any) => context.ltmIdentity?.body ?? "";
    await runAgent({
      messages: [{ id: "m", role: "user", parts: [{ type: "text", text: "hi" }] }],
      payload: payload as any,
      user,
      schema,
      options: pluginOptions(),
      memory: {
        ...memory,
        conversations: {
          ...memory.conversations,
          findOrCreate: async () => ({ userId: String(user.id) }),
        },
      },
      conversationId: "c-1",
    });
    const { stable, volatile } = prompt.mock.results.at(-1)!.value;

    return `${stable}\n${volatile}`;
  }

  it("gets the closed collection for an admin only, also through the shared memory", async () => {
    expect(await promptFor(admin)).toContain("secret-notes");
    const editorPrompt = await promptFor(editor);

    expect(editorPrompt).not.toContain("secret-notes");
    expect(editorPrompt).toContain("- May not update: locked-notes");
    expect(editorPrompt).toContain("by the CMS role of the person in this chat");
  });

  it("gets no word about limits for a person without limits", async () => {
    expect((await chatOf(admin)).access.note).toBe("");
    const adminPrompt = await promptFor(admin);

    expect(adminPrompt).not.toContain("What This Person May Do");
    expect(adminPrompt).toContain("the same for every person in this chat");
  });
});

describe("a rule for some documents", () => {
  it("lists and counts the documents that the person may read", async () => {
    const { guarded } = await chatOf(editor);
    const found = parseMcpFind(await guarded.findTeamNotes.execute({}, call));

    expect(found.docs.map((doc) => doc.id)).toEqual([1, 2]);
    expect(found.totalDocs).toBe(2);
    expect(mcpText(await guarded.findTeamNotes.execute({ id: 3 }, call))).toMatch(/not found/u);
  });

  it("keeps the page of the person when the key sees other documents before it", async () => {
    const { guarded } = await chatOf(editor);
    const found = parseMcpFind(await guarded.findTeamNotes.execute({ limit: 1, page: 2 }, call));

    expect(found.docs.map((doc) => doc.id)).toEqual([2]);
    expect(found).toMatchObject({ page: 2, totalPages: 2 });
  });

  it("filters the answer of a tool that takes no `where`", async () => {
    const { access, raw } = await chatOf(editor);

    raw.findTeamNotes.inputSchema = params("limit");
    const guarded = await guardMcpTools(raw, access, async () => true);
    const found = parseMcpFind(await guarded.findTeamNotes.execute({}, call));

    expect(found.docs.map((doc) => doc.id)).toEqual([1, 2]);
  });

  it("updates only a document that matches", async () => {
    const chat = await chatOf(editor);

    await update(chat, "team-notes", 1, { title: "Mine" });
    const refused = await update(chat, "team-notes", 2, { title: "Mine" });

    expect(chat.stored["team-notes"].map(({ title }) => title)).toEqual([
      "Mine",
      "North other",
      "South",
    ]);
    expect(refused.error).toContain('document "2"');
  });

  it("takes no update by `where`", async () => {
    const { guarded, raw } = await chatOf(editor);
    const answer = await guarded.updateTeamNotes.execute({ where: "{}", title: "x" }, call);

    expect(mcpText(answer)).toContain("Send its `id`");
    expect(raw.updateTeamNotes.execute).not.toHaveBeenCalled();
  });
});

describe("a rule for a field", () => {
  it("hides the value, also in a row, in the list and in the answer to a write", async () => {
    const { guarded } = await chatOf(editor);
    const answers = [
      await guarded.findPricedNotes.execute({ id: 1 }, call),
      await guarded.findPricedNotes.execute({}, call),
      await guarded.updatePricedNotes.execute({ id: 1, title: "New" }, call),
    ];

    for (const answer of answers) {
      expect(mcpText(answer)).toContain('"label":"One"');
      expect(mcpText(answer)).not.toMatch(/margin|cost/u);
    }
  });

  it("refuses a change of the field by name and takes the other fields", async () => {
    const chat = await chatOf(editor);
    const refused = await update(chat, "priced-notes", 1, { title: "New", rating: "B" });

    expect(mcpText(refused)).toContain('may not set "rating"');
    expect(chat.stored["priced-notes"][0]).toMatchObject({ title: "Priced", rating: "A" });
    await update(chat, "priced-notes", 1, { title: "New", rating: "A" });
    expect(chat.stored["priced-notes"][0].title).toBe("New");
  });

  it("keeps the hidden value of a row that the person writes without it", async () => {
    const { guarded, stored } = await chatOf(editor);
    const rows = [{ id: "r1", label: "Two", code: "X" }];
    const input = { id: 1, rows };

    await guarded.updatePricedNotes.execute(input, call);
    expect(stored["priced-notes"][0].rows).toEqual([
      { id: "r1", label: "Two", cost: "10", code: "X" },
    ]);
    expect(input.rows).toEqual([{ id: "r1", label: "Two", code: "X" }]);
    const refused = await guarded.updatePricedNotes.execute(
      { id: 1, rows: [{ id: "r1", label: "Two", code: "Y" }] },
      call
    );

    expect(mcpText(refused)).toContain('"rows.code"');
  });

  it("refuses the field in a new document", async () => {
    const { guarded, raw } = await chatOf(editor);
    const refused = await guarded.createPricedNotes.execute({ title: "a", rating: "A" }, call);

    expect(mcpText(refused)).toContain('"rating"');
    expect(raw.createPricedNotes.execute).not.toHaveBeenCalled();
  });
});

describe("rules that fail", () => {
  it("closes a collection that the config does not have", async () => {
    const { payload } = site();
    const ghost = { ...schema.collections[0], slug: "ghost" };
    const access = await loadUserAccess({
      payload: payload as any,
      user: admin,
      schema: { globals: [], collections: [ghost] },
    });

    expect(access.schema.collections).toEqual([]);
    expect(await access.writeRefusal("update", { collection: "ghost" }, { id: 1 })).toContain(
      "Nothing was written"
    );
  });

  it("asks a rule that needs the data again with the data, and refuses when it throws", async () => {
    const { payload } = site();
    const rule = ({ data }: any) => data.title !== "bad";
    const config = {
      ...payload.config,
      collections: [{ slug: "open-notes", access: { update: rule }, fields: [text("title")] }],
    };
    const access = await loadUserAccess({
      payload: { ...payload, config } as any,
      user: editor,
      schema,
    });
    const target = { collection: "open-notes" };
    const refusalOf = (data?: Doc) => access.writeRefusal("update", target, { id: 1, data });

    expect(access.allows("update", target)).toBe(true);
    expect(await refusalOf()).toBeNull();
    expect(await refusalOf({ title: "good" })).toBeNull();
    expect(await refusalOf({ title: "bad" })).toContain("may not update");
  });
});

describe("the other tools of the MCP endpoint", () => {
  it("are open by default and follow mcpToolAccess when the site sets it", async () => {
    const rule: McpToolAccess = ({ req, toolName }) =>
      toolName !== "purgeCache" || (req.user as any)?.role === "admin";

    expect((await chatOf(editor)).tools.purgeCache).toBeDefined();
    expect((await chatOf(admin, rule)).tools.purgeCache).toBeDefined();
    expect((await chatOf(editor, rule)).tools.purgeCache).toBeUndefined();
  });

  it("are closed when the function throws", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { tools } = await chatOf(admin, () => {
      throw new Error("no session store");
    });

    expect(tools.purgeCache).toBeUndefined();
    expect(tools.updateDocument).toBeDefined();
  });
});

describe("a person without limits", () => {
  it("gets the answers of the MCP tools as they are, with no read before them", async () => {
    const { guarded, payload, raw } = await chatOf(admin);
    const input = { limit: 5 };

    expect(await guarded.findLockedNotes.execute(input, call)).toEqual(
      await raw.findLockedNotes.execute(input, call)
    );
    expect(raw.findLockedNotes.execute).toHaveBeenCalledWith(input, call);
    expect(payload.find).not.toHaveBeenCalled();
  });
});

describe("shared memory", () => {
  it("is not searched for a person who reads a part of the site", async () => {
    const searchWithShared = vi.fn(async () => [
      { path: "/content-map", title: "Map", userId: "__shared__", body: "secret-notes" },
    ]);
    const memory: any = {
      temporal: { searchAllMessages: async () => [] },
      ltm: { searchWithShared },
    };

    expect(
      await runReflection("notes", { userId: "2", hidesShared: true }, memory, {} as any)
    ).toContain("No relevant memories");
  });
});
