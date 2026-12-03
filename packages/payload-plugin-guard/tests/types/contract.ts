import type { CollectionConfig, PayloadRequest, SanitizedConfig } from "payload";
import type { JSX } from "react";

import {
  type AccessPolicy,
  caller,
  createGuardedPlugin,
  filter,
  gate,
  action,
  project,
  route,
  system,
} from "../../src";
import type { Config } from "../payload-types";
import { policy } from "../support/fixture";

declare const req: PayloadRequest;
declare const appConfig: SanitizedConfig;
declare const element: JSX.Element;

type Equal<A, B> =
  (<X>() => X extends A ? 1 : 2) extends <X>() => X extends B ? 1 : 2 ? true : false;

const isAdmin = gate(({ req: request }) => request.user?.collection === "users");
const ownPages = filter(({ req: request }) => ({ owner: { equals: request.user?.id } }));

export const matches = policy satisfies AccessPolicy<Config>;

const { customers: _customers, ...withoutCustomers } = policy.collections;
// @ts-expect-error every collection of the config needs an entry
export const missingSlug: AccessPolicy<Config> = { ...policy, collections: withoutCustomers };

export const unknownSlug: AccessPolicy<Config> = {
  ...policy,
  collections: {
    ...policy.collections,
    // @ts-expect-error a slug that is not in the config
    ghosts: policy.collections.pages,
  },
};

const { delete: _delete, ...pagesWithoutDelete } = policy.collections.pages;
export const missingOperation: AccessPolicy<Config> = {
  ...policy,
  collections: {
    ...policy.collections,
    // @ts-expect-error every operation needs a predicate
    pages: pagesWithoutDelete,
  },
};

export const filterForGate: AccessPolicy<Config> = {
  ...policy,
  collections: {
    ...policy.collections,
    pages: {
      ...policy.collections.pages,
      // @ts-expect-error create takes a gate; a where would be read as allow
      create: ownPages,
      fields: {
        // @ts-expect-error field access takes a gate
        title: { read: ownPages },
      },
    },
  },
};

export const adminOutsideAuth: AccessPolicy<Config> = {
  ...policy,
  collections: {
    ...policy.collections,
    // @ts-expect-error admin is only for auth collections
    pages: { ...policy.collections.pages, admin: isAdmin },
  },
};

export async function callerOptions() {
  // @ts-expect-error caller never takes overrideAccess
  await caller(req).find({ collection: "pages", overrideAccess: true });
  // @ts-expect-error caller never takes another user
  await caller(req).findByID({ collection: "pages", id: 1, user: null });
  // @ts-expect-error caller never duplicates with access off
  await caller(req).duplicate({ collection: "pages", id: 1, overrideAccess: true });
  const page = await caller(req).findByID({ collection: "pages", id: 1 });
  const title: string | null | undefined = page.title;
  // @ts-expect-error system is limited to the slugs it was given
  await system(req, "read pages", ["pages"]).find({ collection: "users" });
  const titles = await caller(req).find({ collection: "pages", select: { title: true } });
  // @ts-expect-error only the selected fields are typed
  const unselected: unknown = titles.docs[0]?.secretNote;
  // @ts-expect-error select takes only fields of the collection
  await caller(req).findByID({ collection: "pages", id: 1, select: { missing: true } });
  return [title, titles.docs[0]?.title, unselected];
}

