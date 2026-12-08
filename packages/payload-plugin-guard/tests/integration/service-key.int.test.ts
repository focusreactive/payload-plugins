import type { CollectionConfig, Config } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { and, filter, gate, nobody, not, or, serviceKey, withAccessPolicy } from "../../src";
import {
  bootFixture,
  type Booted,
  buildFixtureConfig,
  createUser,
  type FixturePolicy,
  isAdmin,
  json,
  login,
  PASSWORD,
  pagesRead,
  policy,
  temporaryDirectory,
} from "../support/fixture";
import { REFUSED_TITLE } from "../support/notesPlugin";

const SITE_KEY = "site-clients-key-for-tests-0123456789";
const ADMIN_KEY = "admin-key-for-service-key-tests-0123";
const siteKey = { authorization: `site-clients API-Key ${SITE_KEY}` };

const websiteKey = serviceKey("site-clients", { maxDepth: 3 });
const published = filter(() => ({ _status: { equals: "published" } }));

const siteClients = (auth: CollectionConfig["auth"]): CollectionConfig => ({
  slug: "site-clients",
  auth,
  fields: [],
});

const withSiteClients =
  (auth: CollectionConfig["auth"] = { useAPIKey: true, disableLocalStrategy: true }) =>
  (config: Config): Config => ({
    ...config,
    collections: [...(config.collections ?? []), siteClients(auth)],
  });

const siteClientsEntry = {
  create: isAdmin,
  read: isAdmin,
  update: isAdmin,
  delete: isAdmin,
  admin: nobody,
};

const keyPolicy = (current: FixturePolicy = policy) => ({
  ...current,
  collections: {
    ...current.collections,
    pages: { ...current.collections.pages, read: or(pagesRead, and(websiteKey, published)) },
    "site-clients": siteClientsEntry,
  },
});

const keyInHandWrittenGate = gate((args) => websiteKey(args));

const bootedPolicy = () => {
  const changed = keyPolicy();
  const { pages } = changed.collections;
  return {
    ...changed,
    collections: {
      ...changed.collections,
      pages: { ...pages, update: or(pages.update, keyInHandWrittenGate) },
    },
    globals: { settings: { ...changed.globals.settings, read: or(isAdmin, websiteKey) } },
  };
};

let booted: Booted;
let viewer: Record<string, string>;
let customer: Record<string, string>;
let pageId: number | string;
let listener: (event: object) => unknown = () => undefined;

const heard = async (send: () => Promise<Response>) => {
  const events: object[] = [];
  listener = (event) => {
    events.push(event);
  };
  const response = await send();
  return { status: response.status, events };
};

const status = async (path: string, init?: RequestInit) =>
  (await booted.request(path, init)).status;

const titles = async (path: string, headers: Record<string, string>) => {
  const response = await booted.request(path, { headers });
  expect(response.status).toBe(200);
  const { docs } = (await response.json()) as { docs: Record<string, unknown>[] };
  return docs;
};

beforeAll(async () => {
  booted = await bootFixture({
    policy: bootedPolicy(),
    policyOptions: { onRefusal: (event) => listener(event) as void },
    extend: withSiteClients(),
  });
  const { payload } = booted;
  await payload.create({
    collection: "site-clients" as "users",
    data: { enableAPIKey: true, apiKey: SITE_KEY } as never,
    overrideAccess: true,
  });
  await createUser(payload, "admin@test.local", ["admin"], {
    enableAPIKey: true,
    apiKey: ADMIN_KEY,
  });
  await createUser(payload, "viewer@test.local", ["viewer"]);
  viewer = await login(booted, "users", "viewer@test.local");
  await payload.create({
    collection: "customers",
    data: { email: "customer@test.local", password: PASSWORD },
    overrideAccess: true,
  });
  customer = await login(booted, "customers", "customer@test.local");
  pageId = (
    await payload.create({
      collection: "pages",
      data: { title: "Published", secretNote: "admin only", _status: "published" },
      overrideAccess: true,
    })
  ).id;
  await payload.update({
    collection: "pages",
    id: pageId,
    data: { title: "Unpublished edit" },
    draft: true,
    overrideAccess: true,
  });
  await payload.create({
    collection: "pages",
    data: { title: "Draft only", _status: "draft" },
    draft: true,
    overrideAccess: true,
  });
});

