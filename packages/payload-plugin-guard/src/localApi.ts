import {
  Forbidden,
  NotFound,
  type BasePayload,
  type CollectionSlug,
  type GlobalSlug,
  type PayloadRequest,
  type TypedCollectionSelect,
  type TypedGlobalSelect,
  type Where,
} from "payload";

import { assertNotFailed } from "./boot";
import { type PublishedFieldValue, updatePublishedWithoutDraft } from "./publishedFields";
import type { PluginDescriptor } from "./descriptor";
import { registry } from "./registry";
import { deleteRows, insertRow, type Row, updateRowIf } from "./rows";

declare const local: BasePayload;
declare const SYSTEM: unique symbol;

type Forced = "overrideAccess" | "user" | "req" | "showHiddenFields" | "disableErrors";
type Strip<T> = T extends unknown ? Omit<T, Forced> & { [K in Forced]?: never } : never;
type ByID<T> = Omit<T, "id" | "where"> & { id: number | string; where?: never };

type Sel<S extends CollectionSlug> = TypedCollectionSelect[S];
type GSel<S extends GlobalSlug> = TypedGlobalSelect[S];

type FindOptions<S extends CollectionSlug, T extends Sel<S>> = Parameters<
  typeof local.find<S, T, boolean>
>[0];
type FindByIDOptions<S extends CollectionSlug, T extends Sel<S>> = Parameters<
  typeof local.findByID<S, false, T>
>[0];
type CreateOptions<S extends CollectionSlug, T extends Sel<S>> = Parameters<
  typeof local.create<S, T>
>[0];
type DuplicateOptions<S extends CollectionSlug, T extends Sel<S>> = Parameters<
  typeof local.duplicate<S, T>
>[0];
type UpdateOptions<S extends CollectionSlug, T extends Sel<S>> = ByID<
  Parameters<typeof local.update<S, T>>[0]
>;
type DeleteOptions<S extends CollectionSlug, T extends Sel<S>> = ByID<
  Parameters<typeof local.delete<S, T>>[0]
>;
type CountOptions<S extends CollectionSlug> = Parameters<typeof local.count<S>>[0];
type FindGlobalOptions<S extends GlobalSlug, T extends GSel<S>> = Parameters<
  typeof local.findGlobal<S, T>
>[0];
type UpdateGlobalOptions<S extends GlobalSlug, T extends GSel<S>> = Parameters<
  typeof local.updateGlobal<S, T>
>[0];

type FindVersionsOptions<S extends CollectionSlug> = Parameters<typeof local.findVersions<S>>[0];
type FindVersionByIDOptions<S extends CollectionSlug> = Parameters<
  typeof local.findVersionByID<S>
>[0];
type RestoreVersionOptions<S extends CollectionSlug> = Parameters<
  typeof local.restoreVersion<S>
>[0];
type FindGlobalVersionsOptions<S extends GlobalSlug> = Parameters<
  typeof local.findGlobalVersions<S>
>[0];
type Versions<S extends CollectionSlug> = Awaited<ReturnType<typeof local.findVersions<S>>>;
type Version<S extends CollectionSlug> = Awaited<ReturnType<typeof local.findVersionByID<S>>>;
type GlobalVersions<S extends GlobalSlug> = Awaited<ReturnType<typeof local.findGlobalVersions<S>>>;

type Doc<S extends CollectionSlug, T extends Sel<S>> = Awaited<
  ReturnType<typeof local.findByID<S, false, T>>
>;
type FindResult<S extends CollectionSlug, T extends Sel<S>> = Awaited<
  ReturnType<typeof local.find<S, T, boolean>>
>;
type GlobalDoc<S extends GlobalSlug, T extends GSel<S>> = Awaited<
  ReturnType<typeof local.findGlobal<S, T>>
>;

export type CallerOperation = "create" | "read" | "update" | "delete";