export const typedPlugin = createGuardedPlugin<{ label?: string }, "read">({
  name: "typed",
  capabilities: ["read"],
  manages: () => ["pages"],
  setup: ({ config, guard }) => {
    // @ts-expect-error a system result cannot be returned without project()
    guard.endpoint({
      kind: "panel",
      capability: "read",
      method: "get",
      path: "/raw",
      handler: ({ system: sys }) => sys("read a page").findByID({ collection: "pages", id: 1 }),
    });
    // @ts-expect-error a document taken out of a system result is still branded
    guard.endpoint({
      kind: "panel",
      capability: "read",
      method: "get",
      path: "/raw-doc",
      handler: async ({ system: sys }) => {
        const pages = await sys("read pages").find({ collection: "pages" });
        return { first: pages.docs[0] };
      },
    });
    guard.endpoint({
      kind: "public",
      method: "get",
      path: "/element",
      handler: () => element,
    });
    guard.endpoint({
      kind: "panel",
      capability: "read",
      method: "get",
      path: "/projected",
      handler: async ({ system: sys }) => {
        const page = await sys("read a page").findByID({ collection: "pages", id: 1 });
        return project(page, (doc) => ({ title: doc.title }));
      },
    });
    guard.endpoint({
      kind: "panel",
      // @ts-expect-error the capability must be declared by the plugin
      capability: "write",
      method: "get",
      path: "/undeclared",
      handler: () => ({}),
    });
    // @ts-expect-error a method with a body needs an input parser
    guard.endpoint({
      kind: "public",
      method: "post",
      path: "/no-input",
      handler: () => ({}),
    });
    guard.endpoint({
      handler: ({ input }) => {
        const passedThrough: Equal<typeof input, unknown> = true;
        return { passedThrough };
      },
      input: (raw) => raw,
      kind: "public",
      method: "post",
      path: "/pass-through",
    });
    guard.endpoint({
      input: (raw) => ({ count: Number(raw) }),
      kind: "public",
      method: "post",
      path: "/parsed",
      handler: ({ input }) => {
        const parsed: Equal<typeof input, { count: number }> = true;
        return { parsed };
      },
    });
    guard.endpoint({
      handler: ({ input }) => {
        const parsedAfterHandler: Equal<typeof input, unknown> = true;
        return { parsedAfterHandler };
      },
      input: (raw) => ({ count: Number(raw) }),
      kind: "public",
      method: "post",
      path: "/parsed-after-handler",
    });
    guard.endpoint({
      kind: "panel",
      capability: "read",
      method: "get",
      path: "/no-query",
      handler: ({ input }) => {
        const omitted: Equal<typeof input, unknown> = true;
        return { omitted };
      },
    });
    const hooked: CollectionConfig["hooks"] = {
      afterChange: [
        guard.hook(async ({ doc, caller: as }) => {
          await as.count({ collection: "pages" });
          return doc;
        }),
      ],
    };
    return { ...config, custom: { ...config.custom, hooked } };
  },
});

// @ts-expect-error every capability needs a gate in access
typedPlugin({ access: {} });
// @ts-expect-error a capability takes a gate, not a filter
typedPlugin({ access: { read: ownPages } });
typedPlugin({ access: { read: isAdmin }, label: "ok" });

interface WithoutGlobals {
  collections: { notes: object };
  globals: Record<never, never>;
  auth: Record<never, never>;
}
const notesEntry = { create: isAdmin, read: isAdmin, update: isAdmin, delete: isAdmin };
const jobs = { run: isAdmin, queue: isAdmin, cancel: isAdmin };
export const noGlobalsKey: AccessPolicy<WithoutGlobals> = {
  collections: { notes: notesEntry },
  jobs,
  plugins: {},
};
// @ts-expect-error a config with globals needs the globals key
export const missingGlobalsKey: AccessPolicy<Config> = {
  ...noGlobalsKey,
  collections: policy.collections,
};

export const elementRoute = route({
  config: appConfig,
  method: "GET",
  kind: "public",
  handler: () => element,
});

export const elementAction = action({
  config: appConfig,
  name: "render",
  headers: () => [],
  input: (raw) => raw,
  kind: "public",
  handler: () => element,
});

// @ts-expect-error a system result cannot be returned from a route without project()
export const brandedRoute = route({
  config: appConfig,
  method: "GET",
  kind: "machine",
  secret: "secret",
  handler: ({ system: sys }) =>
    sys("read a page", ["pages"]).findByID({ collection: "pages", id: 1 }),
});

// @ts-expect-error a system result cannot be returned from an action without project()
export const brandedAction = action({
  config: appConfig,
  name: "leak",
  headers: () => [],
  input: (raw) => raw,
  kind: "machine",
  secret: "secret",
  handler: ({ system: sys }) =>
    sys("read a page", ["pages"]).findByID({ collection: "pages", id: 1 }),
});
