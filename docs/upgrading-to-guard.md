# Upgrading to the guard

The new major of every `@focus-reactive/payload-plugin-*` plugin is built on [`@focus-reactive/payload-plugin-guard`](../packages/payload-plugin-guard/README.md).
This page explains the model once; each plugin's README has a "Migrating from" section with its own breaking changes and policy entries, and links back here.
`@focus-reactive/payload-plugin-stacked-editing` is the one exception: it has no access of its own, so its upgrade only raises the Payload and React floors.

Every access rule is now written by hand in one file of your project, and nothing is open by default.
A collection, global, field or plugin capability without an entry stops the boot, and a capability you do not grant is refused for everyone.

## Requirements

- `payload` and every `@payloadcms/*` package at 3.90 or later, with the React and Next versions Payload 3.90 itself requires (React 19.0.1 or later, Next 15.2.9 or later on a line Payload supports, or 16.3.3 or later).
- Node 22.22 or later, and the server running on Node: under the bun runtime the guard's `safeFetch` throws, so every plugin request to another server fails.
- Every guarded plugin upgraded in the same change.
  An old major keeps `access` functions on its collections, and the guard refuses to boot a config with a hand-written access function.

## The model

### Principals

The guard decides on who is calling, never on whether someone is signed in.
`principalOf(req)` answers one of three kinds:

- `anonymous`: no user.
- `foreign`: a user of another auth collection (customers, members), or a user that the admin user collection's `access.admin` refuses.
- `panel`: a user of the admin user collection (`admin.user`) who may open the admin.