export interface Caller {
  find<S extends CollectionSlug, T extends Sel<S> = Sel<S>>(
    options: { collection: S } & Strip<FindOptions<S, T>>
  ): Promise<FindResult<S, T>>;
  findByID<S extends CollectionSlug, T extends Sel<S> = Sel<S>>(
    options: { collection: S } & Strip<FindByIDOptions<S, T>>
  ): Promise<Doc<S, T>>;
  /** Like `findByID`, but `null` for a document that is missing or that the caller may not read. */
  findByIDOrNull<S extends CollectionSlug, T extends Sel<S> = Sel<S>>(
    options: { collection: S } & Strip<FindByIDOptions<S, T>>
  ): Promise<Doc<S, T> | null>;
  create<S extends CollectionSlug, T extends Sel<S> = Sel<S>>(
    options: { collection: S } & Strip<CreateOptions<S, T>>
  ): Promise<Doc<S, T> | null>;
  update<S extends CollectionSlug, T extends Sel<S> = Sel<S>>(
    options: { collection: S } & Strip<UpdateOptions<S, T>>
  ): Promise<Doc<S, T> | null>;
  duplicate<S extends CollectionSlug, T extends Sel<S> = Sel<S>>(
    options: { collection: S } & Strip<DuplicateOptions<S, T>>
  ): Promise<Doc<S, T> | null>;
  delete<S extends CollectionSlug>(
    options: { collection: S } & Strip<DeleteOptions<S, Sel<S>>>
  ): Promise<{ id: number | string }>;
  count<S extends CollectionSlug>(
    options: { collection: S } & Strip<CountOptions<S>>
  ): Promise<{ totalDocs: number }>;
  findGlobal<S extends GlobalSlug, T extends GSel<S> = GSel<S>>(
    options: { slug: S } & Strip<FindGlobalOptions<S, T>>
  ): Promise<GlobalDoc<S, T>>;
  /** Like `findGlobal`, but `null` when the caller may not read the global. */
  findGlobalOrNull<S extends GlobalSlug, T extends GSel<S> = GSel<S>>(
    options: { slug: S } & Strip<FindGlobalOptions<S, T>>
  ): Promise<GlobalDoc<S, T> | null>;
  updateGlobal<S extends GlobalSlug, T extends GSel<S> = GSel<S>>(
    options: { slug: S } & Strip<UpdateGlobalOptions<S, T>>
  ): Promise<GlobalDoc<S, T> | null>;
  findVersions<S extends CollectionSlug>(
    options: { collection: S } & Strip<FindVersionsOptions<S>>
  ): Promise<Versions<S>>;
  findVersionByID<S extends CollectionSlug>(
    options: { collection: S } & Strip<FindVersionByIDOptions<S>>
  ): Promise<Version<S>>;
  restoreVersion<S extends CollectionSlug>(
    options: { collection: S } & Strip<RestoreVersionOptions<S>>
  ): Promise<Doc<S, Sel<S>> | null>;
  findGlobalVersions<S extends GlobalSlug>(
    options: { slug: S } & Strip<FindGlobalVersionsOptions<S>>
  ): Promise<GlobalVersions<S>>;
  can(
    operation: CallerOperation,
    target: { collection: CollectionSlug; id?: number | string }
  ): Promise<boolean>;
}

type Branded<T> = T & { readonly [SYSTEM]: true };
export type SystemResult<T> = T extends { docs: (infer D)[] }
  ? Branded<Omit<T, "docs"> & { docs: Branded<D>[] }>
  : Branded<T>;

type SystemStrip<T> = T extends unknown
  ? Omit<T, Exclude<Forced, "showHiddenFields">> & {
      [K in Exclude<Forced, "showHiddenFields">]?: never;
    }
  : never;

