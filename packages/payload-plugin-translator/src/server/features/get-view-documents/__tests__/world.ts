import { vi } from "vitest";
import { QueryError, type CollectionSlug, type PayloadRequest, type Where } from "payload";

export type StoredDoc = {
  id: string | number;
  title: Record<string, string>;
  draftTitle?: Record<string, string>;
  readableBy?: string[];
};

export type CollectionWorld = {
  slug: string;
  docs: StoredDoc[];
  useAsTitle?: string;
  baseListFilter?: (args: Record<string, unknown>) => Where | null;
  listSearchableFields?: string[];
  rejectsField?: string;
};

type Condition = Record<string, Record<string, unknown>>;

const valueOf = (doc: StoredDoc, field: string, locale: string, draft: boolean): unknown => {
  if (field === "id") return doc.id;
  const title = draft ? (doc.draftTitle ?? doc.title) : doc.title;
  return title[locale];
};

const holds = (doc: StoredDoc, where: Where, locale: string, draft: boolean): boolean => {
  const entries = Object.entries(where);
  return entries.every(([key, condition]) => {
    if (key === "and") {
      return (condition as Where[]).every((one) => holds(doc, one, locale, draft));
    }
    if (key === "or") {
      return (condition as Where[]).some((one) => holds(doc, one, locale, draft));
    }
    const [[operator, expected]] = Object.entries(condition as Condition[string]);
    const actual = valueOf(doc, key, locale, draft);
    if (operator === "like") return String(actual ?? "").includes(String(expected));
    if (operator === "equals") return actual === expected;
    if (operator === "not_equals") return actual !== expected;
    if (operator === "in") return (expected as unknown[]).includes(actual);
    throw new Error(`the fake read does not know ${operator}`);
  });
};

export type FindArgs = {
  collection: string;
  where?: Where;
  draft?: boolean;
  locale?: string;
  fallbackLocale?: unknown;
  overrideAccess?: boolean;
  user?: { id: string } | null;
  limit?: number;
  page?: number;
  sort?: string;
  select?: Record<string, boolean>;
  trash?: boolean;
};

export const requestFor = (
  worlds: CollectionWorld[],
  body: unknown,
  over: {
    user?: { id: string } | null;
    slug?: string;
    localeOfTheUrl?: string;
    locales?: string[];
  } = {}
): { req: PayloadRequest; find: ReturnType<typeof vi.fn> } => {
  const find = vi.fn(async (args: FindArgs) => {
    const world = worlds.find((one) => one.slug === args.collection);
    if (!world) throw new Error("no such collection");
    const locale = args.locale ?? "en";
    const draft = args.draft === true;
    const whereText = JSON.stringify(args.where ?? {});
    if (world.rejectsField && whereText.includes(world.rejectsField)) {
      throw new QueryError([{ path: world.rejectsField }]);
    }
    const mayRead = (doc: StoredDoc): boolean =>
      args.overrideAccess !== false ||
      doc.readableBy === undefined ||
      doc.readableBy.includes(args.user?.id ?? "");
    const matching = world.docs
      .filter(mayRead)
      .filter((doc) => holds(doc, args.where ?? {}, locale, draft));
    const shown = matching.slice(0, args.limit ?? matching.length).map((doc) => {
      const stored = draft ? (doc.draftTitle ?? doc.title) : doc.title;
      const own = stored[locale];
      const title = args.fallbackLocale === false ? (own ?? null) : (own ?? stored.en ?? null);
      return { id: doc.id, ...(world.useAsTitle ? { [world.useAsTitle]: title } : {}) };
    });
    return { docs: shown, totalDocs: matching.length };
  });
  const req = {
    payload: {
      find,
      config: {
        localization: {
          defaultLocale: "en",
          locales: over.locales ?? ["en", "de"],
        },
        collections: worlds.map((world) => ({
          slug: world.slug,
          fields: [],
          admin: {
            useAsTitle: world.useAsTitle,
            baseListFilter: world.baseListFilter,
            listSearchableFields: world.listSearchableFields,
            pagination: { defaultLimit: 10 },
          },
        })),
      },
    },
    user: over.user === undefined ? { id: "anna" } : over.user,
    locale: over.localeOfTheUrl ?? "en",
    routeParams: { collection_slug: over.slug ?? worlds[0]?.slug },
    json: async () => body,
    headers: new Headers({ "content-type": "application/json" }),
  } as unknown as PayloadRequest;
  return { req, find };
};

export const AVAILABLE = (...slugs: string[]) => new Set(slugs as CollectionSlug[]);
