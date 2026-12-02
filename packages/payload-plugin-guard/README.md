# @focus-reactive/payload-plugin-guard

One guarded door for the `@focus-reactive/*` plugins for [Payload CMS](https://payloadcms.com/) v3.
The project writes who may do what in one access policy file, and every plugin built on the guard reads its rights from that file instead of checking `req.user` on its own.

The package is server-only and has no runtime dependencies; `payload` (`^3.90.0`) is its only peer dependency.

## What it gives you

- **An access policy file** that assigns access to every collection, global, field and job operation of the final config, and refuses to boot when anything is missing, unknown or still hand-written.
- **Typed predicates**: gates (yes or no) and filters (yes, no or a `where`), with combinators.
- **Guarded plugins**: a plugin declares named capabilities, the project grants each one with a gate, and the plugin's endpoints, collections and Local API calls go through the guard.
- **An endpoint census** that runs at boot and fails it when an endpoint was registered outside the guard and was not reviewed.

## The policy file

Write the policy next to `payload.config.ts` and check it against the generated types with `satisfies`.
A collection that has no entry, an entry for a slug that does not exist, or a missing operation is a type error.

```ts
// src/access.policy.ts
import {
  and,
  anyone,
  defineAccessPolicy,
  filter,
  gate,
  nobody,
  or,
  type AccessPolicy,
} from "@focus-reactive/payload-plugin-guard";
import type { PayloadRequest } from "payload";
import type { Config } from "./payload-types";

const roles = (req: PayloadRequest): string[] =>
  req.user?.collection === "users" ? (req.user.roles ?? []) : [];

const isAdmin = gate(({ req }) => roles(req).includes("admin"));
const isEditor = gate(({ req }) => roles(req).some((role) => ["admin", "editor"].includes(role)));
const isStaff = gate(({ req }) => req.user?.collection === "users");
const ownPages = filter(({ req }) =>
  req.user?.collection === "users" ? { owner: { equals: req.user.id } } : false
);

export const accessPolicy = defineAccessPolicy({
  collections: {
    users: {
      create: isAdmin,
      read: isStaff,
      update: isAdmin,
      delete: isAdmin,
      unlock: isAdmin,
      admin: isStaff,
      fields: { roles: { update: isAdmin } },
    },
    pages: {
      create: isEditor,
      read: or(isAdmin, and(isStaff, ownPages)),
      update: or(isAdmin, and(isEditor, ownPages)),
      delete: isAdmin,
      readVersions: or(isAdmin, and(isStaff, ownPages)),
      fields: { internalNote: { read: isAdmin } },
    },
    "ab-experiments": { create: nobody, read: isStaff, update: nobody, delete: nobody },
    "payload-kv": "payload-default",
    "payload-locked-documents": "payload-default",
    "payload-preferences": "payload-default",
    "payload-migrations": { create: nobody, read: isAdmin, update: nobody, delete: nobody },
  },
  globals: {
    settings: { read: anyone, update: isAdmin },
  },
  jobs: { run: isAdmin, queue: isAdmin, cancel: isAdmin },
  plugins: {
    ab: { duplicate: isEditor, manage: isAdmin },
  },
  allowedEndpoints: [
    { method: "get", path: "/health", reason: "Load balancer health check, returns no data" },
  ],
}) satisfies AccessPolicy<Config>;
```

Apply it to the result of `buildConfig`:

```ts
// src/payload.config.ts
import { buildConfig } from "payload";
import { withAccessPolicy } from "@focus-reactive/payload-plugin-guard";
import { abPlugin } from "@focus-reactive/payload-plugin-ab";
import { accessPolicy } from "./access.policy";

export default withAccessPolicy(
  accessPolicy,
  buildConfig({
    // ...
    plugins: [abPlugin({ access: accessPolicy.plugins.ab })],
  })
);
```

`withAccessPolicy` works on the sanitized config, so it also covers the collections Payload adds after the plugins have run.
It does three things, in this order:

1. Assigns every entry to the config.
   A `readVersions` filter is rewritten for the versions collection, so it is written with the document's own field paths.
2. Checks the policy against the config and throws one error that lists every problem:
   a collection, global or field with no entry; an entry for a slug that does not exist; `"payload-default"` on a collection that is not Payload-internal; a hand-written access function left on a collection, global or field; a guarded plugin whose capabilities are missing from `plugins` or were given different gates; a plugin-locked operation that is not `nobody`.
3. Runs the endpoint census after the project's own `onInit` (see below).

Rules worth knowing:

- An auth collection needs `admin`; other collections cannot have it.
- A collection or global with versions needs `readVersions`.
- `"payload-default"` keeps Payload's own access and is accepted only for `payload-preferences`, `payload-locked-documents`, `payload-jobs`, `payload-kv`, the folders collection and `payload-query-presets`.
  Query presets accept nothing else, because their access carries the per-preset sharing rules.
  `payload-migrations` needs a real entry: Payload gives it no access of its own, which lets any logged-in user read it.
- A plugin field with its own access fails the boot until the policy gives that field an entry.
- After adding a collection, add its policy entry and run `payload generate:types`.

## Predicates

A **gate** answers yes or no.
A **filter** answers yes, no, or a `where` that limits the documents.
Only a strict `true` allows; a gate that returns anything but a boolean, or a filter that returns an empty object, throws.

Payload reads any truthy result as "allow" on `create`, on field access, on `admin` and on jobs, so those take gates only.
A `Gate` is accepted wherever a `Filter` is, never the other way round.

| Helper | Result |
| --- | --- |
| `gate(({ req }) => boolean)` | a gate |
| `filter(({ req, id, data }) => boolean \| Where)` | a filter |
| `and(...predicates)`, `or(...predicates)` | a gate when every input is a gate, otherwise a filter |
| `not(gate)` | a gate |
| `forVersions(filter)` | the filter with paths rewritten for the versions collection (`title` to `version.title`, `id` to `parent`) |
| `nobody` | a gate that is always false |
| `anyone` | a gate that is always true, for deliberately public reads |
| `panelUser` | a gate that is true for a user of the admin user collection who may open the admin |

`principalOf(req)` returns who is calling: `anonymous`, `foreign` (a user of another auth collection, or one the admin collection's `access.admin` refuses) or `panel`, together with the channel (`session`, `api-key`, `mcp`).
`panelUser` is a floor, never a grant: low-role users and MCP agents are `panel` too.
The `admin` gate of the admin user collection cannot itself use `panelUser`.

## A guarded plugin

```ts
import type { CollectionSlug } from "payload";
import { createGuardedPlugin, GuardError, project } from "@focus-reactive/payload-plugin-guard";

interface AbOptions {
  collections: string[];
  cronSecret?: string;
}

export const abPlugin = createGuardedPlugin<AbOptions, "duplicate" | "manage">({
  name: "ab",
  capabilities: ["duplicate", "manage"],
  owns: () => ({ collections: ["ab-experiments"] }),
  manages: (options) => options.collections,
  setup: ({ config, options, guard }) => {
    guard.endpoint({
      kind: "panel",
      capability: "duplicate",
      method: "post",
      path: "/duplicate",
      input: (raw) => {
        const { collection, id } = raw as { collection?: unknown; id?: unknown };
        if (typeof id !== "string") {
          throw new GuardError(400, "id is required");
        }
        return { collection: guard.slug(collection) as CollectionSlug, id };
      },
      handler: async ({ input, caller }) => {
        const source = await caller.findByID({ collection: input.collection, id: input.id });
        const { id: _id, ...data } = source;
        const copy = await caller.create({ collection: input.collection, data });
        return { id: copy?.id ?? null };
      },
    });

    guard.endpoint({
      kind: "machine",
      secret: options.cronSecret,
      method: "post",
      path: "/rotate",
      input: () => undefined,
      handler: async ({ system }) => {
        const running = await system("rotate running experiments").find({
          collection: "ab-experiments",
        });
        return project(running, (result) => ({ rotated: result.totalDocs }));
      },
    });

    return {
      ...config,
      collections: [
        ...(config.collections ?? []),
        guard.collection({
          slug: "ab-experiments",
          locked: ["create", "update", "delete"],
          fields: [
            { name: "parent", type: "text", required: true },
            guard.serverField({ name: "startedBy", type: "number" }),
          ],
          hooks: { beforeChange: [guard.stamp("startedBy", ({ req }) => req.user?.id)] },
        }),
      ],
    };
  },
});
```

The project passes the gates from its policy; `access` is a required option with no default:

```ts
abPlugin({ collections: ["pages"], cronSecret: process.env.AB_CRON_SECRET, access: accessPolicy.plugins.ab });
```

`withAccessPolicy` checks that the plugin got exactly the gates in `policy.plugins.ab`.
A guarded plugin refuses to start when the config did not go through `withAccessPolicy`.

### Endpoints

`guard.endpoint()` registers the endpoint at the root, under `/<plugin name>/`, so the example above answers `POST /api/ab/duplicate`.
The guard never adds an endpoint to a collection or a global.

| Kind | Who gets in | Handler gets |
| --- | --- | --- |
| `panel` | 401 for anonymous, 403 for a foreign user, 403 for a channel not in `channels` (default `["session"]`), then the capability gate | `input`, `caller`, `system`, `principal`, `req`, `params`, `query` |
| `machine` | `Authorization: Bearer <secret>`, compared in constant time; an empty secret leaves the endpoint unregistered | `input`, `system`, `req`, `params`, `query` |
| `public` | anyone | `input`, `req`, `params`, `query` |

- `POST`, `PUT`, `PATCH` and `DELETE` need `Content-Type: application/json` and an `input` parser; the body is capped at `maxBodyBytes` (64 KiB by default).
  The parser throws on invalid input and the request is answered with 400.
- The handler returns data (sent as JSON) or a `Response`.
- A thrown error is logged in full and answered with a generic body.
  Throw `GuardError(status, publicMessage)` to choose the status and the message.

### Local API: `caller` and `system`

`caller` runs the Local API as the requesting user, with `overrideAccess: false`; it does not accept `overrideAccess`, `user` or `showHiddenFields`.

- A refused read and a missing document look the same: `findByID`, `update` and `delete` throw the same `NotFound`, `find` returns an empty page and `count` returns zero.
- `create`, `update`, `duplicate` and `updateGlobal` return the document as the caller may read it, or `null`.
- `duplicate` needs the caller's own read right on the source and create right on the collection; a source the caller cannot read throws the same `NotFound` as a missing one.
- `update` and `delete` take an `id`; `delete` returns `{ id }`.
- `caller.can("update", { collection, id })` answers with the caller's own right on that document.

`system(reason)` runs with access off, at depth 0 by default, and only on the slugs the plugin `owns` and `manages`.
Its results are branded: an endpoint refuses to return them, or anything inside them, until they go through `project(result, (value) => ...)`, which returns plain data.
Outside a plugin, the same functions are available as `caller(req)` and `system(req, reason, slugs)`.
Their types are exported as `Caller` and `System`, for helpers that take them as an argument.

### Owned data and fields

- `guard.collection()` and `guard.global()` create the plugin's own collections and globals.
  They take no `access` and no `endpoints`: access comes from the policy only.
  A `locked` operation must be `nobody` in the policy, so nobody reaches it over REST or GraphQL and the plugin writes through `system`.
  Consumer `overrides` add fields and hooks; they cannot remove plugin fields or set access.
- `guard.serverField(field)` closes `create` and `update` on a field, so only `system` writes it.
- `guard.stamp(fieldName, ({ req, operation }) => value)` is a `beforeChange` hook that overwrites the field on every write that carries a user.
- `guard.slug(input)` returns the slug when the plugin manages it, otherwise throws `GuardError(400)`.
  Its type covers collections and globals; narrow it when the plugin manages only collections.
- `guard.hook(fn)` gives a hook `caller` and `system` bound to the plugin.

## Endpoint census

After the project's `onInit`, the guard walks the final config and classifies every endpoint as Payload core, made by the guard, or unregistered.
The boot fails when an unregistered root endpoint is not in `policy.allowedEndpoints`, or when any custom endpoint sits on a collection or a global, where it can shadow Payload's own routes.
After the census the endpoint arrays are frozen.

`census(payload)` returns the same report, with custom GraphQL queries and mutations, job tasks and workflows, and admin views.

## Helpers

- `safeEqual(a, b)`: constant-time string comparison.
- `escapeHtml(text)`: escapes `& < > " '`.
- `sandboxHeaders()`: `Content-Security-Policy: sandbox` and `X-Content-Type-Options: nosniff`, for responses that render user content.
- `publicUser(user, nameField)`: `{ id, name }`, never the email.
- `safeFetch(url, { allowedHosts, ...init })`: fetches only allowed hosts over http or https, refuses private, loopback and link-local addresses, and never follows redirects.
