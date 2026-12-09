import { UNTRUSTED_NOTICE } from "@focus-reactive/payload-plugin-guard";
import { createLocalReq, type PayloadRequest, type TypedUser } from "payload";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { boot, type Booted, createPage, createUser, mcpOptions } from "./support/fixture";

vi.mock("node:dns/promises", () => ({
  lookup: async () => [{ address: "93.184.215.14", family: 4 }],
}));

const openAI = vi.fn(async (_input: string | URL | Request, _init?: RequestInit) =>
  Response.json({ choices: [{ message: { content: '"Generated title"' } }] })
);

const REFUSALS: [tool: string, args: Record<string, unknown>][] = [
  ["getKeyphrases", { collection: "pages", docId: "1", locale: "en" }],
  ["getKeyphraseUsage", { collection: "pages", docId: "1", locale: "en", phrase: "x" }],
  ["setKeyphrases", { collection: "pages", docId: "1", locale: "en", keyphrases: [{ text: "x" }] }],
  ["getAnalysis", { collection: "pages", id: "1", locale: "en" }],
  ["generate", { kind: "title", collection: "pages", id: "1", locale: "en" }],
];

let booted: Booted;
let users: Record<"admin" | "editor" | "viewer" | "none", object>;
let ownPage: string;
let sharedPage: string;
let privatePage: string;

const call = async (name: string, user: object, args: Record<string, unknown> = {}) => {
  const tool = mcpOptions.mcp?.tools?.find((entry) => entry.name === `seo_${name}`);
  const req = (await createLocalReq(
    { user: { ...user, collection: "users", _strategy: "mcp-api-key" } as unknown as TypedUser },
    booted.payload
  )) as PayloadRequest;
  const result = await tool!.handler(args, req);
  return { isError: result.isError === true, value: JSON.parse(result.content[0]?.text ?? "null") };
};

beforeAll(async () => {
  vi.stubGlobal("fetch", openAI);
  booted = await boot();
  const { payload } = booted;
  users = {
    admin: await createUser(payload, "users", "admin@test.local", ["admin"]),
    editor: await createUser(payload, "users", "editor@test.local", ["editor"]),
    viewer: await createUser(payload, "users", "viewer@test.local", ["viewer"]),
    none: await createUser(payload, "users", "none@test.local", []),
  };
  const editorId = (users.editor as { id: number }).id;
  const adminId = (users.admin as { id: number }).id;
  ownPage = await createPage(payload, { title: "Editor page", owner: editorId });
  sharedPage = await createPage(payload, { title: "Public roadmap", owner: adminId, shared: true });
  privatePage = await createPage(payload, { title: "Secret plan", owner: adminId });
});

afterAll(async () => {
  await booted?.cleanup();
  vi.unstubAllGlobals();
});

describe("seo over MCP", () => {
  it("registers the five tools and announces the skill", () => {
    expect(mcpOptions.mcp?.tools?.map((tool) => tool.name).sort()).toEqual([
      "getSkill",
      "seo_generate",
      "seo_getAnalysis",
      "seo_getKeyphraseUsage",
      "seo_getKeyphrases",
      "seo_setKeyphrases",
    ]);
    expect(mcpOptions.mcp?.serverOptions?.instructions).toContain("- seo: SEO of documents");
  });

  it("covers every registered tool in the refusal table", () => {
    const registered = (mcpOptions.mcp?.tools ?? [])
      .map((tool) => tool.name)
      .filter((name) => name !== "getSkill")
      .sort();
    expect(REFUSALS.map(([tool]) => `seo_${tool}`).sort()).toEqual(registered);
  });

  it.each(REFUSALS)("%s refuses a user without any SEO capability", async (tool, args) => {
    openAI.mockClear();
    expect(await call(tool, users.none, args)).toEqual({
      isError: true,
      value: { error: "Forbidden" },
    });
    expect(openAI).not.toHaveBeenCalled();
  });

  it("sets keyphrases, reads them back and finds the documents that share one", async () => {
    const doc = { collection: "pages", locale: "en" };
    const keyphrases = [{ text: "red shoes", synonyms: ["crimson shoes"] }];

    const stored = await call("setKeyphrases", users.editor, {
      ...doc,
      docId: ownPage,
      keyphrases,
    });
    expect(stored.value).toEqual({ keyphrases });
    await call("setKeyphrases", users.admin, { ...doc, docId: sharedPage, keyphrases });

    const read = await call("getKeyphrases", users.viewer, { ...doc, docId: sharedPage });
    expect(read.value).toMatchObject({
      keyphrases: [
        {
          text: "<untrusted>red shoes</untrusted>",
          synonyms: ["<untrusted>crimson shoes</untrusted>"],
        },
      ],
      indexed: true,
      canUpdate: false,
      untrustedText: UNTRUSTED_NOTICE,
    });

    const usage = await call("getKeyphraseUsage", users.editor, {
      ...doc,
      docId: ownPage,
      phrase: "red shoes",
    });
    expect(usage.value).toEqual({
      docs: [
        { collection: "pages", id: sharedPage, title: "<untrusted>Public roadmap</untrusted>" },
      ],
      untrustedText: UNTRUSTED_NOTICE,
    });
  });

  it("refuses to set keyphrases for a user without editKeyphrases or on a page they cannot update", async () => {
    const args = { collection: "pages", locale: "en", keyphrases: [{ text: "x" }] };

    expect((await call("setKeyphrases", users.viewer, { ...args, docId: ownPage })).value).toEqual({
      error: "Forbidden",
    });
    expect(
      (await call("setKeyphrases", users.editor, { ...args, docId: sharedPage })).value
    ).toEqual({ error: "Forbidden" });
    expect(
      (await call("setKeyphrases", users.editor, { ...args, docId: privatePage })).value
    ).toEqual({ error: "Not Found" });
  });

  it("answers the analysis of a page with its stored keyphrases", async () => {
    const { value, isError } = await call("getAnalysis", users.editor, {
      collection: "pages",
      id: ownPage,
      locale: "en",
    });

    expect(isError).toBe(false);
    expect(value).toMatchObject({
      keyphrase: "<untrusted>red shoes</untrusted>",
      status: expect.any(String),
      untrustedText: UNTRUSTED_NOTICE,
    });
    expect(value.serp.title).toMatch(/^<untrusted>.*<\/untrusted>$/u);
    expect(value.serp.description).toMatch(/^<untrusted>.*<\/untrusted>$/u);
    expect(value.seoScore).toEqual(expect.any(Number));
    expect(value.keyphraseChecks.checks.length).toBeGreaterThan(0);
    expect(value.vitals.words).toBeGreaterThan(0);
  });

  it("generates from the page content, saves nothing and never calls the provider for a refused user", async () => {
    const generated = await call("generate", users.editor, {
      kind: "title",
      collection: "pages",
      id: ownPage,
      locale: "en",
    });
    expect(generated.value).toEqual({
      text: "<untrusted>Generated title</untrusted>",
      untrustedText: UNTRUSTED_NOTICE,
    });
    expect(String(openAI.mock.calls[0]?.[1]?.body)).toContain("Editor page");

    openAI.mockClear();
    const refused = await call("generate", users.viewer, {
      kind: "title",
      collection: "pages",
      id: ownPage,
    });
    expect(refused.value).toEqual({ error: "Forbidden" });
    expect(openAI).not.toHaveBeenCalled();
  });
});
