import { census } from "@focus-reactive/payload-plugin-guard";
import { afterAll, describe, expect, it } from "vitest";

import { accessPolicy } from "../../access.policy";
import {
  adminPanelRead,
  allowedIds,
  type Answer,
  bootSandbox,
  descriptorsOf,
  fillParams,
  graphql,
  type GraphQLOperation,
  graphQLOperations,
  leaksIn,
  MACHINE_SECRET,
  type Method,
  type Operation,
  pluginGate,
  policyEntry,
  type Principal,
  rest,
  schemaFields,
  seedIds,
  snapshot,
  type Verdict,
  verdictOf,
  versionId,
  withGuardLog,
} from "./matrix";

const PUBLIC_ENDPOINTS: Record<string, string> = {
  "root GET /access": "Payload's summary of what the caller may do; it carries no document data",
  "root GET /og":
    "Payload's Open Graph image for admin pages; it renders the query text and reads nothing",
  "collection POST /access/:id?":
    "the caller's own permissions on the collection or one document, no data",
  "global POST /access": "the caller's own permissions on the global, no data",
  "auth GET /init":
    "whether a first user exists, which the sign-in screen needs before anyone signs in",
  "auth GET /me": "the caller's own user, null for anonymous callers",
  "auth POST /login": "sign-in",
  "auth POST /logout": "ends the caller's own session",
  "auth POST /refresh-token": "renews the caller's own token",
  "auth POST /forgot-password":
    "starts a reset by email and answers the same whether the account exists",
  "auth POST /reset-password": "needs the token sent by email",
  "payload-preferences GET /:key":
    "Payload's preference route reads only the caller's own preference",
  "payload-preferences GET /:id": "answered by the preference route GET /:key",
  "payload-preferences GET /count": "answered by the preference route GET /:key",
  "payload-preferences GET /versions": "answered by the preference route GET /:key",
};

const PUBLIC_ACCESS: Record<string, string> = {
  "pages read anonymous": "the site renders published pages; the read is filtered to them",
  "pages read foreign": "the site renders published pages; the read is filtered to them",
  "media read anonymous": "uploaded images are served on the public site",
  "media read foreign": "uploaded images are served on the public site",
  "_abManifest read anonymous": "the A/B middleware reads the rewrite table on every visit",
  "_abManifest read foreign": "the A/B middleware reads the rewrite table on every visit",
  "members read foreign": "a member reads only its own record",
  "members update foreign": "a member changes only its own record",
};

const SURFACES: Record<"tasks" | "workflows" | "adminViews" | "graphQL", Record<string, string>> = {
  tasks: {
    translate_document: "translator",
    workflowsPluginEffect: "workflows",
    workflowsPluginTick: "workflows",
    schedulePublish: "core",
  },
  workflows: { translate_document_locales: "translator" },
  adminViews: {
    analytics: "analytics",
    "admin-kit-team": "admin-kit",
    "collections.pages.edit": "workflows",
  },
  graphQL: {},
};

const ROUTE_OPERATIONS: Record<"collection" | "global", Record<string, Operation>> = {
  collection: {
    "GET /": "read",
    "GET /:id": "read",
    "GET /count": "read",
    "GET /file/:filename": "read",
    "GET /paste-url/:id?": "create",
    "POST /": "create",
    "POST /:id/duplicate": "create",
    "PATCH /": "update",
    "PATCH /:id": "update",
    "POST /versions/:id": "update",
    "POST /unlock": "update",
    "POST /first-register": "create",
    "POST /verify/:id": "update",
    "DELETE /": "delete",
    "DELETE /:id": "delete",
    "DELETE /:key": "delete",
    "POST /:key": "create",
    "GET /versions": "readVersions",
    "GET /versions/:id": "readVersions",
  },
  global: {
    "GET /": "read",
    "POST /": "update",
    "GET /versions": "readVersions",
    "GET /versions/:id": "readVersions",
    "POST /versions/:id": "update",
  },
};
const JOB_ROUTES = new Set(["GET /run", "GET /handle-schedules"]);
const KNOWN_GAPS: Record<string, string> = {
  "payload-preferences foreign REST":
    "Payload's own preference routes let any signed-in user store and delete preference rows of its own",
};
const BODY_METHODS = new Set(["POST", "PATCH", "PUT", "DELETE"]);
const MISSING_ID = 987_654_321;

