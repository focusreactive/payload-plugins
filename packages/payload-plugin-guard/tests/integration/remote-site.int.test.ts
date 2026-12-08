import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

import {
  APIError,
  type CollectionConfig,
  type Config,
  Forbidden,
  handleEndpoints,
  NotFound,
} from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { and, filter, nobody, or, remoteSite, serviceKey, site, siteRender } from "../../src";
import { bootFixture, type Booted, isAdmin, pagesRead, policy } from "../support/fixture";

const SITE_KEY = "site-clients-key-for-remote-site-0123";
const LOCAL = "127.0.0.1";
const privateHosts = { hosts: [LOCAL], reason: "the test CMS runs on this machine" };

const published = filter(() => ({ _status: { equals: "published" } }));
const siteReads = or(siteRender, serviceKey("site-clients", { maxDepth: 3 }));

type Method = "find" | "findByID" | "findByIDOrNull" | "count" | "findGlobal";
type Reads = Record<Method, (options: object) => Promise<unknown>>;

const withRemoteFixture = (config: Config): Config => ({
  ...config,
  localization: { locales: ["en", "de"], defaultLocale: "en", fallback: true },
  collections: [
    ...(config.collections ?? []).map(
      (collection): CollectionConfig =>
        collection.slug === "pages"
          ? {
              ...collection,
              fields: [
                ...collection.fields,
                { name: "summary", type: "text", localized: true },
                { name: "author", type: "relationship", relationTo: "customers" },
              ],
            }
          : collection.slug === "customers"
            ? {
                ...collection,
                fields: [
                  ...collection.fields,
                  { name: "pages", type: "join", collection: "pages", on: "author" },
                ],
              }
            : collection
    ),
    {
      slug: "site-clients",
      auth: { useAPIKey: true, disableLocalStrategy: true },
      fields: [],
    },
  ],
});

let booted: Booted;
let server: Server;
let origin: string;
const requested: string[] = [];
let ids: Record<string, number | string>;

const bridge = async (incoming: IncomingMessage, outgoing: ServerResponse) => {
  requested.push(incoming.url ?? "");
  const headers = new Headers();
  for (let index = 0; index < incoming.rawHeaders.length; index += 2) {
    headers.append(incoming.rawHeaders[index] as string, incoming.rawHeaders[index + 1] as string);
  }
  const response = await handleEndpoints({
    config: booted.payload.config,
    request: new Request(`${origin}${incoming.url}`, { headers, method: incoming.method }),
  });
  outgoing.writeHead(response.status, { "content-type": "application/json" });
  outgoing.end(await response.text());
};

const listen = async (handler: (incoming: IncomingMessage, outgoing: ServerResponse) => void) => {
  const listening = createServer(handler);
  await new Promise<void>((resolve) => listening.listen(0, LOCAL, resolve));
  return {
    server: listening,
    origin: `http://${LOCAL}:${(listening.address() as AddressInfo).port}`,
  };
};

const close = async (listening: Server) => {
  listening.closeAllConnections();
  await new Promise((resolve) => listening.close(resolve));
};

const remote = (options: Partial<Parameters<typeof remoteSite>[0]> = {}) =>
  remoteSite({
    serverURL: origin,
    collection: "site-clients",
    apiKey: SITE_KEY,
    privateHosts,
    ...options,
  }) as unknown as Reads;

const local = () => site(booted.payload) as unknown as Reads;

const both = async (method: Method, options: object) => {
  const expected: unknown = JSON.parse(JSON.stringify(await local()[method](options)));
  const actual = await remote()[method](options);
  expect(actual, `${method} ${JSON.stringify(options)}`).toEqual(expected);
  return actual as never;
};

const errorOf = async (run: () => Promise<unknown>) => {
  try {
    await run();
  } catch (error) {
    return error as Error & { status?: number };
  }
  throw new Error("expected the read to fail");
};

