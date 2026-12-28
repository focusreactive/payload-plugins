// A real Payload on a real Postgres, behind a real HTTP server: the chat endpoint, the MCP endpoint
// and the access rules are the ones of a site. Only the model is scripted.
import { AsyncLocalStorage } from "node:async_hooks";
import http from "node:http";
import { setTimeout as sleep } from "node:timers/promises";
import type { AddressInfo } from "node:net";
import pg from "pg";
import { buildConfig, getPayload, handleEndpoints } from "payload";
import type { AuthStrategy, Payload } from "payload";
import { postgresAdapter } from "@payloadcms/db-postgres";
import { lexicalEditor } from "@payloadcms/richtext-lexical";
import { mcpPlugin } from "@payloadcms/plugin-mcp";
import { MockLanguageModelV3, simulateReadableStream } from "ai/test";
import { contentAgentPlugin, withContentAgent } from "../../src/index.js";
import type { ContentAgentPluginOptions } from "../../src/types.js";
import { sharedRuntimeOf } from "../../src/plugin/shared.js";
import { Users, collections, globals } from "./schema.js";

export const ADMIN_URL = process.env.CA_TEST_DATABASE_URL;

type Data = Record<string, any>;
type ToolCall = [toolName: string, input: unknown];

export interface Person {
  id: number;
  role: string;
  user: Data;
  headers: Record<string, string>;
}

export interface Turn {
  status: number;
  /** The whole stream that the browser gets. */
  out: string;
  /** What the model got in its first call: the prompt and the tools. */
  sent: string;
  tools: string[];
  /** The answers of the tool calls, in the order of the calls. */
  results: any[];
}

const eventsOf = (stream: string): any[] =>
  stream
    .split("\n")
    .filter((line) => line.startsWith("data: {"))
    .map((line) => JSON.parse(line.slice("data: ".length)));

const resultsOf = (stream: string): any[] =>
  eventsOf(stream)
    .filter(({ type }) => type === "tool-output-available" || type === "tool-output-error")
    .map(({ output, errorText }) => output ?? { errorText });

export interface SiteOptions {
  /**
   * How the site adds the MCP plugin. The default "wrapped" passes the options through
   * `withContentAgent`, "plain" does not, and "old" is a version that shows no options. "replaced"
   * is such a version, with an own `overrideAuth` on the result of `withContentAgent`.
   */
  setup?: "wrapped" | "plain" | "old" | "replaced";
  /** What a proxy in front of the site does with the headers of a request. */
  proxy?: (headers: http.IncomingHttpHeaders) => void;
  /** A login strategy of the site, next to the one of Payload. */
  strategy?: AuthStrategy;
  plugin?: Partial<ContentAgentPluginOptions>;
  mcpTools?: unknown[];
}

const currentRequest = new AsyncLocalStorage<Headers>();

/** The headers of the current request, as a framework gives them to a login library. */
export const frameworkHeaders = (): Headers => currentRequest.getStore() ?? new Headers();

// Payload pushes one schema to one database per process, and each test site has its own database.
process.env.PAYLOAD_FORCE_DRIZZLE_PUSH = "true";

export const KEY = "test-key-0000-0000";
const PASSWORD = "test-password-1";

const usage = {
  inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 1, text: 1, reasoning: 0 },
};

const callPart = ([toolName, input]: ToolCall, id: number) => ({
  type: "tool-call" as const,
  toolCallId: `call_${id}`,
  toolName,
  input: JSON.stringify(input),
});

interface ChatOptions {
  inner?: ToolCall[];
  conversationId?: string;
  message?: string;
  headers?: Record<string, string>;
}

interface Script {
  turn: ToolCall[];
  inner: ToolCall[];
  prompts: any[];
}

const markOf = (turn: number) => `(turn ${turn})`;

/**
 * The main model takes `turn`, one call per step; the sub-agents take `inner`. The message of the
 * person names its script, so several people can chat at the same time.
 */
function scriptedModel() {
  const scripts: Script[] = [];
  let count = 0;

  const scriptOf = (options: { prompt: unknown }): Script => {
    const prompt = JSON.stringify(options.prompt);

    return scripts.find((_script, turn) => prompt.includes(markOf(turn)))!;
  };

  const model = new MockLanguageModelV3({
    doStream: async (options: any) => {
      const script = scriptOf(options);

      script.prompts.push(options);
      const next = script.turn.shift();
      const chunks = next
        ? [
            callPart(next, (count += 1)),
            { type: "finish", finishReason: { unified: "tool-calls", raw: "" }, usage },
          ]
        : [
            { type: "text-start", id: "1" },
            { type: "text-delta", id: "1", delta: "ok" },
            { type: "text-end", id: "1" },
            { type: "finish", finishReason: { unified: "stop", raw: "" }, usage },
          ];

      return { stream: simulateReadableStream({ chunks: chunks as never }) };
    },
    doGenerate: async (options: any) => {
      const next = scriptOf(options)?.inner.shift();

      return {
        content: next ? [callPart(next, (count += 1))] : [{ type: "text", text: "{}" }],
        finishReason: next ? { unified: "tool-calls", raw: "" } : { unified: "stop", raw: "" },
        usage,
        warnings: [],
      } as never;
    },
  });

  const add = (script: Script) => markOf(scripts.push(script) - 1);

  return { add, model };
}