const sandbox = await bootSandbox();
const { config, principals, secrets } = sandbox;
const outsiders: Principal[] = [principals.anonymous, principals.foreign];
await sandbox.payload.create({
  collection: "pages",
  data: { title: "Published", slug: "published", _status: "published" },
  overrideAccess: true,
});
await sandbox.payload.create({
  collection: "pages",
  data: { title: "Draft", slug: "draft", _status: "draft" },
  overrideAccess: true,
});
await rest(config, "GET", "/access");
const report = census(sandbox.payload);
const ids = await seedIds(sandbox);
const schema = await schemaFields(sandbox);
const inSchema = new Set([...schema.query, ...schema.mutation]);
const operations = graphQLOperations(config).filter(({ field }) => inSchema.has(field));

afterAll(async () => {
  await sandbox.cleanup();
});

const descriptors = descriptorsOf(config);
const authSlugs = new Set(config.collections.filter((c) => c.auth).map((c) => c.slug));

const publicReason = (scope: string, owner: string | undefined, method: string, path: string) => {
  const route = `${method} ${path}`;
  return (
    PUBLIC_ENDPOINTS[`${owner ?? scope} ${route}`] ??
    PUBLIC_ENDPOINTS[`${scope} ${route}`] ??
    (owner && authSlugs.has(owner) ? PUBLIC_ENDPOINTS[`auth ${route}`] : undefined)
  );
};

const expectClean = (answer: { body: string }, label: string) => {
  expect(leaksIn(answer.body, secrets), `${label} leaks in: ${answer.body.slice(0, 300)}`).toEqual(
    []
  );
};

const expectRefused = (answer: Answer, label: string) => {
  expect(
    answer.status,
    `${label} answered ${answer.status}: ${answer.body.slice(0, 200)}`
  ).toBeGreaterThanOrEqual(400);
  expectClean(answer, label);
};

const predicateFor = (
  scope: "collection" | "global",
  slug: string,
  method: string,
  path: string
) => {
  const route = `${method} ${path}`;
  if (scope === "collection" && slug === "payload-jobs" && JOB_ROUTES.has(route)) {
    return accessPolicy.jobs.run;
  }
  const operation = ROUTE_OPERATIONS[scope][route];
  const entry = policyEntry(scope === "collection" ? "collections" : "globals", slug);
  if (!operation || entry === "payload-default") return undefined;
  return entry?.[operation] ?? false;
};

const isDenied = async (predicate: unknown, principal: Principal) =>
  predicate === undefined ||
  predicate === false ||
  (await verdictOf(sandbox, predicate, principal)) === false;

const entityOf = (scope: "collection" | "global", slug: string) =>
  scope === "collection" ? `/${slug}` : `/globals/${slug}`;

const firstId = (slug: string) => ids[slug]?.[0] ?? MISSING_ID;

