import type { PayloadRequest } from "payload";
import { describe, expect, it, vi } from "vitest";

import { canReadGlobal, presetWhere, readRange, startRange } from "../src/data.js";

type Call = Record<string, unknown>;
type CollectionStub = { versions?: { drafts?: boolean } };

const fakeReq = ({
  collections = {},
  docs = [],
  totalDocs = 0,
  global,
}: {
  collections?: Record<string, CollectionStub>;
  docs?: unknown[];
  totalDocs?: number;
  global?: () => unknown;
} = {}) => {
  const calls: { op: string; args: Call }[] = [];
  const req = {
    user: { id: "u1", collection: "users" },
    locale: "en",
    fallbackLocale: false,
  } as unknown as PayloadRequest & { calls: typeof calls };
  // Payload's createLocalReq writes both onto the request it is handed, on every call.
  const writeLocale = (args: Call) => {
    Object.assign(req, { locale: args.locale ?? "en", fallbackLocale: args.fallbackLocale });
  };
  const payload = {
    collections: Object.fromEntries(
      Object.entries(collections).map(([slug, config]) => [
        slug,
        {
          config: {
            ...config,
            admin: { pagination: { defaultLimit: 10 } },
          },
        },
      ])
    ),
    find: vi.fn(async (args: Call) => {
      calls.push({ op: "find", args });
      await Promise.resolve();
      writeLocale(args);
      return { docs, totalDocs };
    }),
    count: vi.fn(async (args: Call) => {
      calls.push({ op: "count", args });
      await Promise.resolve();
      writeLocale(args);
      return { totalDocs };
    }),
    findGlobal: vi.fn(async (args: Call) => {
      calls.push({ op: "findGlobal", args });
      return global ? global() : {};
    }),
  };
  Object.assign(req, { payload, calls });
  return req;
};

const forced = (req: PayloadRequest) => ({
  overrideAccess: false,
  req,
  user: req.user,
  locale: "en",
  fallbackLocale: false,
});

describe("presetWhere", () => {
  it("matches the shared presets with the queue's title on its collection", () => {
    expect(presetWhere({ collection: "pages", preset: "In review" })).toEqual({
      and: [
        { title: { equals: "In review" } },
        { relatedCollection: { equals: "pages" } },
        { isShared: { equals: true } },
      ],
    });
  });
});

describe("canReadGlobal", () => {
  it("is true when findGlobal returns a document", async () => {
    const req = fakeReq({ global: () => ({ id: 1, title: "Header" }) });
    expect(await canReadGlobal(req, "header")).toBe(true);
    expect(req.calls[0]).toMatchObject({
      op: "findGlobal",
      args: { slug: "header", depth: 0, disableErrors: true, ...forced(req) },
    });
  });

  it("is true for a readable global that was never saved", async () => {
    expect(await canReadGlobal(fakeReq({ global: () => ({}) }), "header")).toBe(true);
  });

  it("is false when the read matches no row or is refused", async () => {
    expect(await canReadGlobal(fakeReq({ global: () => null }), "header")).toBe(false);
  });

  it("lets a failing read reject instead of hiding it as unreadable", async () => {
    const failing = fakeReq({
      global: () => {
        throw new Error("database is down");
      },
    });
    await expect(canReadGlobal(failing, "header")).rejects.toThrow("database is down");
  });
});

describe("startRange", () => {
  const opened = (options: Parameters<typeof startRange>[0]) =>
    readRange({ query: {} } as unknown as PayloadRequest, options).days;

  it("opens on a chip the ranges offer", () => {
    expect(opened({ ranges: [7, 14, 28] })).toBe(7);
    expect(opened({ ranges: [7, 30, 90] })).toBe(30);
    expect(opened({ ranges: [7, 14, 28], defaultRange: 14 })).toBe(14);
    expect(opened({ ranges: [7, 14, 28], defaultRange: 30 })).toBe(7);
    expect(opened({ ranges: [7, 30], defaultRange: 90 })).toBe(30);
  });

  it("keeps the default of 30 days without ranges", () => {
    expect(startRange()).toBe(30);
    expect(startRange({ defaultRange: 90 })).toBe(90);
    expect(startRange({ ranges: [] })).toBe(30);
  });
});