const camel = (slug: string) => slug.replace(/-(.)/gu, (_all, char: string) => char.toUpperCase());

async function freshDatabase() {
  const name = `ca_site_${process.pid}_${Date.now()}`;
  const admin = new pg.Client({ connectionString: ADMIN_URL });

  await admin.connect();
  await admin.query(`CREATE DATABASE ${name}`);
  const url = new URL(ADMIN_URL!);

  url.pathname = `/${name}`;

  return {
    url: url.toString(),
    drop: async () => {
      // A closed connection leaves the server a moment later. A forced drop before that is an
      // error in the client.
      for (let tries = 0; tries < 50; tries += 1) {
        const open = "SELECT 1 FROM pg_stat_activity WHERE datname = $1";

        if (!(await admin.query(open, [name])).rowCount) break;
        await sleep(100);
      }

      await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
      await admin.end();
    },
  };
}

async function listen(handler: http.RequestListener) {
  const server = http.createServer(handler);

  await new Promise<void>((resolve) => {
    server.listen(0, resolve);
  });

  return { server, url: `http://localhost:${(server.address() as AddressInfo).port}` };
}

let sites = 0;

export async function startSite({
  setup = "wrapped",
  proxy,
  strategy,
  plugin = {},
  mcpTools = [],
}: SiteOptions = {}) {
  const database = await freshDatabase();
  const { add: addScript, model } = scriptedModel();
  const built: { config?: ReturnType<typeof buildConfig> } = {};
  const { server, url } = await listen(async (incoming, outgoing) => {
    const parts: Buffer[] = [];

    for await (const part of incoming) parts.push(part as Buffer);
    proxy?.(incoming.headers);
    const headers = new Headers(incoming.headers as Record<string, string>);
    const response = await currentRequest.run(headers, () =>
      handleEndpoints({
        config: built.config!,
        payloadInstanceCacheKey: url,
        request: new Request(`${url}${incoming.url}`, {
          method: incoming.method,
          headers,
          ...(parts.length ? { body: Buffer.concat(parts) } : {}),
        }),
      })
    );

    outgoing.writeHead(response.status, Object.fromEntries(response.headers));
    if (response.body)
      for await (const part of response.body as unknown as AsyncIterable<Buffer>)
        outgoing.write(part);
    outgoing.end();
  });
  const mcpOptions = {
    collections: Object.fromEntries(
      [...collections, Users].map(({ slug }) => [slug, { enabled: true }])
    ),
    globals: Object.fromEntries(globals.map(({ slug }) => [slug, { enabled: true }])),
    mcp: { tools: mcpTools },
  } as Parameters<typeof mcpPlugin>[0];

  const wrappedOptions = {
    ...withContentAgent(mcpOptions),
    ...(setup === "replaced" ? { overrideAuth: (_req: unknown, own: () => unknown) => own() } : {}),
  } as typeof mcpOptions;
  const ownPlugin = mcpPlugin(
    setup === "wrapped" || setup === "replaced" ? wrappedOptions : mcpOptions
  );

  const config = buildConfig({
    secret: "test-secret",
    serverURL: url,
    editor: lexicalEditor(),
    db: postgresAdapter({ pool: { connectionString: database.url }, push: true }),
    admin: { user: Users.slug },
    collections: [
      strategy ? { ...Users, auth: { strategies: [strategy] } } : Users,
      ...collections,
    ],
    globals,
    localization: { locales: ["en", "es"], defaultLocale: "en", fallback: true },
    logger: { options: { level: "silent" } },
    typescript: { autoGenerate: false },
    telemetry: false,
    plugins: [
      setup === "old" || setup === "replaced" ? (site) => ownPlugin(site) : ownPlugin,
      contentAgentPlugin({
        model,
        mcpApiKey: KEY,
        memoryDatabaseUrl: database.url,
        ...plugin,
      }),
    ],
  });

  built.config = config;
  const payload: Payload = await getPayload({ config, key: url });
  // The slugs of the test site are not in the generated types.
  const local = payload as any;
  let people = 0;

  // The chat counts requests by the id of the person, also across the sites of one test file.
  await payload.db.drizzle.execute(
    `ALTER SEQUENCE users_id_seq RESTART WITH ${(sites += 1) * 100}`
  );

  /** A new user each time: the chat limits the requests of one person per minute. */
  async function person(role: "admin" | "editor", team = "north"): Promise<Person> {
    const email = `${role}${(people += 1)}@example.com`;
    const { id } = await local.create({
      collection: "users",
      data: { email, password: PASSWORD, role, team },
    });
    const { token } = await local.login({
      collection: "users",
      data: { email, password: PASSWORD },
    });

    const user = { ...(await local.findByID({ collection: "users", id })), collection: "users" };

    return { id, role, user, headers: { Authorization: `JWT ${token}` } };
  }

  const post = (who: Person, path: string, input: unknown) =>
    fetch(`${url}/api${path}`, {
      method: "POST",
      headers: { ...who.headers, "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });

  const keyOwner = await person("admin");
  const all = { find: true, create: true, update: true, delete: true };

  await local.create({
    collection: "payload-mcp-api-keys",
    data: {
      user: keyOwner.id,
      label: "chat",
      enableAPIKey: true,
      apiKey: KEY,
      ...Object.fromEntries([...collections, Users].map(({ slug }) => [camel(slug), all])),
      ...Object.fromEntries(globals.map(({ slug }) => [camel(slug), { find: true, update: true }])),
      "payload-mcp-tool": Object.fromEntries(
        (mcpTools as Array<{ name: string }>).map(({ name }) => [camel(name), true])
      ),
    },
  });

  const ask = (words: string) => ({
    id: "m1",
    role: "user",
    parts: [{ type: "text", text: words }],
  });

  /** One call that the chat asks about first. The person confirms the card. */
  async function confirm(who: Person, call: ToolCall, conversationId?: string) {
    const words = `go ${addScript({ turn: [call], inner: [], prompts: [] })}`;
    const send = async (messages: unknown[]) =>
      (await post(who, "/content-agent/chat", { conversationId, messages })).text();
    const asked = await send([ask(words)]);
    const request = eventsOf(asked).find(({ type }) => type === "tool-approval-request");

    if (!request) throw new Error(`The chat did not ask: ${asked}`);
    const { approvalId, signature, toolCallId } = request;
    const [toolName, input] = call;
    const confirmed = {
      type: `tool-${toolName}`,
      toolCallId,
      state: "approval-responded",
      input,
      approval: { id: approvalId, signature, approved: true },
    };
    const out = await send([
      ask(words),
      { id: "a1", role: "assistant", parts: [{ type: "step-start" }, confirmed] },
    ]);

    return { out, results: resultsOf(out) };
  }

  /** One chat request of the person. The model makes these tool calls, one after another. */
  async function chat(
    who: Person,
    calls: ToolCall[],
    { inner = [], conversationId, message = "go", headers = {} }: ChatOptions = {}
  ): Promise<Turn> {
    const script: Script = { turn: [...calls], inner: [...inner], prompts: [] };
    const words = `${message} ${addScript(script)}`;
    const response = await post(
      { ...who, headers: { ...who.headers, ...headers } },
      "/content-agent/chat",
      {
        conversationId,
        messages: [ask(words)],
      }
    );
    const out = await response.text();
    const [first] = script.prompts;

    return {
      status: response.status,
      out,
      sent: JSON.stringify(first?.prompt ?? "") + JSON.stringify(first?.tools ?? ""),
      results: resultsOf(out),
      tools: (first?.tools ?? []).map(({ name }: { name: string }) => name),
    };
  }

  return {
    url,
    payload: local,
    keyOwner,
    person,
    post,
    chat,
    confirm,
    get: async (who: Person, path: string) =>
      (await fetch(`${url}/api${path}`, { headers: who.headers })).text(),
    /** An edit through the content editor, which sends whole groups and block lists. */
    edit: (who: Person, target: Data, values: Record<string, unknown>, options: ChatOptions = {}) =>
      chat(who, [["editContent", { ...target, instruction: "change it" }]], {
        ...options,
        inner: [
          ["setValues", { edits: Object.entries(values).map(([ref, value]) => ({ ref, value })) }],
          ["finishEdit", { summary: "done" }],
        ],
      }),
    add: (collection: string, data: Data) =>
      local.create({ collection, data: { _status: "published", ...data }, user: keyOwner.user }),
    /** The newest draft with every field. */
    stored: (collection: string, id: unknown, locale?: string) =>
      local.findByID({ collection, id, draft: true, depth: 0, locale, showHiddenFields: true }),
    storedGlobal: (slug: string) => local.findGlobal({ slug, draft: true, depth: 0 }),
    memory: async () => (await sharedRuntimeOf(payload.config)!.getMemory())!,
    async close() {
      server.closeAllConnections();
      server.close();
      await (await sharedRuntimeOf(payload.config)?.getMemory())?.db.end();
      // The adapter keeps one client for itself, so the end of the pool would wait for it.
      await Promise.all(local.db.pool._clients.map((client: pg.Client) => client.end()));
      await payload.destroy();
      await database.drop();
    },
  };
}

export type Site = Awaited<ReturnType<typeof startSite>>;