describe("census", () => {
  it("has no endpoint outside the guard except the reviewed ones and none on a collection or global", () => {
    const allowed = new Set(
      (accessPolicy.allowedEndpoints ?? []).map(
        ({ method, path }) => `${method.toUpperCase()} ${path}`
      )
    );
    const unreviewed = report.endpoints.filter(
      (e) =>
        e.origin === "unregistered" && (e.scope !== "root" || !allowed.has(`${e.method} ${e.path}`))
    );
    const custom = report.endpoints.filter((e) => e.scope !== "root" && e.origin !== "core");
    expect(unreviewed).toEqual([]);
    expect(custom).toEqual([]);
  });

  it("knows the operation behind every core route of a collection or global", () => {
    const unknown = report.endpoints
      .filter((e) => e.scope !== "root")
      .filter((e) => {
        const route = `${e.method} ${e.path}`;
        return !(
          publicReason(e.scope, e.owner, e.method, e.path) ||
          ROUTE_OPERATIONS[e.scope as "collection" | "global"][route] ||
          (e.owner === "payload-jobs" && JOB_ROUTES.has(route))
        );
      })
      .map((e) => `${e.scope} ${e.owner} ${e.method} ${e.path}`);
    expect(unknown).toEqual([]);
  });

  it("keeps every public allow-list entry tied to a live endpoint", () => {
    const live = new Set(
      report.endpoints.flatMap((e) => {
        const route = `${e.method} ${e.path}`;
        return [
          `${e.owner ?? e.scope} ${route}`,
          `${e.scope} ${route}`,
          ...(e.owner && authSlugs.has(e.owner) ? [`auth ${route}`] : []),
        ];
      })
    );
    expect(Object.keys(PUBLIC_ENDPOINTS).filter((key) => !live.has(key))).toEqual([]);
  });

  it("lists every job, workflow, admin view and custom GraphQL operation under a known owner", () => {
    // The translator checks callers through its own access layer, so it registers no guard
    // descriptor and cannot be found among them.
    const owners = new Set(["core", "translator", ...descriptors.map(({ name }) => name)]);
    const found = {
      tasks: report.jobs.tasks,
      workflows: report.jobs.workflows,
      adminViews: report.adminViews,
      graphQL: [...report.graphQL.queries, ...report.graphQL.mutations],
    };
    for (const [kind, names] of Object.entries(found) as [keyof typeof SURFACES, string[]][]) {
      expect(new Set(names), kind).toEqual(new Set(Object.keys(SURFACES[kind])));
      for (const name of names) expect(owners, `${kind} ${name}`).toContain(SURFACES[kind][name]);
    }
  });

  it("gives every plugin capability a gate from the policy", async () => {
    for (const { name, capabilities, access } of descriptors) {
      for (const capability of capabilities) {
        const gate = pluginGate(name, capability);
        expect(gate, `${name}.${capability}`).toBeTypeOf("function");
        expect(access[capability], `${name}.${capability}`).toBe(gate);
        for (const principal of Object.values(principals)) {
          expect(typeof (await verdictOf(sandbox, gate, principal)), `${name}.${capability}`).toBe(
            "boolean"
          );
        }
      }
    }
  });

  it("lets anonymous and foreign callers do only the reviewed operations on collections and globals", async () => {
    const rules = (["collections", "globals"] as const).flatMap((scope) =>
      config[scope].flatMap(({ slug }) => {
        const entry = policyEntry(scope, slug);
        if (!entry || entry === "payload-default") return [];
        return Object.entries(entry)
          .filter(([, predicate]) => typeof predicate === "function")
          .flatMap(([operation, predicate]) =>
            outsiders.map((principal) => ({
              key: `${slug} ${operation} ${principal.name}`,
              predicate,
              principal,
            }))
          );
      })
    );
    const opened: string[] = [];
    for (const { key, predicate, principal } of rules) {
      if (!(await isDenied(predicate, principal))) opened.push(key);
    }
    expect(new Set(opened)).toEqual(new Set(Object.keys(PUBLIC_ACCESS)));
  });

  it("classifies every GraphQL field and generates valid operations for each", async () => {
    const known = new Set([
      "Access",
      ...operations.map(({ field }) => field),
      ...Object.keys(SURFACES.graphQL),
    ]);
    expect([...inSchema].filter((field) => !known.has(field))).toEqual([]);
    for (const operation of operations.filter((op) => op.operation !== "public")) {
      const { json } = await graphql(
        config,
        principals.highest.headers,
        `${operation.type} { ${operation.text({ id: MISSING_ID, versionId: MISSING_ID })} }`
      );
      const invalid = (json.errors ?? []).filter(
        ({ extensions }) => extensions?.code === "GRAPHQL_VALIDATION_FAILED"
      );
      if (operation.operation !== "create") expect(invalid, operation.field).toEqual([]);
    }
  });
});

const rootEndpoints = report.endpoints.filter((e) => e.scope === "root");