beforeAll(async () => {
  booted = await bootFixture({
    policy: {
      ...policy,
      collections: {
        ...policy.collections,
        pages: { ...policy.collections.pages, read: or(pagesRead, and(siteReads, published)) },
        customers: { ...policy.collections.customers, read: siteReads },
        "site-clients": {
          create: isAdmin,
          read: isAdmin,
          update: isAdmin,
          delete: isAdmin,
          admin: nobody,
        },
      },
      globals: { settings: { ...policy.globals.settings, read: siteReads } },
    } as never,
    extend: withRemoteFixture,
  });
  const { payload } = booted;
  await payload.create({
    collection: "site-clients" as "users",
    data: { enableAPIKey: true, apiKey: SITE_KEY } as never,
  });
  const customer = async (name: string) =>
    (
      await payload.create({
        collection: "customers",
        data: { email: `${name.toLowerCase()}@test.local`, name, password: "customer-pass-1" },
      })
    ).id;
  const ada = await customer("Ada");
  const bob = await customer("Bob");
  const page = async (data: Record<string, unknown>, draft = false) =>
    (
      await payload.create({
        collection: "pages",
        data: { _status: draft ? "draft" : "published", ...data } as never,
        draft,
      })
    ).id;
  ids = {
    ada,
    bob,
    alpha: await page({ title: "Alpha", owner: 2, author: ada, summary: "Hello" }),
    beta: await page({ title: "Beta", owner: 1, author: bob, summary: "Hi" }),
    gamma: await page({ title: "Gamma", owner: 2 }),
    delta: await page({ title: "Delta", owner: 1, author: ada }),
    edited: await page({ title: "Epsilon", owner: 3 }),
    draft: await page({ title: "Draft only" }, true),
  };
  await payload.update({
    collection: "pages",
    id: ids.alpha as number,
    locale: "de" as never,
    data: { summary: "Hallo" } as never,
  });
  await payload.update({
    collection: "pages",
    id: ids.edited as number,
    data: { title: "Epsilon edit" },
    draft: true,
  });
  await payload.updateGlobal({ slug: "settings", data: { siteName: "Site" } });
  ({ server, origin } = await listen((incoming, outgoing) => {
    void bridge(incoming, outgoing);
  }));
});

afterAll(async () => {
  if (server) {
    await close(server);
  }
  await booted?.cleanup();
});

describe("remoteSite gives the same answers as site()", () => {
  it("find", async () => {
    const all = await both("find", { collection: "pages" });
    expect((all as { totalDocs: number }).totalDocs).toBe(5);

    const nested = await both("find", {
      collection: "pages",
      where: {
        or: [
          { and: [{ owner: { equals: 2 } }, { title: { not_equals: "Gamma" } }] },
          { title: { in: ["Beta", "Nobody"] } },
        ],
      },
      sort: "title",
    });
    expect((nested as { docs: { title: string }[] }).docs.map((doc) => doc.title)).toEqual([
      "Alpha",
      "Beta",
    ]);

    for (const options of [
      { where: { title: { in: [] } } },
      { where: { author: { equals: null } } },
      { where: { owner: { greater_than: 1 } }, sort: "-title" },
      { sort: ["owner", "-title"] },
      { sort: "owner,title" },
      { sort: [] },
      { limit: 2, page: 2, sort: "title" },
      { limit: 0 },
      { pagination: false, sort: "-owner" },
      { select: { title: true } },
      { depth: 0 },
      { depth: 1, sort: "title" },
      { depth: 1, populate: { customers: { name: true } } },
      { locale: "de", sort: "title" },
      { locale: "de", fallbackLocale: false },
      { locale: "de", fallbackLocale: "none" },
      { locale: "all", select: { summary: true } },
      { locale: "de", where: { summary: { equals: "Hallo" } } },
    ]) {
      await both("find", { collection: "pages", ...options });
    }

    const populated = await both("find", { collection: "pages", depth: 1, sort: "title" });
    expect((populated as { docs: { author?: { name?: string } }[] }).docs[0]?.author?.name).toBe(
      "Ada"
    );
  });

  it("findByID and findByIDOrNull", async () => {
    const alpha = await both("findByID", {
      collection: "pages",
      id: ids.alpha,
      depth: 1,
      locale: "de",
      select: { title: true, summary: true, author: true },
      populate: { customers: { name: true } },
    });
    expect(alpha).toMatchObject({ summary: "Hallo", author: { name: "Ada" } });
    await both("findByID", {
      collection: "pages",
      id: ids.beta,
      locale: "de",
      fallbackLocale: "en",
    });
    await both("findByID", {
      collection: "customers",
      id: ids.ada,
      joins: { pages: { limit: 1 } },
    });
    await both("findByID", {
      collection: "customers",
      id: ids.ada,
      joins: { pages: { sort: "-title", where: { title: { not_equals: "Alpha" } } } },
    });
    await both("findByID", { collection: "customers", id: ids.bob, joins: { pages: false } });
    expect(await both("findByIDOrNull", { collection: "pages", id: 999_999 })).toBeNull();
    expect(await both("findByIDOrNull", { collection: "pages", id: ids.draft })).toBeNull();
    expect(await both("findByIDOrNull", { collection: "pages", id: ids.gamma })).toMatchObject({
      title: "Gamma",
    });
  });

  it("count", async () => {
    expect(await both("count", { collection: "pages" })).toEqual({ totalDocs: 5 });
    expect(await both("count", { collection: "pages", where: { owner: { equals: 1 } } })).toEqual({
      totalDocs: 2,
    });
    expect(
      await both("count", {
        collection: "pages",
        locale: "de",
        where: { summary: { equals: "Hallo" } },
      })
    ).toEqual({ totalDocs: 1 });
  });

  it("findGlobal", async () => {
    expect(await both("findGlobal", { slug: "settings" })).toMatchObject({ siteName: "Site" });
    await both("findGlobal", { slug: "settings", depth: 0 });
    await both("findGlobal", { slug: "settings", select: { siteName: true } });
    await both("findGlobal", { slug: "settings", locale: "de", fallbackLocale: "en" });
  });

  it("does not show a draft or the unpublished change of a published document", async () => {
    const titles = (await both("find", { collection: "pages", limit: 0 })) as {
      docs: { title: string }[];
    };
    expect(titles.docs.map((doc) => doc.title)).toContain("Epsilon");
    expect(titles.docs.map((doc) => doc.title)).not.toContain("Epsilon edit");
    expect(titles.docs.map((doc) => doc.title)).not.toContain("Draft only");
    expect(await both("findByID", { collection: "pages", id: ids.edited })).toMatchObject({
      title: "Epsilon",
    });
    expect(
      await both("count", { collection: "pages", where: { title: { equals: "Epsilon edit" } } })
    ).toEqual({ totalDocs: 0 });
  });

  it("fails the same way on a where Payload cannot query", async () => {
    const options = { collection: "pages", where: { nope: { equals: 1 } } };
    const expected = await errorOf(() => local().find(options));
    const actual = await errorOf(() => remote().find(options));

    expect(actual).toBeInstanceOf(APIError);
    expect([actual.status, actual.message]).toEqual([expected.status, expected.message]);
  });
});

