import type { PayloadRequest, Where } from "payload";

import { assertNotFailed } from "./boot";
import { principalOf } from "./principal";
import { type PredicateKind, registry, singleton } from "./registry";

declare const FILTER: unique symbol;
declare const GATE: unique symbol;

export interface PredicateArgs {
  req: PayloadRequest;
  id?: number | string;
  data?: unknown;
}

export type Filter = ((args: PredicateArgs) => Promise<boolean | Where>) & {
  readonly [FILTER]: true;
};

export type Gate = ((args: PredicateArgs) => Promise<boolean>) & {
  readonly [FILTER]: true;
  readonly [GATE]: true;
};

type Combined<T extends readonly Filter[]> = T extends readonly Gate[] ? Gate : Filter;

const register = <T>(
  fn: (args: PredicateArgs) => Promise<boolean | Where>,
  kind: PredicateKind
) => {
  const predicate = async (args: PredicateArgs) => {
    assertNotFailed(args.req.payload?.config);
    return await fn(args);
  };
  registry.predicates.set(predicate, kind);
  return predicate as T;
};

const serviceKeySlugs = singleton(
  "serviceKeySlugs",
  () => new WeakMap<object, ReadonlySet<string>>()
);
const NO_SLUGS: ReadonlySet<string> = new Set();

export const serviceKeysOf = (predicate: unknown): ReadonlySet<string> =>
  (typeof predicate === "function" && serviceKeySlugs.get(predicate)) || NO_SLUGS;

const inheritServiceKeys = <T extends object>(predicate: T, sources: readonly unknown[]): T => {
  const slugs = new Set(sources.flatMap((source) => [...serviceKeysOf(source)]));
  if (slugs.size > 0) {
    serviceKeySlugs.set(predicate, slugs);
  }
  return predicate;
};

export const kindOf = (value: unknown): PredicateKind | undefined =>
  typeof value === "function" ? registry.predicates.get(value) : undefined;

const isWhere = (value: unknown): value is Where =>
  typeof value === "object" &&
  value !== null &&
  !Array.isArray(value) &&
  Object.keys(value).length > 0;

export const gate = (fn: (args: { req: PayloadRequest }) => boolean | Promise<boolean>): Gate =>
  register<Gate>(async (args) => {
    const result: unknown = await fn(args);
    if (typeof result !== "boolean") {
      throw new TypeError("[guard] a gate returned a non-boolean; use filter() for a where result");
    }
    return result;
  }, "gate");

export const filter = (
  fn: (args: PredicateArgs) => boolean | Where | Promise<boolean | Where>
): Filter =>
  register<Filter>(async (args) => {
    const result: unknown = await fn(args);
    if (typeof result === "boolean" || isWhere(result)) {
      return result;
    }
    throw new TypeError("[guard] a filter returned neither a boolean nor a non-empty where");
  }, "filter");

const combine = (
  name: "and" | "or",
  predicates: readonly Filter[],
  evaluate: (args: PredicateArgs) => Promise<boolean | Where>
) => {
  if (predicates.length === 0) {
    throw new TypeError(`[guard] ${name}() needs at least one predicate`);
  }
  const kinds = predicates.map(kindOf);
  if (kinds.includes(undefined)) {
    throw new TypeError(`[guard] ${name}() accepts only predicates made by gate() or filter()`);
  }
  return inheritServiceKeys(
    register<Filter>(evaluate, kinds.every((kind) => kind === "gate") ? "gate" : "filter"),
    predicates
  );
};

export function and<const T extends readonly Filter[]>(...predicates: T): Combined<T> {
  return combine("and", predicates, async (args) => {
    const wheres: Where[] = [];
    for (const predicate of predicates) {
      const result = await predicate(args);
      if (result === false) {
        return false;
      }
      if (result !== true) {
        wheres.push(result);
      }
    }
    return wheres.length === 0
      ? true
      : wheres.length === 1
        ? (wheres[0] as Where)
        : { and: wheres };
  }) as Combined<T>;
}

export function or<const T extends readonly Filter[]>(...predicates: T): Combined<T> {
  return combine("or", predicates, async (args) => {
    const wheres: Where[] = [];
    for (const predicate of predicates) {
      const result = await predicate(args);
      if (result === true) {
        return true;
      }
      if (result !== false) {
        wheres.push(result);
      }
    }
    return wheres.length === 0
      ? false
      : wheres.length === 1
        ? (wheres[0] as Where)
        : { or: wheres };
  }) as Combined<T>;
}

export const not = (predicate: Gate): Gate => {
  if (kindOf(predicate) !== "gate") {
    throw new TypeError("[guard] not() accepts only a gate");
  }
  return inheritServiceKeys(
    register<Gate>(async (args) => !(await predicate(args)), "gate"),
    [predicate]
  );
};

const versionedPath = (path: string) => (path === "id" ? "parent" : `version.${path}`);

const prefixWhere = (where: Where): Where =>
  Object.fromEntries(
    Object.entries(where).map(([key, value]) =>
      key === "and" || key === "or"
        ? [key, (value as Where[]).map(prefixWhere)]
        : [versionedPath(key), value]
    )
  );

const versioned = new WeakSet<object>();

export const isForVersions = (predicate: unknown) =>
  typeof predicate === "function" && versioned.has(predicate);

export const forVersions = (predicate: Filter): Filter => {
  if (!kindOf(predicate)) {
    throw new TypeError(
      "[guard] forVersions() accepts only a predicate made by gate() or filter()"
    );
  }
  const wrapped = register<Filter>(async (args) => {
    const result = await predicate(args);
    return typeof result === "boolean" ? result : prefixWhere(result);
  }, "filter");
  versioned.add(wrapped);
  return inheritServiceKeys(wrapped, [predicate]);
};

export const nobody: Gate = singleton("nobody", () => gate(() => false));

export const anyone: Gate = singleton("anyone", () => gate(() => true));

export const panelUser: Gate = singleton("panelUser", () =>
  gate(async ({ req }) => (await principalOf(req)).kind === "panel")
);

const WHOLE_NUMBER = /^\d+$/u;
// Payload parses depth more loosely than this and in several places, so the key may send it only as a plain whole number.
const depthWithin = (value: unknown, maxDepth: number) =>
  (typeof value === "number"
    ? Number.isInteger(value) && value >= 0
    : typeof value === "string" && WHOLE_NUMBER.test(value)) && Number(value) <= maxDepth;

export const serviceKey = (collection: string, { maxDepth }: { maxDepth: number }): Gate => {
  if (!Number.isInteger(maxDepth) || maxDepth < 0) {
    throw new Error(
      `[guard] serviceKey("${collection}") needs maxDepth as a whole number, 0 or more`
    );
  }
  const key = gate(async ({ req }) => {
    const principal = await principalOf(req);
    // Payload reads depth from the parsed query, from the raw search params, and from the JSON body of a POST sent with a GET override.
    const inURL = req.searchParams?.getAll("depth") ?? [];
    const asked = [
      ...inURL,
      req.query?.depth,
      (req.data as { depth?: unknown } | undefined)?.depth,
    ].filter((depth) => depth !== undefined);
    return (
      req.method === "GET" &&
      principal.kind === "foreign" &&
      principal.channel === "api-key" &&
      principal.user.collection === collection &&
      inURL.length <= 1 &&
      (asked.length > 0
        ? asked.every((depth) => depthWithin(depth, maxDepth))
        : req.payload.config.defaultDepth <= maxDepth)
    );
  });
  serviceKeySlugs.set(key, new Set([collection]));
  return key;
};
