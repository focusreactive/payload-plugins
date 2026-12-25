import type {
  FlattenedField,
  PayloadRequest,
  SanitizedPermissions,
  SelectType,
  Where,
} from "payload";
import { vi } from "vitest";

import { viewerRoles } from "../src/roles";
import { savedViewsOf } from "../src/saved-view";
import type { AdminKitOptions, Range } from "../src/types";
import type { ListWindow, RowRead, ViewerList, ViewerListArgs } from "../src/viewer-list";

export type Doc = Record<string, unknown>;

export type Asked = {
  op: "count" | "rows" | "capped" | "distinct";
  args: ViewerListArgs;
  read?: RowRead | { select?: SelectType; maxRows?: number } | { field: string; limit: number };
};

const valuesAt = (value: unknown, path: string[]): unknown[] => {
  if (Array.isArray(value)) {
    return value.flatMap((item) => valuesAt(item, path));
  }
  const [head, ...rest] = path;
  if (head === undefined) {
    return [value];
  }
  if (value === null || typeof value !== "object") {
    return [];
  }
  return valuesAt((value as Doc)[head], rest);
};

const idOf = (value: unknown) =>
  value && typeof value === "object" ? String((value as Doc).id) : String(value);

const holds = (values: unknown[], operator: string, expected: unknown): boolean => {
  const present = values.filter((value) => value !== null && value !== undefined);
  switch (operator) {
    case "equals":
      return present.some((value) => idOf(value) === String(expected));
    case "not_equals":
      return !present.some((value) => idOf(value) === String(expected));
    case "in":
      return present.some((value) => (expected as unknown[]).map(String).includes(idOf(value)));
    case "exists":
      return present.length > 0 === Boolean(expected);
    case "greater_than_equal":
      return present.some((value) => String(value) >= String(expected));
    case "less_than":
      return present.some((value) => String(value) < String(expected));
    default:
      throw new Error(`memory viewer list: unsupported operator ${operator}`);
  }
};

export const matches = (doc: Doc, where: Where | undefined): boolean =>
  Object.entries(where ?? {}).every(([field, condition]) => {
    if (field === "and") {
      return (condition as Where[]).every((part) => matches(doc, part));
    }
    if (field === "or") {
      return (condition as Where[]).some((part) => matches(doc, part));
    }
    const values = valuesAt(doc, field.split("."));
    return Object.entries(condition as Record<string, unknown>).every(([operator, expected]) =>
      holds(values, operator, expected)
    );
  });

const between = ({ field, from, to }: ListWindow): Where => ({
  [field]: { greater_than_equal: from.toISOString(), less_than: to.toISOString() },
});

const sorted = (docs: Doc[], sort: RowRead["sort"]) => {
  const keys = (Array.isArray(sort) ? sort : sort ? [sort] : []).map((key) =>
    key.startsWith("-") ? { field: key.slice(1), order: -1 } : { field: key, order: 1 }
  );
  return [...docs].sort((a, b) => {
    for (const { field, order } of keys) {
      const left = String(a[field] ?? "");
      const right = String(b[field] ?? "");
      if (left !== right) {
        return left < right ? -order : order;
      }
    }
    return 0;
  });
};

const hrefArgs = (args: ViewerListArgs) =>
  JSON.stringify({
    ...args,
    window: args.window && {
      field: args.window.field,
      from: args.window.from.toISOString(),
      to: args.window.to.toISOString(),
    },
  });

const both = (left?: Where, right?: Where): Where | undefined =>
  left && right ? { and: [left, right] } : (left ?? right);

export const memoryLists = (
  rows: Record<string, Doc[]>,
  {
    fail = {},
    options = {},
  }: { fail?: Record<string, () => unknown>; options?: AdminKitOptions } = {}
) => {
  const asked: Asked[] = [];

  const open = (args: ViewerListArgs): ViewerList => {
    const read = (op: Asked["op"], detail?: Asked["read"]) => {
      asked.push({ op, args, ...(detail ? { read: detail } : {}) });
      const failure = fail[args.collection];
      if (failure) {
        throw failure();
      }
      return (rows[args.collection] ?? []).filter(
        (doc) =>
          matches(doc, args.savedView?.where) &&
          matches(doc, args.where) &&
          (args.draft !== false || (doc._status ?? "published") === "published") &&
          (!args.window || matches(doc, between(args.window)))
      );
    };

    return {
      collection: args.collection,
      href: `memory:${args.collection}?${hrefArgs(args)}`,
      hrefSortedBy: (sort) =>
        `memory:${args.collection}?${hrefArgs({ ...args, savedView: { id: "", ...args.savedView, sort } })}`,
      count: async () => read("count").length,
      rows: async (rowRead = {}) => {
        const found = sorted(read("rows", rowRead), rowRead.sort);
        const limit = rowRead.limit ?? 10;
        const start = ((rowRead.page ?? 1) - 1) * limit;
        return { docs: found.slice(start, start + limit), totalDocs: found.length };
      },
      capped: async (capped) => {
        const found = read("capped", capped);
        return found.length > (capped.maxRows ?? 10_000) ? undefined : found;
      },
      distinct: async (field, limit) => {
        const values = new Map<string, unknown>();
        for (const doc of read("distinct", { field, limit })) {
          const [value = null] = valuesAt(doc, field.split("."));
          values.set(idOf(value), value);
        }
        return [...values.values()].slice(0, limit);
      },
      narrow: (by) =>
        open({
          ...args,
          where: both(args.where, by.where),
          window: by.window ?? args.window,
          draft: by.draft ?? args.draft,
        }),
      documentHref: (id) => `memory:${args.collection}/${String(id)}`,
    };
  };

  const presets = () => rows["payload-query-presets"] ?? [];
  const lookups: { collection: string; title: string }[] = [];
  const probes: (string | number)[] = [];
  const savedViews = savedViewsOf({
    options,
    open,
    lookup: async ({ collection, title }) => {
      lookups.push({ collection, title });
      const [oldest] = sorted(
        presets().filter(
          (doc) =>
            doc.title === title && doc.relatedCollection === collection && doc.isShared === true
        ),
        "createdAt"
      );
      return oldest as { id: string | number; where?: Where } | undefined;
    },
    reads: async (id) => {
      probes.push(id);
      return presets().some((doc) => String(doc.id) === String(id));
    },
  });

  return { open, savedViews, asked, lookups, probes };
};