export interface System<A extends string> {
  find<S extends A & CollectionSlug, T extends Sel<S> = Sel<S>>(
    options: { collection: S } & SystemStrip<FindOptions<S, T>>
  ): Promise<SystemResult<FindResult<S, T>>>;
  findByID<S extends A & CollectionSlug, T extends Sel<S> = Sel<S>>(
    options: { collection: S } & SystemStrip<FindByIDOptions<S, T>>
  ): Promise<SystemResult<Doc<S, T>>>;
  /** Like `findByID`, but `null` for a missing document. */
  findByIDOrNull<S extends A & CollectionSlug, T extends Sel<S> = Sel<S>>(
    options: { collection: S } & SystemStrip<FindByIDOptions<S, T>>
  ): Promise<SystemResult<Doc<S, T>> | null>;
  create<S extends A & CollectionSlug, T extends Sel<S> = Sel<S>>(
    options: { collection: S } & SystemStrip<CreateOptions<S, T>>
  ): Promise<SystemResult<Doc<S, T>>>;
  update<S extends A & CollectionSlug, T extends Sel<S> = Sel<S>>(
    options: { collection: S } & SystemStrip<UpdateOptions<S, T>>
  ): Promise<SystemResult<Doc<S, T>>>;
  delete<S extends A & CollectionSlug, T extends Sel<S> = Sel<S>>(
    options: { collection: S } & SystemStrip<DeleteOptions<S, T>>
  ): Promise<SystemResult<Doc<S, T>>>;
  count<S extends A & CollectionSlug>(
    options: { collection: S } & SystemStrip<CountOptions<S>>
  ): Promise<{ totalDocs: number }>;
  findGlobal<S extends A & GlobalSlug, T extends GSel<S> = GSel<S>>(
    options: { slug: S } & SystemStrip<FindGlobalOptions<S, T>>
  ): Promise<SystemResult<GlobalDoc<S, T>>>;
  updateGlobal<S extends A & GlobalSlug, T extends GSel<S> = GSel<S>>(
    options: { slug: S } & SystemStrip<UpdateGlobalOptions<S, T>>
  ): Promise<SystemResult<GlobalDoc<S, T>>>;
  findVersions<S extends A & CollectionSlug>(
    options: { collection: S } & SystemStrip<FindVersionsOptions<S>>
  ): Promise<SystemResult<Versions<S>>>;
  findVersionByID<S extends A & CollectionSlug>(
    options: { collection: S } & SystemStrip<FindVersionByIDOptions<S>>
  ): Promise<SystemResult<Version<S>>>;
  restoreVersion<S extends A & CollectionSlug>(
    options: { collection: S } & SystemStrip<RestoreVersionOptions<S>>
  ): Promise<SystemResult<Doc<S, Sel<S>>>>;
  findGlobalVersions<S extends A & GlobalSlug>(
    options: { slug: S } & SystemStrip<FindGlobalVersionsOptions<S>>
  ): Promise<SystemResult<GlobalVersions<S>>>;
  /** Sets scalar fields on the published document and leaves its draft alone; false when the document has no published version. */
  updatePublishedWithoutDraft<S extends A & CollectionSlug>(options: {
    collection: S;
    id: number | string;
    data: Record<string, PublishedFieldValue>;
  }): Promise<boolean>;
  /** Inserts one row of a collection the calling plugin owns and locks `create`, through the adapter: no hooks, validation or access. */
  insertRow<S extends A & CollectionSlug>(options: { collection: S; data: Row }): Promise<void>;
  /** Updates the row with `id` only while it also matches `where`, in one statement; `null` when it no longer matches. */
  updateRowIf<S extends A & CollectionSlug>(options: {
    collection: S;
    id: number | string;
    where?: Where;
    data: Row;
  }): Promise<SystemResult<Row> | null>;
  /** Deletes the rows matching `where` of a collection the calling plugin owns and locks `delete`, through the adapter. */
  deleteRows<S extends A & CollectionSlug>(options: { collection: S; where: Where }): Promise<void>;
}

type Unbranded<T> = T extends (...args: never[]) => unknown
  ? T
  : T extends readonly (infer E)[]
    ? Unbranded<E>[]
    : T extends object
      ? { [K in keyof T as K extends typeof SYSTEM ? never : K]: Unbranded<T[K]> }
      : T;

type Depth = [never, 0, 1, 2, 3, 4, 5];
export type HasSystemBrand<T, D extends number = 6> = [D] extends [never]
  ? false
  : T extends Response
    ? false
    : T extends { readonly [SYSTEM]: true }
      ? true
      : T extends readonly (infer E)[]
        ? HasSystemBrand<E, Depth[D]>
        : T extends object
          ? true extends { [K in keyof T]-?: HasSystemBrand<T[K], Depth[D]> }[keyof T]
            ? true
            : false
          : false;

type AnyOptions = Record<string, unknown> & { collection?: string; slug?: string };
type Api = Record<
  | "find"
  | "findByID"
  | "create"
  | "update"
  | "duplicate"
  | "delete"
  | "count"
  | "findGlobal"
  | "updateGlobal"
  | "findVersions"
  | "findVersionByID"
  | "restoreVersion"
  | "findGlobalVersions",
  (options: AnyOptions) => Promise<unknown>
>;

const FORCED_KEYS: ReadonlySet<string> = new Set([
  "overrideAccess",
  "user",
  "req",
  "showHiddenFields",
  "disableErrors",
]);

const strip = (options: AnyOptions, keep: readonly string[] = []) =>
  Object.fromEntries(
    Object.entries(options).filter(([key]) => keep.includes(key) || !FORCED_KEYS.has(key))
  );

const isObject = (value: unknown): value is object => typeof value === "object" && value !== null;

const brand = <T>(value: T, seen = new Set<object>()): T => {
  if (isObject(value) && !seen.has(value)) {
    seen.add(value);
    registry.branded.add(value);
    for (const child of Object.values(value)) {
      brand(child, seen);
    }
  }
  return value;
};

