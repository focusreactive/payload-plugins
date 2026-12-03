import {
  GRAPHQL_POST,
  REST_DELETE,
  REST_GET,
  REST_PATCH,
  REST_POST,
  REST_PUT,
} from "@payloadcms/next/routes";
import {
  createLocalReq,
  executeAuthStrategies,
  formatNames,
  type Payload,
  type PayloadRequest,
  type SanitizedConfig,
  toWords,
  type TypedUser,
  type Where,
} from "payload";
import { vi } from "vitest";

import { accessPolicy } from "../../access.policy";
import { bootDevAppPayload } from "../audit-log/bootAuditPayload";

export const MACHINE_SECRET = "contract-machine-secret-4f1c9a7e2b";
const PASSWORD = "contract-password-1";
const PAYLOAD_SECRET = "audit-dev-app-secret";

export type PrincipalName = "anonymous" | "foreign" | "lowest" | "editor" | "highest";
export type Method = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
export type Operation = "read" | "readVersions" | "create" | "update" | "delete";
export type Verdict = boolean | Where;
type Predicate = (args: { req: PayloadRequest }) => Verdict | Promise<Verdict>;
type Id = number | string;

export interface Principal {
  name: PrincipalName;
  headers: Record<string, string>;
  user: TypedUser | null;
}

export interface Sandbox {
  payload: Payload;
  config: SanitizedConfig;
  principals: Record<PrincipalName, Principal>;
  secrets: string[];
  cleanup: () => Promise<void>;
}

export interface Answer {
  status: number;
  body: string;
}

const HANDLERS = {
  GET: REST_GET,
  POST: REST_POST,
  PATCH: REST_PATCH,
  PUT: REST_PUT,
  DELETE: REST_DELETE,
};

export const rest = async (
  config: SanitizedConfig,
  method: Method,
  path: string,
  options: { headers?: Record<string, string>; body?: unknown; contentType?: string } = {}
): Promise<Answer> => {
  const { headers = {}, body, contentType = "application/json" } = options;
  const url = new URL(`http://localhost:4040/api${path}`);
  const slug = url.pathname.split("/").slice(2).filter(Boolean).map(decodeURIComponent);
  const request = new Request(url, {
    method,
    headers: body === undefined ? headers : { "content-type": contentType, ...headers },
    ...(body === undefined ? {} : { body: typeof body === "string" ? body : JSON.stringify(body) }),
  });
  const response = await HANDLERS[method](Promise.resolve(config))(request, {
    params: Promise.resolve({ slug }),
  });
  return { status: response.status, body: await response.text() };
};

export const graphql = async (
  config: SanitizedConfig,
  headers: Record<string, string>,
  query: string
) => {
  const response = await GRAPHQL_POST(Promise.resolve(config))(
    new Request("http://localhost:4040/api/graphql", {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify({ query }),
    })
  );
  const body = await response.text();
  return { status: response.status, body, json: JSON.parse(body) as GraphQLResult };
};

export type AdminRead = { refused: true } | { refused: false; ids: Id[] };

// The request `initReq` of @payloadcms/next builds for admin pages and server functions, and the read its list and global views make with it.
export const adminPanelRead = async (
  sandbox: Sandbox,
  scope: "collection" | "global",
  slug: string,
  principal: Principal
): Promise<AdminRead> => {
  const { payload } = sandbox;
  const headers = new Headers({ "sec-fetch-site": "same-origin", ...principal.headers });
  const { user } = await executeAuthStrategies({ canSetHeaders: false, headers, payload });
  const req = await createLocalReq({ req: { headers, host: "localhost:4040", user } }, payload);
  const read = { depth: 0, draft: true, overrideAccess: false, req, user: req.user } as const;
  try {
    if (scope === "global") {
      await payload.findGlobal({ ...read, slug: slug as never });
      return { refused: false, ids: [] };
    }
    const { docs } = await payload.find({ ...read, collection: slug as never, limit: 100 });
    return { refused: false, ids: docs.map((doc) => (doc as { id: Id }).id) };
  } catch (error) {
    if ((error as { status?: number }).status === 403) return { refused: true };
    throw error;
  }
};