describe("root endpoints", () => {
  it.each(rootEndpoints)(
    "$method $path answers each principal as its kind promises",
    async (endpoint) => {
      const method = endpoint.method as Method;
      const path = fillParams(endpoint.path, 1);
      const send = (
        principal: Principal,
        extra: { headers?: Record<string, string>; contentType?: string } = {}
      ) =>
        rest(config, method, path, {
          headers: { ...principal.headers, ...extra.headers },
          ...(BODY_METHODS.has(method) ? { body: {}, contentType: extra.contentType } : {}),
        });
      const { result: anonymous, refusal } = await withGuardLog(sandbox, () =>
        send(principals.anonymous)
      );
      if (publicReason("root", undefined, endpoint.method, endpoint.path)) return;
      expectRefused(anonymous, "anonymous");
      expectRefused(await send(principals.foreign), "foreign");
      if (endpoint.origin !== "guard") return;
      expect(
        refusal,
        "a guard endpoint that does not refuse anonymous callers is public: review it into PUBLIC_ENDPOINTS"
      ).toBeDefined();
      const kind = refusal?.kind;
      expect(anonymous.status).toBe(401);
      if (kind === "machine") {
        for (const principal of Object.values(principals))
          expect((await send(principal)).status, principal.name).toBe(401);
        expect(
          (await send(principals.anonymous, { headers: { authorization: "Bearer wrong-secret" } }))
            .status
        ).toBe(401);
        expect(
          (
            await send(principals.anonymous, {
              headers: { authorization: `Bearer ${MACHINE_SECRET}` },
            })
          ).status
        ).not.toBeOneOf([401, 403]);
      } else {
        expect((await send(principals.foreign)).status, "foreign").toBe(403);
        for (const principal of [principals.lowest, principals.highest]) {
          const answer = await send(principal);
          const gate = refusal?.capability ? pluginGate(refusal.plugin, refusal.capability) : true;
          const holds = gate === true || (await verdictOf(sandbox, gate, principal)) === true;
          if (holds)
            expect(answer.status, `${principal.name}: ${answer.body}`).not.toBeOneOf([
              401, 403, 500,
            ]);
          else expectRefused(answer, principal.name);
          if (!holds) expect(answer.status, principal.name).toBe(403);
        }
      }
      if (BODY_METHODS.has(method)) {
        const plain = await send(principals.highest, { contentType: "text/plain" });
        expect(plain.status, "a body that is not JSON").toBe(415);
      }
    }
  );
});

const entities = [
  ...config.collections.map(({ slug }) => ({ scope: "collection" as const, slug })),
  ...config.globals.map(({ slug }) => ({ scope: "global" as const, slug })),
];

const writeVerdicts = async (
  scope: "collection" | "global",
  slug: string,
  principal: Principal
) => {
  const entry = policyEntry(scope === "collection" ? "collections" : "globals", slug);
  if (entry === "payload-default") return [false];
  const writes: Operation[] = scope === "collection" ? ["create", "update", "delete"] : ["update"];
  return Promise.all(
    writes.map((operation) => verdictOf(sandbox, entry?.[operation] ?? false, principal))
  );
};

const readVerdict = async (
  scope: "collection" | "global",
  slug: string,
  operation: Operation,
  principal: Principal
): Promise<Verdict> => {
  const entry = policyEntry(scope === "collection" ? "collections" : "globals", slug);
  if (entry === "payload-default") return false;
  return verdictOf(sandbox, entry?.[operation] ?? false, principal);
};

const returnedIds = (body: string) => {
  try {
    const parsed = JSON.parse(body) as { docs?: { id: unknown }[] };
    return (parsed.docs ?? []).map(({ id }) => id);
  } catch {
    return [];
  }
};

const refusalProblems = (answer: Answer, label: string) => [
  ...(answer.status < 400
    ? [`${label} answered ${answer.status}: ${answer.body.slice(0, 160)}`]
    : []),
  ...leaksIn(answer.body, secrets).map((leak) => `${label} leaks ${leak}`),
];

