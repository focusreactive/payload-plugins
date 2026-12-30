import {
  Forbidden,
  NotFound,
  type BasePayload,
  type CollectionSlug,
  type GlobalSlug,
  type PaginatedDocs,
  type PayloadRequest,
  type RequestContext,
  type SelectType,
  type TransformCollectionWithSelect,
  type TransformGlobalWithSelect,
  type TypedCollectionSelect,
  type TypedGlobalSelect,
  type Where,
} from "payload";

import { assertNotFailed } from "./boot";
import { lockDocument, lockUntilCommit } from "./locks";
import { ownRequest } from "./ownRequest";
import { type PublishedFieldValue, updatePublishedWithoutDraft } from "./publishedFields";
import type { PluginDescriptor } from "./descriptor";
import { registry } from "./registry";
import { deleteRows, insertRow, type Row, updateRowIf } from "./rows";
import { findStored, type FindStoredOptions } from "./storedDocuments";

declare const local: BasePayload;
declare const SYSTEM: unique symbol;

type Forced = "overrideAccess" | "user" | "req" | "showHiddenFields" | "disableErrors";
type Strip<T> = T extends unknown ? Omit<T, Forced> & { [K in Forced]?: never } : never;
type ByID<T> = Omit<T, "id" | "where"> & { id: number | string; where?: never };

export type Sel<S extends CollectionSlug> = TypedCollectionSelect[S];
export type GSel<S extends GlobalSlug> = TypedGlobalSelect[S];

export type FindOptions<S extends CollectionSlug> = Parameters<
  typeof local.find<S, Sel<S>, boolean>
>[0];
export type FindByIDOptions<S extends CollectionSlug> = Parameters<
  typeof local.findByID<S, false, Sel<S>>
>[0];
type CreateOptions<S extends CollectionSlug> = Parameters<typeof local.create<S, Sel<S>>>[0];
type DuplicateOptions<S extends CollectionSlug> = Parameters<typeof local.duplicate<S, Sel<S>>>[0];
type UpdateOptions<S extends CollectionSlug> = ByID<Parameters<typeof local.update<S, Sel<S>>>[0]>;
type DeleteOptions<S extends CollectionSlug> = ByID<Parameters<typeof local.delete<S, Sel<S>>>[0]>;
export type CountOptions<S extends CollectionSlug> = Parameters<typeof local.count<S>>[0];
export type FindGlobalOptions<S extends GlobalSlug> = Parameters<
  typeof local.findGlobal<S, GSel<S>>
>[0];
type UpdateGlobalOptions<S extends GlobalSlug> = Parameters<
  typeof local.updateGlobal<S, GSel<S>>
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

// Payload's types take the slug alone: with a select type parameter as well they become a union too complex to represent for a large generated config, so `X` narrows the result instead.
type Selected<X, Whole, Narrow> = [X] extends [never]
  ? Whole
  : [X] extends [SelectType]
    ? Narrow
    : Whole;
type Picked<X> = Extract<X, SelectType>;
export type On<S, X> = { collection: S; select?: X };
export type OnGlobal<S, X> = { slug: S; select?: X };

export type Doc<S extends CollectionSlug, X = never> = Selected<
  X,
  Awaited<ReturnType<typeof local.findByID<S, false, Sel<S>>>>,
  TransformCollectionWithSelect<S, Picked<X>>
>;
export type FindResult<S extends CollectionSlug, X> = Selected<
  X,
  Awaited<ReturnType<typeof local.find<S, Sel<S>, boolean>>>,
  PaginatedDocs<TransformCollectionWithSelect<S, Picked<X>>>
>;
export type GlobalDoc<S extends GlobalSlug, X> = Selected<
  X,
  Awaited<ReturnType<typeof local.findGlobal<S, GSel<S>>>>,
  TransformGlobalWithSelect<S, Picked<X>>
>;

export type CallerOperation = "create" | "read" | "update" | "delete";