export interface GraphQLResult {
  data?: Record<string, unknown> | null;
  errors?: { message: string; extensions?: { code?: string } }[];
}

const signIn = async (
  payload: Payload,
  name: PrincipalName,
  collection: "users" | "members",
  data: Record<string, unknown> = {}
) => {
  const email = `contract-${name}@dev.local`;
  const user = await payload.create({
    collection,
    data: { email, password: PASSWORD, ...data },
    overrideAccess: true,
  });
  const answer = await rest(payload.config, "POST", `/${collection}/login`, {
    body: { email, password: PASSWORD },
  });
  const { token } = JSON.parse(answer.body) as { token: string };
  const principal: Principal = {
    name,
    headers: { authorization: `JWT ${token}` },
    user: { ...user, collection } as TypedUser,
  };
  return { principal, token };
};

export const bootSandbox = async (): Promise<Sandbox> => {
  delete process.env.OPENAI_API_KEY;
  Object.assign(process.env, {
    SCHEDULED_PUBLISH_SECRET: MACHINE_SECRET,
    TRANSLATOR_DRY_RUN: "1",
    GA4_MEASUREMENT_ID: "G-CONTRACT1",
    GA4_PROPERTY_ID: "1",
    GA4_CLIENT_EMAIL: "contract@example.invalid",
    GA4_PRIVATE_KEY: "contract-not-a-key",
  });
  const { payload, cleanup } = await bootDevAppPayload();
  const foreign = await signIn(payload, "foreign", "members");
  const lowest = await signIn(payload, "lowest", "users", { roles: [] });
  const editor = await signIn(payload, "editor", "users", { roles: ["editor"] });
  const highest = await signIn(payload, "highest", "users", { roles: ["admin"] });
  return {
    payload,
    config: payload.config,
    principals: {
      anonymous: { name: "anonymous", headers: {}, user: null },
      foreign: foreign.principal,
      lowest: lowest.principal,
      editor: editor.principal,
      highest: highest.principal,
    },
    secrets: [
      PAYLOAD_SECRET,
      MACHINE_SECRET,
      PASSWORD,
      foreign.token,
      lowest.token,
      editor.token,
      highest.token,
    ],
    cleanup,
  };
};

export const policyEntry = (scope: "collections" | "globals", slug: string) =>
  (accessPolicy[scope] as Record<string, Record<string, unknown> | "payload-default">)[slug];

export interface PluginDescriptor {
  name: string;
  capabilities: string[];
  access: Record<string, unknown>;
  locked: { collections: Record<string, Operation[]>; globals: Record<string, Operation[]> };
}

export const descriptorsOf = (config: SanitizedConfig) =>
  (config.custom["@focus-reactive/payload-plugin-guard"] as { plugins: PluginDescriptor[] })
    .plugins;

export const pluginGate = (plugin: string, capability: string) =>
  (accessPolicy.plugins as Record<string, Record<string, unknown> | undefined>)[plugin]?.[
    capability
  ];

export const verdictOf = async (sandbox: Sandbox, predicate: unknown, principal: Principal) => {
  const req = await createLocalReq(principal.user ? { user: principal.user } : {}, sandbox.payload);
  return await (predicate as Predicate)({ req });
};

export interface GuardRefusal {
  plugin: string;
  kind: "panel" | "machine";
  capability?: string;
}

export const withGuardLog = async <T>(sandbox: Sandbox, run: () => Promise<T>) => {
  const warn = vi.spyOn(sandbox.payload.logger, "warn");
  try {
    const result = await run();
    const refusal = warn.mock.calls
      .map(([first]) => (first as { guard?: GuardRefusal } | undefined)?.guard)
      .find(Boolean);
    return { result, refusal };
  } finally {
    warn.mockRestore();
  }
};

export const fillParams = (path: string, id: Id) =>
  path.replace(/\/:\w+\?$/u, "").replaceAll(/:\w+/gu, String(id));