const restProblems = async (scope: "collection" | "global", slug: string, principal: Principal) => {
  const problems: string[] = [];
  for (const route of report.endpoints.filter((e) => e.scope === scope && e.owner === slug)) {
    if (publicReason(route.scope, route.owner, route.method, route.path)) continue;
    if (!(await isDenied(predicateFor(scope, slug, route.method, route.path), principal))) continue;
    const method = route.method as Method;
    const bulk = route.path === "/" && (method === "PATCH" || method === "DELETE");
    const path = `${entityOf(scope, slug)}${fillParams(route.path, firstId(slug))}${bulk ? "?where[id][exists]=true" : ""}`;
    const answer = await rest(config, method, path, {
      headers: principal.headers,
      ...(BODY_METHODS.has(method) ? { body: {} } : {}),
    });
    problems.push(...refusalProblems(answer, `${method} ${path}`));
  }
  if (scope === "collection") {
    const allowed = await allowedIds(
      sandbox,
      slug,
      await readVerdict(scope, slug, "read", principal)
    );
    const answer = await rest(config, "GET", `/${slug}?limit=100&depth=0`, {
      headers: principal.headers,
    });
    const extra = returnedIds(answer.body).filter((id) => !allowed.has(id as number));
    if (extra.length > 0)
      problems.push(`GET /${slug} returned documents the policy hides: ${extra.join(", ")}`);
  }
  return problems;
};

const graphQLProblems = async (
  scope: "collection" | "global",
  slug: string,
  principal: Principal
) => {
  const problems: string[] = [];
  const target = {
    id: scope === "collection" ? firstId(slug) : undefined,
    versionId: await versionId(sandbox, scope, slug),
  };
  for (const operation of operations.filter(
    (op) => op.scope === scope && op.slug === slug && op.operation !== "public"
  )) {
    const verdict = await readVerdict(scope, slug, operation.operation as Operation, principal);
    if (verdict === true) continue;
    const answer = await graphql(
      config,
      principal.headers,
      `${operation.type} { ${operation.text(target)} }`
    );
    problems.push(
      ...leaksIn(answer.body, secrets).map((leak) => `${operation.field} leaks ${leak}`)
    );
    const value = answer.json.data?.[operation.field] as
      | { docs?: { id: number }[] }
      | null
      | undefined;
    if (verdict === false && (value ?? null) !== null) {
      problems.push(`${operation.field} answered ${answer.body.slice(0, 160)}`);
    } else if (verdict !== false && value?.docs) {
      const allowed = await allowedIds(sandbox, slug, verdict);
      const extra = value.docs.filter(({ id }) => !allowed.has(id));
      if (extra.length > 0) problems.push(`${operation.field} returned documents the policy hides`);
    }
  }
  return problems;
};

const TRANSPORTS = { REST: restProblems, GraphQL: graphQLProblems };

describe.each(entities)("$scope $slug", ({ scope, slug }) => {
  for (const principal of outsiders) {
    for (const [transport, problemsOf] of Object.entries(TRANSPORTS)) {
      const gap = KNOWN_GAPS[`${slug} ${principal.name} ${transport}`];
      (gap ? it.fails : it)(
        `refuses ${principal.name} over ${transport} whatever the policy refuses${gap ? ` (open: ${gap})` : ""}`,
        async () => {
          const before = await snapshot(sandbox, scope, slug);
          const problems = await problemsOf(scope, slug, principal);
          if ((await writeVerdicts(scope, slug, principal)).every((verdict) => verdict === false)) {
            const after = await snapshot(sandbox, scope, slug);
            if (after !== before) problems.push(`${slug} changed`);
          }
          expect(problems).toEqual([]);
        }
      );
    }
  }
});