export interface Caller {
  find<S extends CollectionSlug, X extends Sel<S> = never>(
    options: On<S, X> & Strip<FindOptions<S>>
  ): Promise<FindResult<S, X>>;
  findByID<S extends CollectionSlug, X extends Sel<S> = never>(
    options: On<S, X> & Strip<FindByIDOptions<S>>
  ): Promise<Doc<S, X>>;
  /** Like `findByID`, but `null` for a document that is missing or that the caller may not read. */
  findByIDOrNull<S extends CollectionSlug, X extends Sel<S> = never>(
    options: On<S, X> & Strip<FindByIDOptions<S>>
  ): Promise<Doc<S, X> | null>;
  create<S extends CollectionSlug, X extends Sel<S> = never>(
    options: On<S, X> & Strip<CreateOptions<S>>
  ): Promise<Doc<S, X> | null>;
  update<S extends CollectionSlug, X extends Sel<S> = never>(
    options: On<S, X> & Strip<UpdateOptions<S>>
  ): Promise<Doc<S, X> | null>;
  duplicate<S extends CollectionSlug, X extends Sel<S> = never>(
    options: On<S, X> & Strip<DuplicateOptions<S>>
  ): Promise<Doc<S, X> | null>;
  delete<S extends CollectionSlug>(
    options: { collection: S } & Strip<DeleteOptions<S>>
  ): Promise<{ id: number | string }>;
  count<S extends CollectionSlug>(
    options: { collection: S } & Strip<CountOptions<S>>
  ): Promise<{ totalDocs: number }>;
  findGlobal<S extends GlobalSlug, X extends GSel<S> = never>(
    options: OnGlobal<S, X> & Strip<FindGlobalOptions<S>>
  ): Promise<GlobalDoc<S, X>>;
  /** Like `findGlobal`, but `null` when the caller may not read the global. */
  findGlobalOrNull<S extends GlobalSlug, X extends GSel<S> = never>(
    options: OnGlobal<S, X> & Strip<FindGlobalOptions<S>>
  ): Promise<GlobalDoc<S, X> | null>;
  updateGlobal<S extends GlobalSlug, X extends GSel<S> = never>(
    options: OnGlobal<S, X> & Strip<UpdateGlobalOptions<S>>
  ): Promise<GlobalDoc<S, X> | null>;
  findVersions<S extends CollectionSlug>(
    options: { collection: S } & Strip<FindVersionsOptions<S>>
  ): Promise<Versions<S>>;
  findVersionByID<S extends CollectionSlug>(
    options: { collection: S } & Strip<FindVersionByIDOptions<S>>
  ): Promise<Version<S>>;
  restoreVersion<S extends CollectionSlug>(
    options: { collection: S } & Strip<RestoreVersionOptions<S>>
  ): Promise<Doc<S> | null>;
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
  find<S extends A & CollectionSlug, X extends Sel<S> = never>(
    options: On<S, X> & SystemStrip<FindOptions<S>>
  ): Promise<SystemResult<FindResult<S, X>>>;
  findByID<S extends A & CollectionSlug, X extends Sel<S> = never>(
    options: On<S, X> & SystemStrip<FindByIDOptions<S>>
  ): Promise<SystemResult<Doc<S, X>>>;
  /** Like `findByID`, but `null` for a missing document. */
  findByIDOrNull<S extends A & CollectionSlug, X extends Sel<S> = never>(
    options: On<S, X> & SystemStrip<FindByIDOptions<S>>
  ): Promise<SystemResult<Doc<S, X>> | null>;
  create<S extends A & CollectionSlug, X extends Sel<S> = never>(
    options: On<S, X> & SystemStrip<CreateOptions<S>>
  ): Promise<SystemResult<Doc<S, X>>>;
  update<S extends A & CollectionSlug, X extends Sel<S> = never>(
    options: On<S, X> & SystemStrip<UpdateOptions<S>>
  ): Promise<SystemResult<Doc<S, X>>>;
  delete<S extends A & CollectionSlug, X extends Sel<S> = never>(
    options: On<S, X> & SystemStrip<DeleteOptions<S>>
  ): Promise<SystemResult<Doc<S, X>>>;
  count<S extends A & CollectionSlug>(
    options: { collection: S } & SystemStrip<CountOptions<S>>
  ): Promise<{ totalDocs: number }>;
  findGlobal<S extends A & GlobalSlug, X extends GSel<S> = never>(
    options: OnGlobal<S, X> & SystemStrip<FindGlobalOptions<S>>
  ): Promise<SystemResult<GlobalDoc<S, X>>>;
  updateGlobal<S extends A & GlobalSlug, X extends GSel<S> = never>(
    options: OnGlobal<S, X> & SystemStrip<UpdateGlobalOptions<S>>
  ): Promise<SystemResult<GlobalDoc<S, X>>>;
  findVersions<S extends A & CollectionSlug>(
    options: { collection: S } & SystemStrip<FindVersionsOptions<S>>
  ): Promise<SystemResult<Versions<S>>>;
  findVersionByID<S extends A & CollectionSlug>(
    options: { collection: S } & SystemStrip<FindVersionByIDOptions<S>>
  ): Promise<SystemResult<Version<S>>>;
  restoreVersion<S extends A & CollectionSlug>(
    options: { collection: S } & SystemStrip<RestoreVersionOptions<S>>
  ): Promise<SystemResult<Doc<S>>>;
  findGlobalVersions<S extends A & GlobalSlug>(
    options: { slug: S } & SystemStrip<FindGlobalVersionsOptions<S>>
  ): Promise<SystemResult<GlobalVersions<S>>>;
  /** Sets fields, named by their path, on the published document and leaves its draft alone; false when the document has no published version. */
  updatePublishedWithoutDraft<S extends A & CollectionSlug>(options: {
    collection: S;
    id: number | string;
    data: Record<string, PublishedFieldValue>;
  }): Promise<boolean>;
  /** Reads documents as they are stored: every locale, all fields, and no hooks. */
  findStored<S extends A & CollectionSlug>(options: {
    collection: S;
    where: Where;
    draft?: boolean;
  }): Promise<SystemResult<Row>[]>;
  /** Waits until no other transaction of this plugin holds `key`, then holds it until this one ends. Does nothing outside a transaction. */
  lockUntilCommit(key: string): Promise<void>;
  /** Waits for other transactions that changed the document and makes later ones wait, so an `update` that follows starts from the latest values. */
  lockDocument<S extends A & CollectionSlug>(options: {
    collection: S;
    id: number | string;
  }): Promise<void>;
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
  : 0 extends 1 & T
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

const isDocumentId = (id: unknown) =>
  typeof id === "number" ? Number.isFinite(id) : typeof id === "string" && id !== "";

const isForbidden = (error: unknown) => error instanceof Forbidden;
const isForbiddenOrMissing = (error: unknown) => isForbidden(error) || error instanceof NotFound;

// A refusal inside a Payload operation rolls back the transaction of the request, so after that it cannot pass for an empty answer: the rest would be saved outside the transaction or not at all.
const unlessRefused = async <T, F>(
  req: PayloadRequest | undefined,
  run: () => Promise<T>,
  isRefusal: (error: unknown) => boolean,
  instead: () => F
): Promise<T | F> => {
  const hadTransaction = Boolean(req?.transactionID);
  try {
    return await run();
  } catch (error) {
    if (isRefusal(error) && !(hadTransaction && !req?.transactionID)) {
      return instead();
    }
    throw error;
  }
};

export const orNull = <T>(run: () => Promise<T>, req?: PayloadRequest) =>
  unlessRefused(req, run, isForbiddenOrMissing, () => null);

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
  const whenForbidden = <T, F>(run: () => Promise<T>, instead: () => F) =>
    unlessRefused(req, run, isForbidden, instead);
  const findByIDOrNull = (options: AnyOptions) =>
    orNull(
      async () =>
        isDocumentId(options.id)
          ? await api.findByID({ ...as("findByID", options), disableErrors: true })
          : null,
      req
    );
  const findGlobalOrNull = (options: AnyOptions) =>
    orNull(() => api.findGlobal({ ...as("findGlobal", options), disableErrors: true }), req);
  const readBack = (options: AnyOptions, id: unknown) =>
    findByIDOrNull({ ...readBackOptions(options), collection: options.collection, id });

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
    find: (options: AnyOptions) =>
      whenForbidden(
        async () => {
          const page = (await api.find({ ...as("find", options), disableErrors: true })) as object;
          return "limit" in page && page.limit === undefined ? { ...page, limit: 10 } : page;
        },
        () => emptyPage(options)
      ),
    findByID,
    findByIDOrNull,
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
    findGlobalOrNull,
    updateGlobal: async (options: AnyOptions) => {
      await api.updateGlobal(as("updateGlobal", options));
      return await findGlobalOrNull({ ...readBackOptions(options), slug: options.slug });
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
  const run =
    (method: keyof Api, write: boolean, own = {}) =>
    async (options: AnyOptions) => {
      assertAllowed(options, write);
      assertByID(method, options);
      return brand(
        await api[method]({
          depth: 0,
          ...strip(options, ["showHiddenFields"]),
          ...own,
          req: ownRequest(req, options.context as RequestContext | undefined),
          overrideAccess: true,
        })
      );
    };
  const owner = binding?.owner;
  const findByIDOrNull = run("findByID", false, { disableErrors: true });
  return {
    ...Object.fromEntries(READ_METHODS.map((method) => [method, run(method, false)])),
    findByIDOrNull: (options: AnyOptions) =>
      orNull(async () => (isDocumentId(options.id) ? await findByIDOrNull(options) : null), req),
    ...Object.fromEntries(WRITE_METHODS.map((method) => [method, run(method, true)])),
    updatePublishedWithoutDraft: async (
      options: Parameters<typeof updatePublishedWithoutDraft>[1]
    ) => {
      assertAllowed(options, true);
      return await updatePublishedWithoutDraft(req, options);
    },
    findStored: async (options: FindStoredOptions) => {
      assertAllowed(options as unknown as AnyOptions, false);
      return brand(await findStored(req, options));
    },
    lockUntilCommit: async (key: string) => {
      await lockUntilCommit(req, `${owner?.name ?? ""}:${key}`);
    },
    lockDocument: async (options: Parameters<typeof lockDocument>[1]) => {
      assertAllowed(options, true);
      await lockDocument(req, options);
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