export const seedIds = async (sandbox: Sandbox) => {
  const ids: Record<string, Id[]> = {};
  for (const { slug } of sandbox.config.collections) {
    const found = await sandbox.payload.find({
      collection: slug as never,
      limit: 0,
      depth: 0,
      overrideAccess: true,
    });
    ids[slug] = found.docs.map((doc) => (doc as { id: Id }).id);
    if (ids[slug].length > 0) continue;
    const created = await sandbox.payload
      .create({ collection: slug as never, data: {} as never, overrideAccess: true })
      .catch(() => undefined);
    if (created) ids[slug] = [(created as { id: Id }).id];
  }
  return ids;
};

export const versionId = async (sandbox: Sandbox, scope: "collection" | "global", slug: string) => {
  const entities = scope === "collection" ? sandbox.config.collections : sandbox.config.globals;
  if (!entities.find((entity) => entity.slug === slug)?.versions) return undefined;
  const found =
    scope === "collection"
      ? await sandbox.payload.findVersions({
          collection: slug as never,
          limit: 1,
          overrideAccess: true,
        })
      : await sandbox.payload.findGlobalVersions({
          slug: slug as never,
          limit: 1,
          overrideAccess: true,
        });
  return (found.docs[0] as { id: Id } | undefined)?.id;
};

export const allowedIds = async (sandbox: Sandbox, slug: string, verdict: Verdict) => {
  if (verdict === false) return new Set<Id>();
  const found = await sandbox.payload.find({
    collection: slug as never,
    limit: 0,
    depth: 0,
    overrideAccess: true,
    ...(verdict === true ? {} : { where: verdict }),
  });
  return new Set(found.docs.map((doc) => (doc as { id: Id }).id));
};

export const snapshot = async (
  sandbox: Sandbox,
  scope: "collection" | "global",
  slug: string,
  where?: Where
) => {
  if (scope === "global") {
    return JSON.stringify(
      await sandbox.payload.findGlobal({ slug: slug as never, overrideAccess: true })
    );
  }
  const found = await sandbox.payload.find({
    collection: slug as never,
    limit: 0,
    depth: 0,
    overrideAccess: true,
    ...(where ? { where } : {}),
  });
  return JSON.stringify(
    found.docs.map((doc) => [(doc as { id: Id }).id, (doc as { updatedAt?: string }).updatedAt])
  );
};

export interface GraphQLOperation {
  field: string;
  type: "query" | "mutation";
  scope: "collection" | "global";
  slug: string;
  operation: Operation | "public";
  text: (ids: { id?: Id; versionId?: Id }) => string;
}

const literal = (id: Id | undefined) => JSON.stringify(id ?? 987_654_321);

const collectionOperations = (
  slug: string,
  singular: string,
  plural: string
): GraphQLOperation[] => {
  const op = (
    field: string,
    type: GraphQLOperation["type"],
    operation: GraphQLOperation["operation"],
    text: GraphQLOperation["text"]
  ) => ({ field, type, scope: "collection", slug, operation, text }) as const;
  const authOnly = (field: string, type: GraphQLOperation["type"]) =>
    op(field, type, "public", () => "");
  return [
    op(singular, "query", "read", ({ id }) => `${singular}(id: ${literal(id)}) { id }`),
    op(plural, "query", "read", () => `${plural}(limit: 100) { docs { id } }`),
    op(`count${plural}`, "query", "read", () => `count${plural} { totalDocs }`),
    op(
      `version${singular}`,
      "query",
      "readVersions",
      ({ versionId: v }) => `version${singular}(id: ${literal(v)}) { id }`
    ),
    op(
      `versions${plural}`,
      "query",
      "readVersions",
      () => `versions${plural}(limit: 100) { docs { id } }`
    ),
    op(`create${singular}`, "mutation", "create", () => `create${singular}(data: {}) { id }`),
    op(
      `update${singular}`,
      "mutation",
      "update",
      ({ id }) => `update${singular}(id: ${literal(id)}, data: {}) { id }`
    ),
    op(
      `delete${singular}`,
      "mutation",
      "delete",
      ({ id }) => `delete${singular}(id: ${literal(id)}) { id }`
    ),
    op(
      `duplicate${singular}`,
      "mutation",
      "create",
      ({ id }) => `duplicate${singular}(id: ${literal(id)}) { id }`
    ),
    op(
      `restoreVersion${singular}`,
      "mutation",
      "update",
      ({ versionId: v }) => `restoreVersion${singular}(id: ${literal(v)}) { id }`
    ),
    authOnly(`docAccess${singular}`, "query"),
    authOnly(`me${singular}`, "query"),
    authOnly(`initialized${singular}`, "query"),
    ...[
      "refreshToken",
      "logout",
      "unlock",
      "login",
      "forgotPassword",
      "resetPassword",
      "verifyEmail",
    ].map((name) => authOnly(`${name}${singular}`, "mutation")),
  ];
};