afterAll(async () => {
  await booted?.cleanup();
});

describe("serviceKey over REST", () => {
  it("reads only what the rule admits, without fields the key may not read", async () => {
    const docs = await titles("/pages", siteKey);

    expect(docs.map((doc) => doc.title)).toEqual(["Published"]);
    expect(docs[0]).not.toHaveProperty("secretNote");
  });

  it("returns no draft content when the key asks for drafts", async () => {
    const docs = await titles("/pages?draft=true&limit=100", siteKey);
    const read = docs.map((doc) => doc.title);

    expect(read).not.toContain("Unpublished edit");
    expect(read).not.toContain("Draft only");
  });

  it("refuses no key, a wrong key, and the right key under another collection's slug", async () => {
    expect(await status("/pages")).toBe(403);
    expect(
      await status("/pages", { headers: { authorization: "site-clients API-Key wrong-key" } })
    ).toBe(403);
    expect(
      await status("/pages", { headers: { authorization: `users API-Key ${SITE_KEY}` } })
    ).toBe(403);
  });

  it("refuses versions, other collections and every write", async () => {
    expect(await status("/pages/versions", { headers: siteKey })).toBe(403);
    expect(await status("/users", { headers: siteKey })).toBe(403);
    expect(await status("/site-clients", { headers: siteKey })).toBe(403);
    expect(await status("/pages", json({ title: "By the key" }, siteKey))).toBe(403);
    expect(
      await status(`/pages/${pageId}`, { ...json({ title: "Changed" }, siteKey), method: "PATCH" })
    ).toBe(403);
    expect(await status(`/pages/${pageId}`, { method: "DELETE", headers: siteKey })).toBe(403);
  });

  it("refuses a write through a hand-written gate that the boot check cannot see", async () => {
    const response = await booted.request(`/pages/${pageId}`, {
      ...json({ title: "Changed through the gate" }, siteKey),
      method: "PATCH",
    });
    const stored = await booted.payload.findByID({ collection: "pages", id: pageId });

    expect(response.status).toBe(403);
    expect(stored.title).toBe("Published");
  });

  it("refuses a read deeper than maxDepth, however the depth is sent", async () => {
    expect(await status("/pages?depth=3", { headers: siteKey })).toBe(200);
    expect(await status("/pages?depth=4", { headers: siteKey })).toBe(403);
    expect(await status(`/pages/${pageId}?depth=4`, { headers: siteKey })).toBe(403);
    expect(await status("/pages/count?depth=4", { headers: siteKey })).toBe(403);

    for (const depth of ["9e-7", "0.0000009", "9&depth=1"]) {
      expect(await status(`/pages/${pageId}?depth=${depth}`, { headers: siteKey }), depth).toBe(
        403
      );
      expect(await status(`/globals/settings?depth=${depth}`, { headers: siteKey }), depth).toBe(
        403
      );
    }
    expect(await status("/globals/settings?depth=3", { headers: siteKey })).toBe(200);
    const padding = Array.from({ length: 1000 }, (_, index) => `p${index}=1`).join("&");
    expect(await status(`/globals/settings?${padding}&depth=9`, { headers: siteKey })).toBe(403);

    const override = { ...siteKey, "x-payload-http-method-override": "GET" };
    expect(
      await status("/pages", {
        method: "POST",
        headers: { ...override, "content-type": "application/x-www-form-urlencoded" },
        body: "depth=4",
      })
    ).toBe(403);
    expect(
      await status("/pages", {
        method: "POST",
        headers: { ...override, "content-type": "application/json" },
        body: JSON.stringify({ depth: 4 }),
      })
    ).toBe(403);
  });

  it("treats a POST with a GET override as the read it becomes", async () => {
    const override = { ...siteKey, "x-payload-http-method-override": "GET" };

    const read = await booted.request("/pages", { method: "POST", headers: override });
    const { docs } = (await read.json()) as { docs: { title: string }[] };
    expect(docs.map((doc) => doc.title)).toEqual(["Published"]);
    expect(await status("/users", { method: "POST", headers: override })).toBe(403);
  });

  it("refuses a session token refreshed from the key", async () => {
    const refreshed = await booted.request("/site-clients/refresh-token", {
      method: "POST",
      headers: siteKey,
    });
    const { refreshedToken } = (await refreshed.json()) as { refreshedToken?: string };

    expect(refreshedToken).toEqual(expect.any(String));
    expect(await status("/pages", { headers: { authorization: `JWT ${refreshedToken}` } })).toBe(
      403
    );
  });

  it("refuses the key on a guarded panel endpoint", async () => {
    expect(await status("/notes/capabilities", { headers: siteKey })).toBe(403);
  });
});