It also names the channel: `session` (the admin's cookie), `api-key` or `mcp`.
Low-role users and MCP agents are `panel` too, so `panelUser` is a floor for a role check, never a grant on its own.

### One policy file

`src/access.policy.ts` holds the access of every collection, global, field and job operation of the final config, and the grant of every plugin capability.
It is built from predicates:

- a gate (`gate(({ req }) => boolean)`) answers yes or no, and is the only thing `create`, field access, `admin`, jobs and capabilities accept;
- a filter (`filter(({ req }) => boolean | Where)`) may also answer a `where`, for `read`, `update`, `delete`, `readVersions` and `unlock`;
- `and`, `or`, `not`, `nobody`, `anyone` (only for reads that are meant to be public) and `panelUser` combine them;
- `siteRender` is true only for the reads of the public site made through `site(payload)` (see below).

`defineAccessPolicy({...}) satisfies AccessPolicy<Config>` checks the file against the generated types: a missing or unknown slug is a type error.
Payload-internal collections (`payload-kv`, `payload-locked-documents`, `payload-preferences`, `payload-jobs`) may keep Payload's own access with `"payload-default"`; the guard still refuses users of other auth collections there.
`payload-migrations` needs a real entry.

Collections and globals in your own config and in plugins no longer carry `access`: the boot refuses a hand-written access function left anywhere in the config.

### Capabilities

A guarded plugin names each thing a user may do with it, such as `createVariant` or `export`.
The project grants each capability with a gate under `plugins.<plugin name>` in the policy file, and passes that entry to the plugin as its required `access` option.
There is no default grant.
A capability is checked together with the user's own Payload rights on the document, never instead of them: granting `createVariant` does not let a user copy a page they cannot read.

The plugin's own collections and globals are created by the guard, and the operations only the plugin performs are locked; the policy must say `nobody` for them.

### `withAccessPolicy` and the boot checks

`withAccessPolicy(accessPolicy, buildConfig({...}))` applies the file to the sanitized config, so it also covers what plugins and Payload add.
Then it checks the result and throws one error that lists every problem: a missing entry, an entry for a slug that does not exist, a hand-written access function, a capability without a gate, a locked operation that is not `nobody`.

The endpoint census runs in the same call and again after your `onInit`.
It classifies every endpoint as Payload's own, made by the guard, or unregistered, and refuses:

- an unregistered root endpoint that is not listed in `allowedEndpoints` with a reason;
- any custom endpoint on a collection or a global, where it could replace Payload's own routes.

A failed boot check is final for the process: Payload's retry on the next request fails with the same error.
Pass `{ onRefusal }` as the third argument to count or alert on refused requests.

### Project code: `caller`, `system`, `route()` and `action()`

Project code uses the same checks as the plugins.

- `caller(req)` runs the Local API as the requesting user; a refused document looks missing.
- `system(req, reason, slugs)` runs with access off, only on the listed slugs, for work no user may do directly; its results cannot be returned until they go through `project(result, fn)`.
- `site(payload)` reads as the public site: the policy admits it where a read rule has `siteRender`, usually `and(siteRender, published)`.
  The admin panel renders its pages and answers its server functions through the Local API too, with the signed-in user or with none, so a rule on `req.payloadAPI === "local"` or on a missing user opens those reads to every panel user; replace such a rule with `siteRender` and move the site's reads onto `site(payload)`.
- A Next.js route handler is `route({ config, method, kind, ... })` and a `"use server"` action is `action({ config, headers, name, kind, input, ... })`.
  The kind is `panel` (a panel user on a listed channel whom `gate` admits), `machine` (a bearer secret) or `public` (anyone).
  The handler gets `caller` and `system`, never `payload`.

Calling `payload.find` and the other Local API functions directly runs with access off unless you pass `overrideAccess: false`; prefer `caller`.

### The security checker

This repository runs `bun run check-security` before every push, and projects scaffolded with `create-ideal-cms` keep it.
It fails on an endpoint not made by the guard, a Local API call without `overrideAccess: false`, `payload.db`, a raw HTML sink, a raw `fetch` of a URL that is not a constant, and a `"use server"` export that is not an `action()`.
An exception stays only with a `// security-allow <rule>: <reason>` comment right above it, so every exception and its reason show up in review.
A project without the checker reviews the same rules by hand.

## A minimal complete example

A project with a users collection, pages with drafts, the audit log plugin and one route.

```ts
// src/access.policy.ts
import {
  type AccessPolicy,
  defineAccessPolicy,
  filter,
  gate,
  nobody,
  or,
  panelUser,
} from "@focus-reactive/payload-plugin-guard";
import type { PayloadRequest } from "payload";
import type { Config } from "./payload-types";

const rolesOf = (req: PayloadRequest): readonly string[] =>
  req.user?.collection === "users" ? (req.user.roles ?? []) : [];

const isUser = gate(({ req }) => req.user?.collection === "users");
export const isAdmin = gate(({ req }) => rolesOf(req).includes("admin"));
export const isEditor = gate(({ req }) =>
  rolesOf(req).some((role) => role === "admin" || role === "editor")
);
const published = filter(() => ({ _status: { equals: "published" } }));

export const accessPolicy = defineAccessPolicy({
  collections: {
    users: {
      create: isAdmin,
      read: panelUser,
      update: isAdmin,
      delete: isAdmin,
      unlock: isAdmin,
      admin: isUser,
      fields: { roles: { create: isAdmin, update: isAdmin } },
    },
    pages: {
      create: isEditor,
      read: or(panelUser, published),
      update: isEditor,
      delete: isAdmin,
      readVersions: panelUser,
    },
    "audit-events": { create: nobody, read: isAdmin, update: nobody, delete: nobody },
    "payload-kv": "payload-default",
    "payload-locked-documents": "payload-default",
    "payload-preferences": "payload-default",
    "payload-migrations": { create: nobody, read: isAdmin, update: nobody, delete: nobody },
  },
  jobs: { run: isAdmin, queue: isAdmin, cancel: isAdmin },
  plugins: {
    "audit-log": { export: isAdmin },
  },
}) satisfies AccessPolicy<Config>;
```

```ts
// src/payload.config.ts
import { auditLogPlugin } from "@focus-reactive/payload-plugin-audit-log";
import { withAccessPolicy } from "@focus-reactive/payload-plugin-guard";
import { sqliteAdapter } from "@payloadcms/db-sqlite";
import { buildConfig } from "payload";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { accessPolicy } from "./access.policy";

const dirname = path.dirname(fileURLToPath(import.meta.url));

export default withAccessPolicy(
  accessPolicy,
  buildConfig({
    secret: process.env.PAYLOAD_SECRET ?? "",
    db: sqliteAdapter({ client: { url: process.env.DATABASE_URL ?? "" } }),
    typescript: { outputFile: path.resolve(dirname, "payload-types.ts"), declare: false },
    admin: { user: "users" },
    collections: [
      {
        slug: "users",
        auth: true,
        fields: [{ name: "roles", type: "select", hasMany: true, options: ["admin", "editor"] }],
      },
      {
        slug: "pages",
        versions: { drafts: true },
        fields: [{ name: "title", type: "text", required: true }],
      },
    ],
    plugins: [auditLogPlugin({ access: accessPolicy.plugins["audit-log"] })],
  })
);
```

```ts
// src/payload-generated-types.d.ts
import type { Config } from "./payload-types";

declare module "payload" {
  export interface GeneratedTypes extends Config {}
}
```

```ts
// src/app/api/drafts/route.ts
import config from "@payload-config";
import { route } from "@focus-reactive/payload-plugin-guard";

import { isEditor } from "@/access.policy";

export const GET = route({
  config,
  method: "GET",
  kind: "panel",
  gate: isEditor,
  handler: async ({ caller }) => {
    const drafts = await caller.find({
      collection: "pages",
      draft: true,
      where: { _status: { equals: "draft" } },
      limit: 20,
    });
    return drafts.docs.map((page) => ({ id: page.id, title: page.title }));
  },
});
```

`declare: false` and the separate `payload-generated-types.d.ts` keep Payload's slug types out of programs that only import the config; the guard README explains why under "Recommended type setup".

## Steps

1. Upgrade `payload` and every `@payloadcms/*` package to 3.90 or later, and Node to 22.22 or later.
2. Install the guard and the new major of every `@focus-reactive` plugin the project uses, in one change.
3. Set up the generated types as above, and run `payload generate:types`.
4. Write `src/access.policy.ts`.
   Go through every collection, global and field of the config, including those of third-party plugins, and move each `access` into the file.
   Where a rule was missing, Payload allowed any signed-in user: decide the real rule now instead of copying that default.
   Add the entries each plugin README lists, and a gate for every capability.
5. Remove every `access` from collections, globals and fields, and pass `access: accessPolicy.plugins.<name>` to each guarded plugin.
6. Wrap the config: `export default withAccessPolicy(accessPolicy, buildConfig({...}))`.
7. Move route handlers and server actions onto `route()` and `action()`, and Local API calls in project code onto `caller(req)`, `system(req, reason, slugs)` or, for the public site's own reads, `site(payload)`.
   A custom root endpoint the guard did not make goes into `allowedEndpoints` with a reason, and an endpoint on a collection or a global moves to the root.
8. Run `payload generate:importmap`, and on SQL databases without schema push create and run a migration for the changes each plugin README names (`payload migrate:create`, then `payload migrate`).
9. Start the app.
   A wrong policy stops the boot with a list of what to fix; fix each item, and never loosen a rule, use `anyone` or remove a check to make an error go away.
10. Re-test with real requests, not only in the admin: each endpoint and collection refuses an anonymous caller, a user of another auth collection, a user whose role lacks the capability, and an API key or MCP caller where only the session channel is allowed.
    Then walk each plugin's main flow as a user who holds the right.
