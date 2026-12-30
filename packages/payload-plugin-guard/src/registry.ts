import type { SanitizedConfig } from "payload";

import type { RefusalListener } from "./log";

export type PredicateKind = "gate" | "filter";

export interface AppliedPolicy {
  coreHandlers: Set<unknown>;
  coreSources: ReadonlyMap<string, string>;
  graphQL: unknown;
  onRefusal?: RefusalListener;
}

interface Registry {
  applied: WeakMap<SanitizedConfig, AppliedPolicy>;
  failedBoots: WeakMap<SanitizedConfig, Error>;
  branded: WeakSet<object>;
  fieldLocks: WeakSet<object>;
  handlers: WeakSet<object>;
  predicates: WeakMap<object, PredicateKind>;
  singletons: Map<string, unknown>;
}

const KEY = Symbol.for("@focus-reactive/payload-plugin-guard");
const host = globalThis as typeof globalThis & { [KEY]?: Registry };

// One registry per process, so two installed copies of the guard recognise each other's handlers and predicates.
host[KEY] ??= {
  applied: new WeakMap(),
  failedBoots: new WeakMap(),
  branded: new WeakSet(),
  fieldLocks: new WeakSet(),
  handlers: new WeakSet(),
  predicates: new WeakMap(),
  singletons: new Map(),
};
// A copy of the guard from before field locks may have made the registry.
host[KEY].fieldLocks ??= new WeakSet();
export const registry: Registry = host[KEY];

export const singleton = <T>(name: string, create: () => T): T => {
  if (!registry.singletons.has(name)) {
    registry.singletons.set(name, create());
  }
  return registry.singletons.get(name) as T;
};
