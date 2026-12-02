import type { PayloadRequest, SanitizedPermissions } from "payload";
import { vi } from "vitest";

import type { LegacyAdminKitOptions as AdminKitOptions } from "../src/types.js";

type Args = Record<string, unknown> & { collection?: string; where?: unknown };
type Result = { docs: unknown[]; totalDocs?: number };
type CollectionStub = {
  useAsTitle?: string;
  drafts?: boolean;
  timestamps?: boolean;
  hidden?: boolean;
  label?: string;
};

export const fakeReq = ({
  collections = {},
  globals = [],
  options = {},
  custom = {},
  find = () => ({ docs: [] }),
  findGlobal = () => null,
}: {
  collections?: Record<string, CollectionStub>;
  globals?: string[];
  options?: AdminKitOptions;
  custom?: Record<string, unknown>;
  find?: (args: Args) => Result;
  findGlobal?: (args: Args) => unknown;
} = {}) => {
  const configs = Object.entries(collections).map(([slug, stub]) => ({
    slug,
    labels: { singular: stub.label ?? slug, plural: `${stub.label ?? slug}s` },
    timestamps: stub.timestamps ?? true,
    versions: stub.drafts ? { drafts: true } : false,
    admin: { useAsTitle: stub.useAsTitle, hidden: stub.hidden, pagination: { defaultLimit: 10 } },
  }));
  const payload = {
    config: {
      routes: { admin: "/admin" },
      collections: configs,
      globals: globals.map((slug) => ({ slug, label: `Global ${slug}` })),
      custom: { ...custom, adminKit: options },
    },
    collections: Object.fromEntries(configs.map((config) => [config.slug, { config }])),
    find: vi.fn(async (args: Args) => {
      const result = find(args);
      return { totalDocs: result.docs.length, ...result };
    }),
    count: vi.fn(async () => ({ totalDocs: 0 })),
    findGlobal: vi.fn(async (args: Args) => findGlobal(args)),
    logger: { error: vi.fn() },
  };
  return {
    user: { id: "u1", collection: "users", role: "editor" },
    locale: "en",
    fallbackLocale: false,
    i18n: {
      language: "en",
      fallbackLanguage: "en",
      t: (key: string, vars?: Record<string, unknown>) =>
        vars ? `${key} ${JSON.stringify(vars)}` : key,
    },
    payload,
  } as unknown as PayloadRequest & { payload: typeof payload };
};

export const readable = (...slugs: string[]) =>
  ({
    collections: Object.fromEntries(
      slugs.map((slug) => [slug, { read: true, create: true, update: true }])
    ),
    globals: {
      header: { read: true, update: true },
      footer: { read: true, update: true },
    },
  }) as unknown as SanitizedPermissions;

export const page = (args: Args, rows: unknown[]) => {
  const size = Number(args.limit ?? rows.length);
  const from = (Number(args.page ?? 1) - 1) * size;
  return rows.slice(from, from + size);
};

export const calls = (req: { payload: { find: { mock: { calls: unknown[][] } } } }) =>
  req.payload.find.mock.calls.map(([args]) => args as Args);

export const idsIn = (args: Args): string[] =>
  ((args.where as { id?: { in?: string[] } } | undefined)?.id?.in ?? []).map(String);