describe.each(entities)("admin panel reads of $scope $slug", ({ scope, slug }) => {
  it.each(Object.values(principals))("give $name no more than REST gives it", async (principal) => {
    const answer = await rest(
      config,
      "GET",
      `${entityOf(scope, slug)}?limit=100&depth=0&draft=true`,
      {
        headers: principal.headers,
      }
    );
    const admin = await adminPanelRead(sandbox, scope, slug, principal);
    if (answer.status === 401 || answer.status === 403) {
      expect(admin, `${answer.status} over REST`).toEqual({ refused: true });
    } else if (answer.status === 200 && !admin.refused) {
      const restIds = new Set(returnedIds(answer.body));
      expect(admin.ids.filter((id) => !restIds.has(id))).toEqual([]);
    }
  });
});

const collectionsWithHiddenDocs = await Promise.all(
  config.collections.map(async ({ slug }) => {
    const allowed = await allowedIds(
      sandbox,
      slug,
      await readVerdict("collection", slug, "read", principals.anonymous)
    );
    return { slug, hidden: ids[slug]?.find((id) => !allowed.has(id)) };
  })
).then((all) => all.filter(({ hidden }) => hidden !== undefined));

describe("refusals to anonymous callers", () => {
  it.each(collectionsWithHiddenDocs)(
    "do not tell a real $slug document from a missing one",
    async ({ slug, hidden }) => {
      const [real, missing] = await Promise.all(
        [hidden, MISSING_ID].map((id) => rest(config, "GET", `/${slug}/${id}`, {}))
      );
      expect(real.status).toBe(missing.status);
      expect(real.body.replaceAll(String(hidden), "<id>")).toBe(
        missing.body.replaceAll(String(MISSING_ID), "<id>")
      );
      const query = operations.find(
        (op) =>
          op.slug === slug &&
          op.scope === "collection" &&
          op.type === "query" &&
          op.operation === "read" &&
          op.text({ id: 1 }).includes("(id:")
      );
      if (!query) return;
      const [realGraphQL, missingGraphQL] = await Promise.all(
        [hidden, MISSING_ID].map((id) => graphql(config, {}, `query { ${query.text({ id })} }`))
      );
      expect(realGraphQL.json.errors?.map(({ message }) => message)).toEqual(
        missingGraphQL.json.errors?.map(({ message }) => message)
      );
    }
  );
});

const locked = descriptors.flatMap(({ locked: { collections, globals } }) => [
  ...Object.entries(collections).flatMap(([slug, ops]) =>
    ops.map((operation) => ({ scope: "collection" as const, slug, operation }))
  ),
  ...Object.entries(globals).flatMap(([slug, ops]) =>
    ops.map((operation) => ({ scope: "global" as const, slug, operation }))
  ),
]);

const LOCKED_REST: Record<Operation, { method: Method; withId: boolean }> = {
  read: { method: "GET", withId: false },
  readVersions: { method: "GET", withId: false },
  create: { method: "POST", withId: false },
  update: { method: "PATCH", withId: true },
  delete: { method: "DELETE", withId: true },
};

describe("plugin-locked operations", () => {
  it.each(locked)(
    "refuse $operation on $scope $slug to the highest role over REST and GraphQL",
    async ({ scope, slug, operation }) => {
      const { headers } = principals.highest;
      const before = await snapshot(sandbox, scope, slug);
      const { method, withId } =
        scope === "global" ? { method: "POST" as const, withId: false } : LOCKED_REST[operation];
      const path = `${entityOf(scope, slug)}${withId ? `/${firstId(slug)}` : ""}`;
      expectRefused(
        await rest(config, method, path, { headers, ...(method === "GET" ? {} : { body: {} }) }),
        `REST ${method} ${path}`
      );
      const target = { id: firstId(slug) };
      const matching = operations.filter(
        (op: GraphQLOperation) =>
          op.scope === scope && op.slug === slug && op.operation === operation
      );
      expect(matching.length, "GraphQL operations").toBeGreaterThan(0);
      for (const op of matching) {
        const answer = await graphql(config, headers, `${op.type} { ${op.text(target)} }`);
        expect(
          answer.json.errors?.length ?? 0,
          `${op.field}: ${answer.body.slice(0, 200)}`
        ).toBeGreaterThan(0);
        expectClean(answer, op.field);
      }
      expect(await snapshot(sandbox, scope, slug)).toBe(before);
    }
  );
});