const policyEvent = (fields: object) => ({
  status: 403,
  principal: "foreign",
  channel: "api-key",
  reason: "policy",
  ...fields,
});

const preferenceRows = async () =>
  (
    await booted.payload.count({
      collection: "payload-preferences",
      where: { key: { equals: "probe" } },
      overrideAccess: true,
    })
  ).totalDocs;

describe("preferences", () => {
  it("refuses every principal that is not a panel user, and writes no row", async () => {
    for (const headers of [siteKey, customer]) {
      expect(await status("/payload-preferences/probe", json({ value: { a: 1 } }, headers))).toBe(
        403
      );
      expect(await status("/payload-preferences/probe", { headers })).toBe(403);
      expect(await status("/payload-preferences/probe", { method: "DELETE", headers })).toBe(403);
    }
    expect(await preferenceRows()).toBe(0);
  });

  it("keeps Payload's own answer for anonymous callers", async () => {
    expect(await status("/payload-preferences/probe", json({ value: { a: 1 } }))).toBe(401);
    expect(await preferenceRows()).toBe(0);
  });

  it("lets a panel user write, read and delete their own preferences", async () => {
    expect(await status("/payload-preferences/probe", json({ value: { a: 1 } }, viewer))).toBe(200);
    const read = await booted.request("/payload-preferences/probe", { headers: viewer });
    expect(((await read.json()) as { value: unknown }).value).toEqual({ a: 1 });
    expect(await status("/payload-preferences/probe", { method: "DELETE", headers: viewer })).toBe(
      200
    );
    expect(await preferenceRows()).toBe(0);
  });
});

describe("onRefusal for policy refusals", () => {
  it("hears a key refused by the policy once per request", async () => {
    expect((await heard(() => booted.request("/users", { headers: siteKey }))).events).toEqual([
      policyEvent({ method: "GET", path: "/api/users" }),
    ]);
    expect(
      (await heard(() => booted.request("/pages", json({ title: "By the key" }, siteKey)))).events
    ).toEqual([policyEvent({ method: "POST", path: "/api/pages" })]);
  });

  it("does not hear anonymous or session refusals, or a read the key may make", async () => {
    const anonymous = await heard(() => booted.request("/users"));
    const session = await heard(() => booted.request("/notes-log", { headers: viewer }));
    const allowed = await heard(() => booted.request("/pages", { headers: siteKey }));

    expect([anonymous.status, session.status, allowed.status]).toEqual([403, 403, 200]);
    expect([...anonymous.events, ...session.events, ...allowed.events]).toEqual([]);
  });

  it("hears a guarded endpoint and a guarded hook refusal once, as before", async () => {
    expect(
      (await heard(() => booted.request("/notes/capabilities", { headers: siteKey }))).events
    ).toEqual([
      expect.objectContaining({
        plugin: "notes",
        status: 403,
        principal: "foreign",
        channel: "api-key",
        reason: "foreign",
      }),
    ]);
    const hook = await heard(() =>
      booted.request(
        "/pages",
        json({ title: REFUSED_TITLE }, { authorization: `users API-Key ${ADMIN_KEY}` })
      )
    );
    expect(hook.status).toBe(403);
    expect(hook.events).toEqual([
      expect.objectContaining({
        plugin: "notes",
        path: "/api/pages",
        principal: "panel",
        channel: "api-key",
        reason: "access",
      }),
    ]);
  });
});

const problemsOf = async (
  changePolicy: (current: FixturePolicy) => object,
  auth?: CollectionConfig["auth"]
) => {
  try {
    await withAccessPolicy(
      changePolicy(policy) as never,
      buildFixtureConfig(temporaryDirectory(), { extend: withSiteClients(auth) })
    );
  } catch (error) {
    return (error as Error).message;
  }
  throw new Error("expected withAccessPolicy to fail");
};

const withPages = (pages: object) => (current: FixturePolicy) => {
  const changed = keyPolicy(current);
  return {
    ...changed,
    collections: { ...changed.collections, pages: { ...changed.collections.pages, ...pages } },
  };
};