describe("remoteSite refuses what it cannot send", () => {
  const refusals: [Method, object, RegExp][] = [
    ["find", { draft: true }, /cannot send "draft" over HTTP/u],
    ["findGlobal", { draft: true }, /cannot send "draft" over HTTP/u],
    ["find", { user: { id: 1, collection: "users" } }, /cannot send "user" over HTTP/u],
    ["count", { context: { preview: true } }, /cannot send "context" over HTTP/u],
    ["find", { context: [] }, /cannot send "context" over HTTP/u],
    ["find", { overrideAccess: false }, /remoteSite\(\) does not accept overrideAccess/u],
    ["findByID", { req: {} }, /remoteSite\(\) does not accept req/u],
    ["find", { showHiddenFields: true }, /remoteSite\(\) does not accept showHiddenFields/u],
    ["findGlobal", { disableErrors: true }, /remoteSite\(\) does not accept disableErrors/u],
    ["find", { trash: true }, /cannot send "trash" over HTTP/u],
    ["find", { includeLockStatus: true }, /cannot send "includeLockStatus" over HTTP/u],
    ["find", { toString: 1 }, /cannot send "toString" over HTTP/u],
    ["findByID", { where: { title: { equals: "Alpha" } } }, /cannot send "where" over HTTP/u],
    ["findByID", { sort: "title" }, /cannot send "sort" over HTTP/u],
    ["count", { depth: 1 }, /cannot send "depth" over HTTP/u],
    ["count", { fallbackLocale: "en" }, /cannot send "fallbackLocale" over HTTP/u],
    ["findGlobal", { joins: {} }, /cannot send "joins" over HTTP/u],
    ["findGlobal", { collection: "pages" }, /cannot send "collection" over HTTP/u],
  ];
  const targetOf = (method: Method) =>
    method === "findGlobal"
      ? { slug: "settings" }
      : method === "findByID" || method === "findByIDOrNull"
        ? { collection: "pages", id: ids.alpha }
        : { collection: "pages" };

  it("throws before sending, synchronously like site()", () => {
    const before = requested.length;
    for (const [method, extra, message] of refusals) {
      expect(() => remote()[method]({ ...targetOf(method), ...extra })).toThrow(message);
    }
    expect(requested.length).toBe(before);
  });

  it("rejects from findByIDOrNull, like site()", async () => {
    const before = requested.length;
    const options = { collection: "pages", id: ids.alpha, draft: true };

    await expect(local().findByIDOrNull({ ...options, overrideAccess: true })).rejects.toThrow(
      TypeError
    );
    await expect(remote().findByIDOrNull(options)).rejects.toThrow(/cannot send "draft"/u);
    expect(requested.length).toBe(before);
  });

  it("accepts user null, draft false and an empty context, with the same answer", async () => {
    const plain = await remote().find({ collection: "pages" });
    for (const extra of [{ user: null }, { user: undefined }, { draft: false }, { context: {} }]) {
      expect(await both("find", { collection: "pages", ...extra })).toEqual(plain);
    }
  });
});