export const carriesSystemBrand = (value: unknown, seen = new Set<object>()): boolean => {
  if (!isObject(value) || seen.has(value)) {
    return false;
  }
  if (registry.branded.has(value)) {
    return true;
  }
  seen.add(value);
  return Object.values(value).some((child) => carriesSystemBrand(child, seen));
};

export const project = <T, R>(value: T, projection: (value: Unbranded<T>) => R): Unbranded<R> =>
  structuredClone(projection(value as Unbranded<T>)) as Unbranded<R>;

const emptyPage = (options: AnyOptions) => ({
  docs: [],
  hasNextPage: false,
  hasPrevPage: false,
  limit: options.limit ?? 10,
  nextPage: null,
  page: 1,
  pagingCounter: 1,
  prevPage: null,
  totalDocs: 0,
  totalPages: 1,
});

const READ_BACK_KEYS = ["depth", "locale", "fallbackLocale", "draft", "select", "populate"];

const readBackOptions = (options: AnyOptions) =>
  Object.fromEntries(READ_BACK_KEYS.map((key) => [key, options[key]]));

const BY_ID_ONLY: ReadonlySet<string> = new Set(["update", "delete"]);

const assertByID = (method: string, options: AnyOptions) => {
  if (BY_ID_ONLY.has(method) && (options.id === undefined || "where" in options)) {
    throw new TypeError(`[guard] ${method}() takes an id; bulk writes are not supported`);
  }
};

const whenForbidden = async <T, F>(run: () => Promise<T>, instead: () => F): Promise<T | F> => {
  try {
    return await run();
  } catch (error) {
    if (error instanceof Forbidden) {
      return instead();
    }
    throw error;
  }
};

const orNull = async <T>(run: () => Promise<T>) => {
  try {
    return await run();
  } catch (error) {
    if (error instanceof Forbidden || error instanceof NotFound) {
      return null;
    }
    throw error;
  }
};

const can = async (
  req: PayloadRequest,
  operation: CallerOperation,
  { collection, id }: { collection: string; id?: number | string }
) => {
  const access = req.payload.collections[collection as CollectionSlug]?.config.access[operation] as
    | ((args: { req: PayloadRequest; id?: number | string }) => unknown)
    | undefined;
  const result = await access?.({ req, id });
  if (result === true) {
    return true;
  }
  if (!isObject(result) || id === undefined) {
    return false;
  }
  const { totalDocs } = await req.payload.count({
    collection: collection as CollectionSlug,
    where: { and: [result as Where, { id: { equals: id } }] },
    req,
    overrideAccess: true,
  });
  return totalDocs > 0;
};

export const caller = (req: PayloadRequest): Caller => {
  assertNotFailed(req.payload.config);
  const api = req.payload as unknown as Api;
  const as = (method: string, options: AnyOptions) => {
    assertByID(method, options);
    return { ...strip(options), req, user: req.user, overrideAccess: false };
  };
  const notFound = () => {
    throw new NotFound(req.t);
  };
  const readBack = (options: AnyOptions, id: unknown) =>
    orNull(() =>
      api.findByID(
        as("findByID", { ...readBackOptions(options), collection: options.collection, id })
      )
    );

  const pageOrEmpty = (method: keyof Api) => (options: AnyOptions) =>
    whenForbidden(
      () => api[method](as(method, options)),
      () => emptyPage(options)
    );
  const oneOrNotFound = (method: keyof Api) => (options: AnyOptions) =>
    whenForbidden(() => api[method](as(method, options)), notFound);
  const findByID = oneOrNotFound("findByID");
  const findVersionByID = oneOrNotFound("findVersionByID");

  const methods = {
    find: pageOrEmpty("find"),
    findByID,
    findByIDOrNull: (options: AnyOptions) => orNull(() => findByID(options)),
    create: async (options: AnyOptions) => {
      const created = (await api.create(as("create", options))) as { id: unknown };
      return await readBack(options, created.id);
    },
    update: async (options: AnyOptions) => {
      await oneOrNotFound("update")(options);
      return await readBack(options, options.id);
    },
    duplicate: async (options: AnyOptions) => {
      await findByID({
        ...readBackOptions(options),
        collection: options.collection,
        id: options.id,
      });
      const copy = (await api.duplicate(as("duplicate", options))) as { id: unknown };
      return await readBack(options, copy.id);
    },
    delete: async (options: AnyOptions) => {
      await oneOrNotFound("delete")(options);
      return { id: options.id };
    },
    count: (options: AnyOptions) =>
      whenForbidden(
        () => api.count(as("count", options)),
        () => ({ totalDocs: 0 })
      ),
    findGlobal: (options: AnyOptions) => api.findGlobal(as("findGlobal", options)),
    findGlobalOrNull: (options: AnyOptions) =>
      orNull(() => api.findGlobal(as("findGlobal", options))),
    updateGlobal: async (options: AnyOptions) => {
      await api.updateGlobal(as("updateGlobal", options));
      return await orNull(() =>
        api.findGlobal(as("findGlobal", { ...readBackOptions(options), slug: options.slug }))
      );
    },
    findVersions: pageOrEmpty("findVersions"),
    findVersionByID,
    restoreVersion: async (options: AnyOptions) => {
      await findVersionByID({ collection: options.collection, id: options.id, depth: 0 });
      const restored = (await oneOrNotFound("restoreVersion")(options)) as { id: unknown };
      return await readBack(options, restored.id);
    },
    findGlobalVersions: pageOrEmpty("findGlobalVersions"),
    can: (operation: CallerOperation, target: { collection: string; id?: number | string }) =>
      can(req, operation, target),
  };
  return methods as unknown as Caller;
};

