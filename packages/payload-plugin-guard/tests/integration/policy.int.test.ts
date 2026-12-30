import {
  canAccessAdmin,
  type Config,
  createLocalReq,
  Forbidden,
  type PayloadRequest,
  type TypedUser,
} from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createGuardedPlugin, filter, gate, nobody, withAccessPolicy } from "../../src";
import {
  bootFixture,
  type Booted,
  buildFixtureConfig,
  createUser,
  type FixturePolicy,
  isAdmin,
  isEditor,
  isStaff,
  json,
  login,
  PASSWORD,
  pagesRead,
  policy,
  temporaryDirectory,
} from "../support/fixture";
import { MACHINE_SECRET, notesPlugin } from "../support/notesPlugin";

let booted: Booted;
let admin: Record<string, string>;
let editor: Record<string, string>;
let viewer: Record<string, string>;
let customer: Record<string, string>;
let editorReq: PayloadRequest;
let customerReq: PayloadRequest;
let viewerPageId: number | string;
let adminPageId: number | string;

const status = async (path: string, init?: RequestInit) =>
  (await booted.request(path, init)).status;
const body = async (path: string, init?: RequestInit) =>
  (await (await booted.request(path, init)).json()) as Record<string, unknown>;

beforeAll(async () => {
  booted = await bootFixture();
  const { payload } = booted;
  const adminUser = await createUser(payload, "admin@test.local", ["admin"]);
  const editorUser = await createUser(payload, "editor@test.local", ["editor"]);
  const viewerUser = await createUser(payload, "viewer@test.local", ["viewer"]);
  const customerUser = await payload.create({
    collection: "customers",
    data: { email: "customer@test.local", password: PASSWORD },
    overrideAccess: true,
  });
  viewerPageId = (
    await payload.create({
      collection: "pages",
      data: { title: "Viewer page", owner: viewerUser.id as number, secretNote: "viewer secret" },
      overrideAccess: true,
    })
  ).id;
  adminPageId = (
    await payload.create({
      collection: "pages",
      data: { title: "Admin page", owner: adminUser.id as number, secretNote: "admin secret" },
      overrideAccess: true,
    })
  ).id;
  admin = await login(booted, "users", "admin@test.local");
  editor = await login(booted, "users", "editor@test.local");
  viewer = await login(booted, "users", "viewer@test.local");
  customer = await login(booted, "customers", "customer@test.local");
  editorReq = await createLocalReq(
    { user: { ...editorUser, collection: "users" } as unknown as TypedUser },
    payload
  );
  customerReq = await createLocalReq(
    { user: { ...customerUser, collection: "customers" } as unknown as TypedUser },
    payload
  );
});

afterAll(async () => {
  await booted?.cleanup();
});

const withScheduledTask = (config: Config): Config => ({
  ...config,
  jobs: {
    tasks: [
      {
        slug: "nightly",
        handler: () => ({ output: {} }),
        schedule: [{ cron: "0 0 * * *", queue: "nightly" }],
      },
    ],
  },
});

describe("policy assignment", () => {
  it("applies collection operations", async () => {
    expect(await status("/pages", json({ title: "By viewer" }, viewer))).toBe(403);
    expect(await status("/pages", json({ title: "By editor" }, editor))).toBe(201);
    expect(await status(`/pages/${viewerPageId}`, { method: "DELETE", headers: editor })).toBe(403);
    expect(await status("/pages", { headers: customer })).toBe(403);
  });

  it("applies a filter on read and, prefixed for versions, on readVersions", async () => {
    const pages = await body("/pages", { headers: viewer });
    expect((pages.docs as { title: string }[]).map((doc) => doc.title)).toEqual(["Viewer page"]);
    const versions = await body("/pages/versions", { headers: viewer });
    const titles = (versions.docs as { version: { title: string } }[]).map(
      (doc) => doc.version.title
    );
    expect(titles).toEqual(["Viewer page"]);
    expect(await status(`/pages/${adminPageId}`, { headers: viewer })).toBe(404);
  });

  it("applies field access to reads and to queries on the field", async () => {
    expect((await body(`/pages/${viewerPageId}`, { headers: viewer })).secretNote).toBeUndefined();
    expect((await body(`/pages/${viewerPageId}`, { headers: admin })).secretNote).toBe(
      "viewer secret"
    );
    const probe = await booted.request("/pages?where[secretNote][equals]=viewer%20secret", {
      headers: viewer,
    });
    expect(probe.status).toBe(400);
  });

  it("applies admin access, so only panel users can open the admin", async () => {
    expect((await body("/access", { headers: viewer })).canAccessAdmin).toBe(true);
    expect((await body("/access", { headers: customer })).canAccessAdmin).not.toBe(true);
    await expect(canAccessAdmin({ req: customerReq })).rejects.toThrow();
    await expect(canAccessAdmin({ req: editorReq })).resolves.toBeUndefined();
  });

  it("applies global access", async () => {
    expect(await status("/globals/settings")).toBe(200);
    expect(await status("/globals/settings", json({ siteName: "x" }, editor))).toBe(403);
    expect(await status("/globals/settings", json({ siteName: "x" }, admin))).toBe(200);
  });

  it("applies jobs access", async () => {
    const queued = booted.payload.jobs.queue({
      task: "missing-task" as never,
      input: {} as never,
      overrideAccess: false,
      req: editorReq,
    });
    await expect(queued).rejects.toBeInstanceOf(Forbidden);
    await expect(
      booted.payload.jobs.run({ overrideAccess: false, req: editorReq })
    ).rejects.toBeInstanceOf(Forbidden);
  });

  it("applies the policy to Payload-internal collections it lists", async () => {
    expect(await status("/payload-migrations", { headers: editor })).not.toBe(200);
  });
});