type CollectionStub = {
  useAsTitle?: string;
  drafts?: boolean;
  timestamps?: boolean;
  hidden?: boolean;
  label?: string;
  fields?: FlattenedField[];
};

export const configReq = ({
  collections = {},
  globals = [],
  options = {},
  custom = {},
  rows = {},
  query = {},
}: {
  collections?: Record<string, CollectionStub>;
  globals?: string[];
  options?: AdminKitOptions;
  custom?: Record<string, unknown>;
  rows?: Record<string, Doc[]>;
  query?: Record<string, unknown>;
} = {}) => {
  const configs = Object.entries(collections).map(([slug, stub]) => ({
    slug,
    labels: { singular: stub.label ?? slug, plural: `${stub.label ?? slug}s` },
    timestamps: stub.timestamps ?? true,
    versions: stub.drafts ? { drafts: true } : false,
    fields: stub.fields ?? [],
    flattenedFields: stub.fields ?? [],
    access: { read: () => true },
    admin: { useAsTitle: stub.useAsTitle, hidden: stub.hidden, pagination: { defaultLimit: 10 } },
  }));
  const find = vi.fn(async (args: { collection: string; where?: Where }) => {
    const docs = (rows[args.collection] ?? []).filter((doc) => matches(doc, args.where));
    return { docs, totalDocs: docs.length };
  });
  const payload = {
    config: {
      routes: { admin: "/admin" },
      admin: { user: "users" },
      collections: configs,
      globals: globals.map((slug) => ({ slug, label: `Global ${slug}` })),
      custom: { ...custom, adminKit: options },
    },
    collections: Object.fromEntries(configs.map((config) => [config.slug, { config }])),
    importMap: {},
    find,
    logger: { error: vi.fn() },
  };
  return {
    user: { id: "u1", collection: "users", role: "editor" },
    locale: "en",
    fallbackLocale: false,
    query,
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

const DAY = 24 * 60 * 60 * 1000;
const END = new Date("2026-12-03T00:00:00Z");

export const range = (days = 30, to = END): Range => {
  const from = new Date(to.getTime() - days * DAY);
  return { days, from, to, previous: { from: new Date(from.getTime() - days * DAY), to: from } };
};

export const daysBefore = (days: number, to = END) =>
  new Date(to.getTime() - days * DAY - 3_600_000).toISOString();

export const forbidden = () => Object.assign(new Error("Forbidden"), { status: 403 });

export const windowOf = (field: string, { from, to }: { from: Date; to: Date }) => ({
  field,
  from,
  to,
});

export const memoryContext = ({
  rows = {},
  collections = {},
  options = {},
  permissions,
  days = 30,
  key = "widget",
  fail,
  custom,
}: {
  rows?: Record<string, Doc[]>;
  collections?: NonNullable<Parameters<typeof configReq>[0]>["collections"];
  options?: AdminKitOptions;
  permissions?: SanitizedPermissions;
  days?: number;
  key?: string;
  fail?: Record<string, () => unknown>;
  custom?: Record<string, unknown>;
} = {}) => {
  const lists = memoryLists(rows, { fail, options });
  const req = configReq({ collections, options, rows, custom });
  return {
    req,
    roles: viewerRoles(options, req.user),
    permissions: permissions ?? readable(...Object.keys(collections)),
    range: range(days),
    options,
    key,
    lists: { open: lists.open, savedViews: lists.savedViews },
    asked: lists.asked,
  };
};

export const memoryHref = (href: string | undefined) => {
  const [path = "", json = "{}"] = (href ?? "").split("?");
  return { path, ...(JSON.parse(json) as Record<string, unknown>) };
};