const globalOperations = (slug: string, name: string): GraphQLOperation[] => {
  const op = (
    field: string,
    type: GraphQLOperation["type"],
    operation: GraphQLOperation["operation"],
    text: GraphQLOperation["text"]
  ) => ({ field, type, scope: "global", slug, operation, text }) as const;
  return [
    op(name, "query", "read", () => `${name} { __typename }`),
    op(
      `version${name}`,
      "query",
      "readVersions",
      ({ versionId: v }) => `version${name}(id: ${literal(v)}) { id }`
    ),
    op(
      `versions${name}`,
      "query",
      "readVersions",
      () => `versions${name}(limit: 100) { docs { id } }`
    ),
    op(`update${name}`, "mutation", "update", () => `update${name}(data: {}) { __typename }`),
    op(
      `restoreVersion${name}`,
      "mutation",
      "update",
      ({ versionId: v }) => `restoreVersion${name}(id: ${literal(v)}) { __typename }`
    ),
    op(`docAccess${name}`, "query", "public", () => ""),
  ];
};

export const graphQLOperations = (config: SanitizedConfig): GraphQLOperation[] => [
  ...config.collections
    .filter((collection) => collection.graphQL !== false)
    .flatMap((collection) => {
      const custom = collection.graphQL || undefined;
      const fromSlug = formatNames(collection.slug);
      const singular = custom?.singularName
        ? toWords(custom.singularName, true)
        : fromSlug.singular;
      const plural = custom?.pluralName ? toWords(custom.pluralName, true) : fromSlug.plural;
      return collectionOperations(
        collection.slug,
        singular,
        singular === plural ? `all${singular}` : plural
      );
    }),
  ...config.globals
    .filter((global) => global.graphQL !== false)
    .flatMap((global) => {
      const name = (global.graphQL || undefined)?.name ?? toWords(global.slug, true);
      return [name, name.replace(/s$/u, "")]
        .filter((candidate, index, all) => all.indexOf(candidate) === index)
        .flatMap((candidate) => globalOperations(global.slug, candidate));
    }),
];

export const schemaFields = async (sandbox: Sandbox) => {
  const { json } = await graphql(
    sandbox.config,
    {},
    "{ __schema { queryType { fields { name } } mutationType { fields { name } } } }"
  );
  const schema = json.data?.__schema as {
    queryType: { fields: { name: string }[] };
    mutationType: { fields: { name: string }[] };
  };
  return {
    query: schema.queryType.fields.map(({ name }) => name),
    mutation: schema.mutationType.fields.map(({ name }) => name),
  };
};

const LEAKS: [string, RegExp][] = [
  ["a stack frame", /\bat [\w$.<>]+ \(|\bat (?:file:\/\/)?\/[\w/.-]+:\d+/u],
  [
    "an internal path",
    /node_modules|\/Users\/|\/home\/|\/private\/|apps\/dev\/|packages\/payload-/u,
  ],
  [
    "SQL",
    /\b(?:select\s.+\sfrom|insert\s+into|delete\s+from|update\s.+\sset)\b|sqlite|drizzle|libsql/iu,
  ],
  ["a token", /eyJ[\w-]{8,}\.[\w-]{8,}/u],
];

export const leaksIn = (body: string, secrets: readonly string[]) => [
  ...LEAKS.filter(([, pattern]) => pattern.test(body)).map(([what]) => what),
  ...secrets.filter((secret) => body.includes(secret)).map(() => "a secret value"),
];