const problemsOf = async (
  changePolicy: (policy: FixturePolicy) => object = (same) => same,
  extend?: (config: Config) => Config
) => {
  const changed = changePolicy(policy);
  try {
    await withAccessPolicy(
      changed as never,
      buildFixtureConfig(temporaryDirectory(), extend ? { extend } : {})
    );
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error("expected withAccessPolicy to fail");
};

const withCollections = (changes: Record<string, unknown>) => (current: FixturePolicy) => ({
  ...current,
  collections: { ...current.collections, ...changes },
});

describe("completeness", () => {
  it("lists every problem in one error", async () => {
    const message = await problemsOf((current) => {
      const { customers: _customers, ...collections } = current.collections;
      return { ...current, collections: { ...collections, ghosts: current.collections.pages } };
    });
    expect(message).toContain("collections.customers: no entry in the policy");
    expect(message).toContain("collections.ghosts: no such collection");
  });

  it('refuses "payload-default" outside Payload-internal collections', async () => {
    expect(await problemsOf(withCollections({ pages: "payload-default" }))).toContain(
      'collections.pages: "payload-default" is accepted only for Payload-internal collections'
    );
  });

  it("refuses a missing operation, and a filter where a gate is required", async () => {
    const { delete: _delete, ...pages } = policy.collections.pages;
    expect(await problemsOf(withCollections({ pages }))).toContain(
      "collections.pages.delete: missing"
    );
    const filterOnCreate = { ...policy.collections.pages, create: pagesRead };
    expect(await problemsOf(withCollections({ pages: filterOnCreate }))).toContain(
      "collections.pages.create: must be a gate, not a filter"
    );
    const rawFunction = { ...policy.collections.pages, read: () => true };
    expect(await problemsOf(withCollections({ pages: rawFunction }))).toContain(
      "collections.pages.read: must be made with gate() or filter()"
    );
    const { readVersions: _versions, ...unversioned } = policy.collections.pages;
    expect(await problemsOf(withCollections({ pages: unversioned }))).toContain(
      "collections.pages.readVersions: missing"
    );
  });

  it("refuses hand-written access left on a collection or a field", async () => {
    const message = await problemsOf(undefined, (config) => ({
      ...config,
      collections: (config.collections ?? []).map((collection) =>
        collection.slug === "pages"
          ? {
              ...collection,
              access: { unlock: () => true },
              fields: [
                ...collection.fields,
                { name: "leaky", type: "text", access: { read: () => true } },
              ],
            }
          : collection
      ),
    }));
    expect(message).toContain("collections.pages.access.unlock: hand-written access");
    expect(message).toContain("collections.pages.fields.leaky.read: hand-written field access");
  });

  it("refuses capability gates missing from the policy or not passed to the plugin", async () => {
    const missing = await problemsOf((current) => ({
      ...current,
      plugins: { notes: { publish: current.plugins.notes.publish } },
    }));
    expect(missing).toContain("plugins.notes.read: missing");
    const otherGate = gate(({ req }) => req.user?.collection === "users");
    const different = await problemsOf(undefined, (config) => ({
      ...config,
      plugins: [
        notesPlugin({ access: { publish: otherGate, read: isStaff }, secret: MACHINE_SECRET }),
      ],
    }));
    expect(different).toContain("plugins.notes.publish: the plugin was given a different gate");
  });

  it("refuses MCP grants that do not match the plugin's or name no capability", async () => {
    const granted = await problemsOf((current) => ({
      ...current,
      plugins: { notes: { ...current.plugins.notes, mcp: { publish: isEditor, ghost: isEditor } } },
    }));
    expect(granted).toContain("plugins.notes.mcp.ghost: unknown key");
    expect(granted).toContain("plugins.notes.mcp.publish: the plugin was given a different gate");
  });

  it("refuses an MCP grant given only in the plugin options, and accepts a matching all", async () => {
    const withMcp =
      (mcp: "all" | Record<string, typeof isEditor>) =>
      (config: Config): Config => ({
        ...config,
        plugins: [
          notesPlugin({ access: { ...policy.plugins.notes, mcp }, secret: MACHINE_SECRET }),
        ],
      });
    const notGranted = await problemsOf(undefined, withMcp("all"));
    expect(notGranted).toContain(
      "plugins.notes.mcp.publish: the plugin was given a gate the policy does not grant"
    );
    const emptyPolicy = await problemsOf(
      (current) => ({ ...current, plugins: { notes: { ...current.plugins.notes, mcp: {} } } }),
      withMcp({ publish: isEditor })
    );
    expect(emptyPolicy).toContain(
      "plugins.notes.mcp.publish: the plugin was given a gate the policy does not grant"
    );
    const config = await withAccessPolicy(
      { ...policy, plugins: { notes: { ...policy.plugins.notes, mcp: "all" } } } as never,
      buildFixtureConfig(temporaryDirectory(), { extend: withMcp("all") })
    );
    expect(config.collections.length).toBeGreaterThan(0);
  });

  it("refuses a locked operation whose entry is not nobody", async () => {
    const message = await problemsOf(
      withCollections({ "notes-log": { ...policy.collections["notes-log"], create: isAdmin } })
    );
    expect(message).toContain(
      'collections.notes-log.create: locked by the plugin "notes"; the policy must say nobody'
    );
  });

  it("audits fields of blocks referenced by slug, and needs one entry for a shared block field", async () => {
    const heroBlock =
      (access?: Record<string, () => boolean>) =>
      (config: Config): Config => ({
        ...config,
        blocks: [
          { slug: "hero", fields: [{ name: "secret", type: "text", ...(access && { access }) }] },
        ],
        collections: (config.collections ?? []).map((collection) =>
          collection.slug === "pages"
            ? {
                ...collection,
                fields: [
                  ...collection.fields,
                  {
                    name: "layout",
                    type: "blocks",
                    blockReferences: ["hero"] as never,
                    blocks: [],
                  },
                ],
              }
            : collection
        ),
        globals: (config.globals ?? []).map((global) => ({
          ...global,
          fields: [
            ...global.fields,
            { name: "banner", type: "blocks", blockReferences: ["hero"] as never, blocks: [] },
          ],
        })),
      });
    const handWritten = await problemsOf(undefined, heroBlock({ read: () => true }));
    expect(handWritten).toContain(
      "collections.pages.fields.layout.hero.secret.read: hand-written field access"
    );
    expect(handWritten).toContain("blocks.hero.fields.secret.read: hand-written field access");
    const pagesOnly = await problemsOf(
      withCollections({
        pages: { ...policy.collections.pages, fields: { "layout.hero.secret": { read: isAdmin } } },
      }),
      heroBlock()
    );
    expect(pagesOnly).toContain(
      "collections.pages.fields.layout.hero.secret: the field is shared with globals.settings.fields.banner.hero.secret"
    );
  });

  it("accepts only payload-default for query presets", async () => {
    const message = await problemsOf(
      withCollections({
        "payload-query-presets": {
          create: nobody,
          read: filter(() => true),
          update: nobody,
          delete: nobody,
        },
      }),
      (config) => ({
        ...config,
        collections: (config.collections ?? []).map((collection) =>
          collection.slug === "pages" ? { ...collection, enableQueryPresets: true } : collection
        ),
      })
    );
    expect(message).toContain('collections.payload-query-presets: only "payload-default"');
  });

  it("treats a missing globals key as empty, and reports the globals the config has", async () => {
    const { globals: _globals, ...withoutGlobals } = policy;
    expect(await problemsOf(() => withoutGlobals)).toContain(
      "globals.settings: no entry in the policy"
    );
    const config = await withAccessPolicy(
      withoutGlobals,
      buildFixtureConfig(temporaryDirectory(), {
        extend: (current) => ({ ...current, globals: [] }),
      })
    );
    expect(config.globals).toEqual([]);
  });

  it("says which entry to write for Payload-internal slugs that cannot keep Payload's access", async () => {
    const withJobs = withCollections({ "payload-jobs": "payload-default" });
    expect(await problemsOf(withJobs, withScheduledTask)).toContain(
      "globals.payload-jobs-stats: no entry in the policy; write { read: nobody, update: nobody }"
    );
    const defaulted = await problemsOf(
      (current) => ({
        ...withJobs(current),
        globals: { ...current.globals, "payload-jobs-stats": "payload-default" },
      }),
      withScheduledTask
    );
    expect(defaulted).toContain(
      "globals.payload-jobs-stats: a global takes an entry with read and update; write { read: nobody, update: nobody }"
    );
    expect(
      await problemsOf(withCollections({ "payload-migrations": "payload-default" }))
    ).toContain(
      'collections.payload-migrations: "payload-default" is not accepted; write { create: nobody, read: <a gate for admins>, update: nobody, delete: nobody }'
    );
  });

  it("refuses an allowed endpoint without a reason", async () => {
    const withAllowed = (reason: unknown) => (current: FixturePolicy) => ({
      ...current,
      allowedEndpoints: [{ method: "get", path: "/health", reason }],
    });
    for (const reason of ["", "   ", undefined]) {
      expect(await problemsOf(withAllowed(reason))).toContain(
        "allowedEndpoints[0]: needs a reason that says what the endpoint checks"
      );
    }
  });

  it("refuses to reopen create or update on a server field, and keeps read", async () => {
    const onPages = (fields: object) =>
      withCollections({ pages: { ...policy.collections.pages, fields } });
    expect(await problemsOf(onPages({ notesStamp: { update: isAdmin } }))).toContain(
      "collections.pages.fields.notesStamp.update: closed by guard.serverField; the policy cannot open it"
    );
    expect(await problemsOf(onPages({ notesStamp: { create: isAdmin } }))).toContain(
      "collections.pages.fields.notesStamp.create: closed by guard.serverField; the policy cannot open it"
    );
    const kept = onPages({ notesStamp: { create: nobody, update: nobody, read: isAdmin } })(policy);
    await expect(
      withAccessPolicy(kept as never, buildFixtureConfig(temporaryDirectory()))
    ).resolves.toBeDefined();
  });

  it("refuses a plugin named like a collection, or starting with globals, naming both", async () => {
    const named = (name: string) =>
      createGuardedPlugin<object, never>({ name, capabilities: [], setup: ({ config }) => config });
    const withPlugin = (name: string) => (config: Config) => ({
      ...config,
      plugins: [...(config.plugins ?? []), named(name)({ access: {} })],
    });
    const withEntry = (name: string) => (current: FixturePolicy) => ({
      ...current,
      plugins: { ...current.plugins, [name]: {} },
    });
    expect(await problemsOf(withEntry("pages"), withPlugin("pages"))).toContain(
      'plugins.pages: the plugin "pages" has the slug of the collection "pages"'
    );
    expect(await problemsOf(withEntry("globals-sync"), withPlugin("globals-sync"))).toContain(
      'plugins.globals-sync: the plugin name "globals-sync" starts with "globals"'
    );
  });
});

describe("one access object on fields of two collections", () => {
  it("gives each field the rule of its own collection", async () => {
    const access = {};
    const config = await withAccessPolicy(
      {
        ...policy,
        collections: {
          ...policy.collections,
          pages: { ...policy.collections.pages, fields: { shared: { update: isAdmin } } },
          customers: { ...policy.collections.customers, fields: { shared: { update: isEditor } } },
        },
      } as never,
      buildFixtureConfig(temporaryDirectory(), {
        extend: (fixture) => ({
          ...fixture,
          collections: fixture.collections?.map((collection) =>
            ["pages", "customers"].includes(collection.slug)
              ? {
                  ...collection,
                  fields: [...collection.fields, { name: "shared", type: "text", access }],
                }
              : collection
          ),
        }),
      })
    );
    const ruleIn = (slug: string) => {
      const fields = config.collections.find((collection) => collection.slug === slug)?.fields;
      const field = fields?.find((entry) => "name" in entry && entry.name === "shared");
      return (field as { access: { update: unknown } }).access.update;
    };
    expect([ruleIn("pages"), ruleIn("customers")]).toEqual([isAdmin, isEditor]);
  });
});

describe("one access object on two globals", () => {
  it("gives each global the rules of its own entry", async () => {
    const access = {};
    const config = await withAccessPolicy(
      {
        ...policy,
        globals: {
          ...policy.globals,
          secrets: { read: isAdmin, update: isAdmin },
          footer: { read: isEditor, update: isEditor },
        },
      } as never,
      buildFixtureConfig(temporaryDirectory(), {
        extend: (fixture) => ({
          ...fixture,
          globals: [
            ...(fixture.globals ?? []),
            ...["secrets", "footer"].map((slug) => ({ slug, access, fields: [] })),
          ],
        }),
      })
    );
    const readOf = (slug: string) => config.globals.find((global) => global.slug === slug)?.access;
    expect([readOf("secrets")?.read, readOf("footer")?.read]).toEqual([isAdmin, isEditor]);
  });
});
