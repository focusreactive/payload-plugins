import { caller } from "@focus-reactive/payload-plugin-guard";
import {
  Forbidden,
  type PaginatedDocs,
  type Payload,
  type PayloadRequest,
  type SelectType,
  type Where,
} from "payload";
import { combineWhereConstraints, formatAdminURL } from "payload/shared";

import { MAX_ROWS } from "./constants";
import { hasQueue, kitOptions } from "./options";
import { keyOf, segments, selectOf, valuesAt } from "./paths";

export type ListWindow = { field: string; from: Date; to: Date };

export type ViewerListArgs = {
  collection: string;
  where?: Where;
  window?: ListWindow;
  draft?: boolean;
  savedView?: { id: string | number; where?: Where; sort?: string };
};

export type Narrowing = Pick<ViewerListArgs, "where" | "window" | "draft">;

export type RowRead = {
  sort?: string | string[];
  limit?: number;
  page?: number;
  depth?: number;
  select?: SelectType;
};

export type ViewerList = {
  readonly collection: string;
  readonly href: string;
  hrefSortedBy(sort: string): string;
  count(): Promise<number>;
  rows(read?: RowRead): Promise<{ docs: Record<string, unknown>[]; totalDocs: number }>;
  capped(read: {
    select?: SelectType;
    maxRows?: number;
  }): Promise<Record<string, unknown>[] | undefined>;
  distinct(field: string, limit: number): Promise<unknown[]>;
  narrow(by: Narrowing): ViewerList;
  documentHref(id: string | number): string;
};

type ViewerForced =
  | "disableErrors"
  | "fallbackLocale"
  | "locale"
  | "overrideAccess"
  | "req"
  | "showHiddenFields"
  | "user";
type FindArgs = Parameters<Payload["find"]>[0];

export const viewerLocale = (req: PayloadRequest) => ({
  locale: req.locale ?? undefined,
  fallbackLocale: req.fallbackLocale,
});

// caller() answers a refused read with an empty page or 0; a widget has to say "no access" instead.
const assertReadable = async (req: PayloadRequest, collection: string) => {
  if (!(await req.payload.collections[collection]?.config.access.read({ req }))) {
    throw new Forbidden(req.t);
  }
};

export const findAsViewer = async (
  req: PayloadRequest,
  args: Omit<FindArgs, ViewerForced>
): Promise<PaginatedDocs> => {
  await assertReadable(req, args.collection);
  return caller(req).find({ ...args, ...viewerLocale(req) });
};

// combineWhereConstraints spreads a where's `and` list and drops the keys beside it.
const andOnly = (where: Where): Where => {
  const { and, ...rest } = where;
  return Array.isArray(and) && Object.keys(rest).length > 0 ? { and: [...and, rest] } : where;
};

export const allOf = (...wheres: (Where | undefined)[]): Where | undefined => {
  const present = wheres
    .filter((where): where is Where => where !== undefined && Object.keys(where).length > 0)
    .map(andOnly);
  return present.length > 1 ? combineWhereConstraints(present) : present[0];
};

// Payload's filter panel draws one row per field object, so each bound gets its own.
const between = ({ field, from, to }: ListWindow): Where => ({
  and: [
    { [field]: { greater_than_equal: from.toISOString() } },
    { [field]: { less_than: to.toISOString() } },
  ],
});

const baseFilterOf = async (req: PayloadRequest, collection: string) => {
  const config = req.payload.collections[collection]?.config;
  const baseFilter = config?.admin?.baseFilter ?? config?.admin?.baseListFilter;
  if (!(config && baseFilter)) {
    return undefined;
  }
  const base = await baseFilter({
    limit: config.admin.pagination?.defaultLimit,
    page: 0,
    req,
    sort: typeof config.defaultSort === "string" ? config.defaultSort : undefined,
  } as Parameters<typeof baseFilter>[0]);
  return base ?? undefined;
};

const queryPairs = (value: unknown, prefix: string): string[] => {
  if (value === null || value === undefined) {
    return [];
  }
  if (typeof value === "object") {
    return Object.entries(value).flatMap(([key, item]) => queryPairs(item, `${prefix}[${key}]`));
  }
  return [`${encodeURIComponent(prefix)}=${encodeURIComponent(String(value))}`];
};

// Payload parses the list URL with qs (depth 10, arrayLimit 20); a deeper where is cut short.
const QS_DEPTH = 10;
const QS_ARRAY_LIMIT = 20;

const fitsQuery = (value: unknown, depth = 0): boolean => {
  if (value === null || typeof value !== "object") {
    return true;
  }
  if (depth >= QS_DEPTH || (Array.isArray(value) && value.length > QS_ARRAY_LIMIT)) {
    return false;
  }
  return Object.values(value).every((item) => fitsQuery(item, depth + 1));
};

const withinLimit = (branches: Where[][] | undefined) =>
  branches === undefined || branches.length > QS_ARRAY_LIMIT ? undefined : branches;

const product = (parts: (Where[][] | undefined)[]): Where[][] | undefined =>
  parts.reduce<Where[][] | undefined>(
    (branches, alternatives) =>
      branches &&
      alternatives &&
      withinLimit(
        branches.flatMap((branch) => alternatives.map((alternative) => [...branch, ...alternative]))
      ),
    [[]]
  );

const branchesOf = (where: Where): Where[][] | undefined =>
  product(
    Object.entries(where).map(([key, value]) => {
      if (key === "or" && Array.isArray(value)) {
        const items = value.map(branchesOf);
        if (!items.every((item) => item !== undefined)) {
          return undefined;
        }
        const kept = items.flat().filter((branch) => branch.length > 0);
        return kept.length > 0 ? withinLimit(kept) : [[]];
      }
      if (key === "and" && Array.isArray(value)) {
        return product(value.map(branchesOf));
      }
      return [[{ [key]: value } as Where]];
    })
  );