const READ_METHODS: readonly (keyof Api)[] = [
  "find",
  "findByID",
  "count",
  "findGlobal",
  "findVersions",
  "findVersionByID",
  "findGlobalVersions",
];
const WRITE_METHODS: readonly (keyof Api)[] = [
  "create",
  "update",
  "delete",
  "updateGlobal",
  "restoreVersion",
];

export interface SystemBinding {
  owner: PluginDescriptor;
  reads: readonly string[];
}

const buildSystem = <A extends string>(
  req: PayloadRequest,
  reason: string,
  allowedSlugs: readonly string[],
  binding: SystemBinding | undefined
): System<A> => {
  if (typeof reason !== "string" || !reason.trim()) {
    throw new TypeError("[guard] system() needs a non-empty reason");
  }
  assertNotFailed(req.payload.config);
  const api = req.payload as unknown as Api;
  const allowed = new Set<string>(allowedSlugs);
  const readOnly = new Set<string>(binding?.reads);
  const assertAllowed = (options: AnyOptions, write: boolean) => {
    const slug = options.collection ?? options.slug ?? "";
    if (allowed.has(slug) || (!write && readOnly.has(slug))) {
      return;
    }
    throw new Error(
      readOnly.has(slug)
        ? `[guard] system(${reason}) may only read "${slug}"; the plugin lists it in reads()`
        : `[guard] system(${reason}) is not allowed on "${slug}"`
    );
  };
  const run = (method: keyof Api, write: boolean) => async (options: AnyOptions) => {
    assertAllowed(options, write);
    assertByID(method, options);
    return brand(
      await api[method]({
        depth: 0,
        ...strip(options, ["showHiddenFields"]),
        req,
        overrideAccess: true,
      })
    );
  };
  const owner = binding?.owner;
  const findByID = run("findByID", false);
  return {
    ...Object.fromEntries(READ_METHODS.map((method) => [method, run(method, false)])),
    findByIDOrNull: (options: AnyOptions) => orNull(() => findByID(options)),
    ...Object.fromEntries(WRITE_METHODS.map((method) => [method, run(method, true)])),
    updatePublishedWithoutDraft: async (
      options: Parameters<typeof updatePublishedWithoutDraft>[1]
    ) => {
      assertAllowed(options, true);
      return await updatePublishedWithoutDraft(req, options);
    },
    insertRow: async (options: Parameters<typeof insertRow>[2]) => {
      assertAllowed(options, true);
      await insertRow(req, owner, options);
    },
    updateRowIf: async (options: Parameters<typeof updateRowIf>[2]) => {
      assertAllowed(options, true);
      return brand(await updateRowIf(req, owner, options));
    },
    deleteRows: async (options: Parameters<typeof deleteRows>[2]) => {
      assertAllowed(options, true);
      await deleteRows(req, owner, options);
    },
  } as unknown as System<A>;
};

export const system = <const A extends CollectionSlug | GlobalSlug>(
  req: PayloadRequest,
  reason: string,
  allowedSlugs: readonly A[]
): System<A> => buildSystem<A>(req, reason, allowedSlugs, undefined);

export const pluginSystem = (
  req: PayloadRequest,
  reason: string,
  allowedSlugs: readonly string[],
  binding: SystemBinding
): System<CollectionSlug | GlobalSlug> => buildSystem(req, reason, allowedSlugs, binding);