const withReadOf = (key: ReturnType<typeof serviceKey>) => (current: FixturePolicy) => {
  const changed = keyPolicy(current);
  return {
    ...changed,
    collections: {
      ...changed.collections,
      pages: { ...changed.collections.pages, read: or(pagesRead, and(key, published)) },
    },
  };
};

describe("serviceKey boot checks", () => {
  it("boots with a collection of its own that only keys can use", async () => {
    await expect(
      withAccessPolicy(
        keyPolicy() as never,
        buildFixtureConfig(temporaryDirectory(), { extend: withSiteClients() })
      )
    ).resolves.toBeDefined();
  });

  it("refuses an unknown collection", async () => {
    expect(await problemsOf(withReadOf(serviceKey("ghosts", { maxDepth: 3 })))).toContain(
      'serviceKey("ghosts"): no such collection'
    );
  });

  it("refuses the admin user collection, with every condition it fails", async () => {
    const message = await problemsOf(withReadOf(serviceKey("users", { maxDepth: 3 })));

    expect(message).toContain(
      'collections.users: serviceKey("users") cannot name the admin user collection; give the keys a collection of their own'
    );
    expect(message).toContain(
      'collections.users.auth.disableLocalStrategy: serviceKey("users") needs true'
    );
    expect(message).toContain('collections.users.admin: serviceKey("users") needs nobody');
  });

  it("refuses a collection without API keys or with a password sign-in", async () => {
    expect(await problemsOf(keyPolicy, { disableLocalStrategy: true })).toContain(
      'collections.site-clients.auth.useAPIKey: serviceKey("site-clients") needs API keys enabled'
    );
    expect(await problemsOf(keyPolicy, { useAPIKey: true })).toContain(
      'collections.site-clients.auth.disableLocalStrategy: serviceKey("site-clients") needs true, so nobody signs in to the collection with a password'
    );
  });

  it("refuses an admin entry that is not nobody", async () => {
    const message = await problemsOf((current) => {
      const changed = keyPolicy(current);
      return {
        ...changed,
        collections: {
          ...changed.collections,
          "site-clients": { ...siteClientsEntry, admin: isAdmin },
        },
      };
    });
    expect(message).toContain(
      'collections.site-clients.admin: serviceKey("site-clients") needs nobody, so a key never opens the admin'
    );
  });

  it("refuses the key outside read rules, also inside and, or and not", async () => {
    const message = await problemsOf(
      withPages({
        update: websiteKey,
        delete: or(isAdmin, websiteKey),
        create: and(isAdmin, not(websiteKey)),
        readVersions: or(pagesRead, and(websiteKey, published)),
        fields: { secretNote: { read: isAdmin, update: or(isAdmin, websiteKey) } },
      })
    );

    for (const where of [
      "update",
      "delete",
      "create",
      "readVersions",
      "fields.secretNote.update",
    ]) {
      expect(message).toContain(
        `collections.pages.${where}: serviceKey("site-clients") is accepted only in read rules`
      );
    }
    expect(message).not.toContain("collections.pages.read:");
  });

  it("refuses the key in globals, jobs and plugin capabilities", async () => {
    const message = await problemsOf((current) => ({
      ...keyPolicy(current),
      globals: { settings: { ...current.globals.settings, update: or(isAdmin, websiteKey) } },
      jobs: { ...current.jobs, run: websiteKey },
      plugins: { notes: { ...current.plugins.notes, read: websiteKey } },
    }));

    for (const where of ["globals.settings.update", "jobs.run", "plugins.notes.read"]) {
      expect(message).toContain(
        `${where}: serviceKey("site-clients") is accepted only in read rules`
      );
    }
  });

  it("accepts the key in collection, global and field read rules", async () => {
    const applied = withAccessPolicy(
      {
        ...keyPolicy(),
        globals: { settings: { ...policy.globals.settings, read: or(isAdmin, websiteKey) } },
        collections: {
          ...keyPolicy().collections,
          pages: {
            ...keyPolicy().collections.pages,
            fields: { secretNote: { read: or(isAdmin, websiteKey) } },
          },
        },
      } as never,
      buildFixtureConfig(temporaryDirectory(), { extend: withSiteClients() })
    );
    await expect(applied).resolves.toBeDefined();
  });
});