describe("remoteSite errors", () => {
  it("throws Forbidden for a wrong key and a collection the key may not read", async () => {
    const wrong = remote({ apiKey: "wrong-key-0123456789" });

    const refused = await errorOf(() => wrong.find({ collection: "pages" }));
    expect(refused).toBeInstanceOf(Forbidden);
    expect(refused.status).toBe(403);
    expect(await wrong.findByIDOrNull({ collection: "pages", id: ids.alpha })).toBeNull();
    expect(await errorOf(() => remote().find({ collection: "users" }))).toBeInstanceOf(Forbidden);
  });

  it("throws NotFound for an unknown id, and keeps the id inside its path segment", async () => {
    expect(
      await errorOf(() => remote().findByID({ collection: "pages", id: 999_999 }))
    ).toBeInstanceOf(NotFound);
    expect(
      await errorOf(() => remote().findByID({ collection: "pages", id: "../../users/me" }))
    ).toBeInstanceOf(APIError);
    expect(requested.at(-1)).toBe("/api/pages/..%2F..%2Fusers%2Fme");
  });

  it("refuses to be created without a key, a collection or an http origin", () => {
    for (const options of [
      { apiKey: "" },
      { apiKey: "  " },
      { collection: "" },
      { serverURL: "not a url" },
      { serverURL: "ftp://cms.example.com" },
      { serverURL: "https://cms.example.com/api" },
      { serverURL: "https://user:secret@cms.example.com" },
    ]) {
      expect(() => remote(options)).toThrow(TypeError);
    }
  });

  it("never shows the key in an error", async () => {
    const messages = [
      (await errorOf(() => remote({ apiKey: `${SITE_KEY}-wrong` }).find({ collection: "pages" })))
        .message,
      (() => {
        try {
          remote({ apiKey: `${SITE_KEY}\nwith-a-line-break` });
        } catch (error) {
          return (error as Error).message;
        }
        throw new Error("expected remoteSite to throw");
      })(),
    ];
    for (const message of messages) {
      expect(message).not.toContain(SITE_KEY);
    }
  });

  it("contacts only the host of serverURL and never follows a redirect", async () => {
    const elsewhere = await listen((_incoming, outgoing) => {
      outgoing.writeHead(302, { location: `${origin}/api/pages` }).end();
    });
    try {
      const before = requested.length;
      const redirected = await errorOf(() =>
        remote({ serverURL: elsewhere.origin }).find({ collection: "pages" })
      );
      expect(redirected).toBeInstanceOf(APIError);
      expect(redirected.status).toBe(302);
      expect(requested.length).toBe(before);
    } finally {
      await close(elsewhere.server);
    }
  });

  it("refuses a loopback CMS unless privateHosts lists it", async () => {
    const before = requested.length;
    await expect(
      remote({ privateHosts: undefined }).find({ collection: "pages" })
    ).rejects.toMatchObject({ status: 400 });
    expect(requested.length).toBe(before);
  });
});

describe("onRead", () => {
  it("hears each read once, also a refused one and one without a response", async () => {
    const reads: object[] = [];
    const client = remote({ onRead: (read) => reads.push(read) });

    await client.find({ collection: "pages" });
    await client.findByIDOrNull({ collection: "pages", id: ids.draft });
    await client.count({ collection: "pages" });
    await client.findGlobal({ slug: "settings" });
    await errorOf(() => client.find({ collection: "users" }));
    const closed = await listen(() => undefined);
    await close(closed.server);
    const unreachable = remote({ serverURL: closed.origin, onRead: (read) => reads.push(read) });
    await errorOf(() => unreachable.count({ collection: "pages" }));

    const duration = expect.any(Number) as unknown;
    expect(reads).toEqual([
      { method: "find", slug: "pages", status: 200, durationMs: duration },
      { method: "findByID", slug: "pages", status: 404, durationMs: duration },
      { method: "count", slug: "pages", status: 200, durationMs: duration },
      { method: "findGlobal", slug: "settings", status: 200, durationMs: duration },
      { method: "find", slug: "users", status: 403, durationMs: duration },
      { method: "count", slug: "pages", status: 0, durationMs: duration },
    ]);
    for (const read of reads as { durationMs: number }[]) {
      expect(read.durationMs).toBeGreaterThanOrEqual(0);
    }
    expect(JSON.stringify(reads)).not.toContain(SITE_KEY);
  });

  it("does not fail the read when the listener throws or rejects", async () => {
    const throwing = remote({
      onRead: () => {
        throw new Error("listener failed");
      },
    });
    const rejecting = remote({
      onRead: () => Promise.reject(new Error("listener failed")) as never,
    });

    await expect(throwing.count({ collection: "pages" })).resolves.toEqual({ totalDocs: 5 });
    await expect(rejecting.count({ collection: "pages" })).resolves.toEqual({ totalDocs: 5 });
  });
});
