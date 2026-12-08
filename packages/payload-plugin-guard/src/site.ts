import type { CollectionSlug, GlobalSlug, Payload, PayloadRequest } from "payload";

import { assertNotFailed } from "./boot";
import {
  type CountOptions,
  type Doc,
  type FindByIDOptions,
  type FindGlobalOptions,
  type FindOptions,
  type FindResult,
  type GlobalDoc,
  type GSel,
  type On,
  type OnGlobal,
  orNull,
  type Sel,
} from "./localApi";
import { type Gate, gate } from "./predicates";
import { singleton } from "./registry";

const REFUSED_KEYS = ["overrideAccess", "req", "showHiddenFields", "disableErrors"] as const;
type Refused = (typeof REFUSED_KEYS)[number];
type SiteOptions<T> = T extends unknown ? Omit<T, Refused> & { [K in Refused]?: never } : never;

export interface Site {
  find<S extends CollectionSlug, X extends Sel<S> = never>(
    options: On<S, X> & SiteOptions<FindOptions<S>>
  ): Promise<FindResult<S, X>>;
  findByID<S extends CollectionSlug, X extends Sel<S> = never>(
    options: On<S, X> & SiteOptions<FindByIDOptions<S>>
  ): Promise<Doc<S, X>>;
  findByIDOrNull<S extends CollectionSlug, X extends Sel<S> = never>(
    options: On<S, X> & SiteOptions<FindByIDOptions<S>>
  ): Promise<Doc<S, X> | null>;
  count<S extends CollectionSlug>(
    options: { collection: S } & SiteOptions<CountOptions<S>>
  ): Promise<{ totalDocs: number }>;
  findGlobal<S extends GlobalSlug, X extends GSel<S> = never>(
    options: OnGlobal<S, X> & SiteOptions<FindGlobalOptions<S>>
  ): Promise<GlobalDoc<S, X>>;
}

const CONTEXT_KEY = "@focus-reactive/payload-plugin-guard/site-render";
// An object, not a symbol: Payload drops a context whose only keys are symbols, and no request can carry an object's identity.
const token = singleton("siteRenderToken", () => Object.freeze({}));

export const siteRender: Gate = singleton("siteRender", () =>
  gate(({ req }: { req: PayloadRequest }) => req.context?.[CONTEXT_KEY] === token)
);

export type Options = Record<string, unknown> & { context?: Record<string, unknown> };
type Read = (options: Options) => Promise<unknown>;
export type SiteRead = "find" | "findByID" | "count" | "findGlobal";

export const assertAccepted = (api: string, options: Options) => {
  const refused = REFUSED_KEYS.filter((key) => key in options);
  if (refused.length > 0) {
    throw new TypeError(`[guard] ${api} does not accept ${refused.join(", ")}`);
  }
};

export const siteOf = (run: (method: SiteRead) => Read): Site => {
  const findByID = run("findByID");
  return {
    find: run("find"),
    findByID,
    findByIDOrNull: (options: Options) => orNull(() => findByID(options)),
    count: run("count"),
    findGlobal: run("findGlobal"),
  } as unknown as Site;
};

export const site = (payload: Payload): Site => {
  assertNotFailed(payload.config);
  const api = payload as unknown as Record<SiteRead, Read>;
  return siteOf((method) => (options) => {
    assertAccepted("site()", options);
    return api[method]({
      ...options,
      context: { ...options.context, [CONTEXT_KEY]: token },
      overrideAccess: false,
    });
  });
};