// Payload's filter panel reads only `or` of `and` lists of field conditions; any other nesting empties it.
const builderShape = (where: Where): Where | undefined => {
  const branches = branchesOf(where);
  if (!branches) {
    return undefined;
  }
  const distinct = branches.map((branch) => [
    ...new Map(branch.map((condition) => [JSON.stringify(condition), condition])).values(),
  ]);
  const [only] = distinct;
  return only && distinct.length === 1 ? { and: only } : { or: distinct.map((and) => ({ and })) };
};

const listHref = (req: PayloadRequest, args: ViewerListArgs, sortedBy?: string): string => {
  const list = formatAdminURL({
    adminRoute: req.payload.config.routes.admin,
    path: `/collections/${args.collection}`,
  });
  const id = args.savedView?.id ?? "";
  const sort = sortedBy ?? args.savedView?.sort ?? "";
  const preset = `preset=${encodeURIComponent(String(id))}`;
  // Payload stores the last ?sort= per list, so a queue's order stays until a link sends another.
  const order =
    sort || hasQueue(kitOptions(req.payload.config), args.collection)
      ? [`sort=${encodeURIComponent(sort)}`]
      : [];

  const narrowed = args.where !== undefined || args.window !== undefined;
  const counted = narrowed
    ? allOf(args.savedView?.where, args.where, args.window && between(args.window))
    : undefined;
  const where = counted && builderShape(counted);
  if (!(where && fitsQuery(where))) {
    return `${list}?${[preset, ...order].join("&")}`;
  }
  return `${list}?${[preset, ...queryPairs(where, "where"), ...order].join("&")}`;
};

const distinctIn = (docs: Record<string, unknown>[], field: string) => {
  const values = new Map<string, unknown>();
  for (const doc of docs) {
    const found = valuesAt(doc, segments(field));
    for (const value of found.length > 0 ? found : [null]) {
      if (!values.has(keyOf(value))) {
        values.set(keyOf(value), value);
      }
    }
  }
  return [...values.values()];
};

const PUBLISHED: Where = { _status: { equals: "published" } };

const build = (
  req: PayloadRequest,
  asked: ViewerListArgs,
  base: () => Promise<Where | undefined>
): ViewerList => {
  const { collection } = asked;
  const hasDrafts = Boolean(req.payload.collections[collection]?.config.versions?.drafts);
  const draft = asked.draft ?? hasDrafts;
  // draft: false alone still returns documents that were never published.
  const args = hasDrafts && !draft ? { ...asked, where: allOf(asked.where, PUBLISHED) } : asked;

  const documents = async () =>
    allOf(args.savedView?.where, args.where, args.window && between(args.window), await base());
  const find = async (read: Omit<FindArgs, "collection" | "where" | "draft">) =>
    (await findAsViewer(req, {
      ...read,
      collection,
      where: await documents(),
      draft,
    })) as PaginatedDocs<Record<string, unknown>>;

  const capped: ViewerList["capped"] = async ({ select, maxRows = MAX_ROWS }) => {
    const { docs } = await find({ select, depth: 0, pagination: false, limit: maxRows + 1 });
    return docs.length > maxRows ? undefined : docs;
  };

  const publishedDistinct = async (field: string, limit: number) => {
    const { values } = await req.payload.findDistinct({
      collection: collection as never,
      field: field as never,
      where: await documents(),
      limit,
      depth: 0,
      ...viewerLocale(req),
      req,
      user: req.user,
      overrideAccess: false,
    });
    return values.map((row) => (row as Record<string, unknown>)[field]);
  };

  // Payload's findDistinct reads the main table, not the latest drafts that rows() returns.
  const draftDistinct = async (field: string, limit: number) => {
    const { docs } = await find({
      select: selectOf([field]),
      sort: field,
      depth: 0,
      pagination: false,
      limit: MAX_ROWS + 1,
    });
    return docs.length > MAX_ROWS
      ? publishedDistinct(field, limit)
      : distinctIn(docs, field).slice(0, limit);
  };

  return {
    collection,
    href: listHref(req, args),
    hrefSortedBy: (sort) => listHref(req, args, sort),
    count: async () => {
      if (draft) {
        return (await find({ limit: 1, depth: 0 })).totalDocs;
      }
      await assertReadable(req, collection);
      const { totalDocs } = await caller(req).count({
        collection,
        where: await documents(),
        ...viewerLocale(req),
      });
      return totalDocs;
    },
    rows: async (read = {}) => {
      const { docs, totalDocs } = await find(read);
      return { docs, totalDocs };
    },
    capped,
    distinct: (field, limit) =>
      draft ? draftDistinct(field, limit) : publishedDistinct(field, limit),
    narrow: (by) =>
      build(
        req,
        {
          ...asked,
          where: allOf(asked.where, by.where),
          window: by.window ?? asked.window,
          draft: by.draft ?? asked.draft,
        },
        base
      ),
    documentHref: (id) =>
      formatAdminURL({
        adminRoute: req.payload.config.routes.admin,
        path: `/collections/${collection}/${encodeURIComponent(String(id))}`,
      }),
  };
};

export const viewerList = (req: PayloadRequest, args: ViewerListArgs): ViewerList => {
  let base: Promise<Where | undefined> | undefined;
  return build(req, args, () => {
    base ??= baseFilterOf(req, args.collection);
    return base;
  });
};
