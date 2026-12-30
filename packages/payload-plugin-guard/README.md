# Access policy and plugin guard for Payload CMS

`@focus-reactive/payload-plugin-guard`

The guard puts the access rules of a Payload CMS 3 project in one policy file, with an entry for every collection, global, job operation and plugin capability, and for the fields that need their own rule.
The config refuses to boot while an entry is missing, an entry names an unknown slug, or a hand-written access function is left in the config.
Plugins built on the guard read their rights from that file and run their endpoints and Local API calls through checked wrappers instead of checking `req.user` on their own.
It is for projects that use the `@focus-reactive/*` plugins, and for authors of Payload plugins and project code that need the same checks.

## Features

- **An access policy file** that assigns access to every collection, global and job operation of the final config, and to the fields it lists, checked against the generated types with `satisfies`.
- **Boot checks.** A missing entry, an entry for an unknown slug or a hand-written access function left in the config stops the boot with one error that lists every problem.
- **Typed predicates.** A gate answers yes or no, a filter answers yes, no or a `where`, and `and`, `or` and `not` combine them.
- **Guarded plugins.** A plugin declares named capabilities, the project grants each one with a gate, and the plugin's endpoints, collections and Local API calls go through the guard.
- **Local API wrappers.** `caller` runs as the requesting user with `overrideAccess: false`; `system(reason)` runs with access off, limited to the slugs a plugin owns, manages or reads.
- **Public site reads.** `site(payload)` and the `siteRender` gate give the site's own Local API reads a rule that no REST, GraphQL or admin request can match.
- **Routes and server actions.** `route()` and `action()` give Next.js route handlers and `"use server"` actions the same checks as plugin endpoints.
- **An endpoint census** that fails the config when an endpoint was registered outside the guard and was not reviewed.

## Requirements

- `payload` `^3.90.0`, its only peer dependency.
- Node 22.22 or later (`engines.node` is `>=22.22.0`).
  The guard was verified on Node 22, 24 and 26.
- The package is server-only.
  Its one runtime dependency is `undici`, which `safeFetch` uses to pin its connection.
- Run the server on Node, not on the bun runtime.
  There `safeFetch` throws, because bun's `fetch` cannot be pinned to the checked addresses, so every plugin request that goes through it fails.

## Quick start

```bash
pnpm add @focus-reactive/payload-plugin-guard
```

Write the policy next to `payload.config.ts` and check it against the generated types with `satisfies`.
A collection or global that has no entry, an entry for a slug that does not exist, or a missing operation is a type error.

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

## How is it different from Payload's own access functions?

Payload takes an access function on each collection, global and field, written where that collection is defined.
The guard uses the same Payload access, but every rule lives in one file and is checked against the final config:

- A collection or global with no entry stops the boot, and so does a hand-written access function left on a collection, global or field.
- Only a strict `true` allows.
  Payload reads any truthy result as "allow" on `create`, on field access, on `admin` and on jobs, so those take gates only.
- Payload's defaults admit any signed-in user.
  The guard accepts `"payload-default"` only on Payload-internal collections, and also requires a panel user there.
- `payload-migrations` needs a real entry, because Payload gives it no access of its own, which lets any logged-in user read it.
- Endpoints registered outside the guard fail the boot until the policy lists them with a non-empty reason.
- `unlock` on an auth collection is `nobody` unless the policy says otherwise, because Payload's own default admits every signed-in user of the admin collection, whatever `access.admin` says.

## The policy file

### Recommended type setup

`payload generate:types` normally ends `payload-types.ts` with `declare module "payload" { interface GeneratedTypes extends Config {} }`.
That block types Payload's slugs for every program that contains the file, and the policy brings the file into every program that imports `payload.config.ts`.
A program that imports the config and also builds other configs, such as integration tests with their own collections, then fails to type-check on every slug of its own.
Keep the block out of the generated file and give it its own file that only the app's `tsconfig.json` includes:

```ts
// payload.config.ts
typescript: { outputFile: path.resolve(dirname, "payload-types.ts"), declare: false },
```

```ts
// src/payload-generated-types.d.ts
import type { Config } from "./payload-types";

declare module "payload" {
  export interface GeneratedTypes extends Config {}
}
```

The policy still imports `Config` from `./payload-types` and is checked in every program that contains it, and the app keeps its typed Local API.
A test `tsconfig` that includes only its own folder does not pick up the `.d.ts` file.
Run `payload generate:types` after changing the option, and after adding a collection.

### Applying the policy

`withAccessPolicy` works on the sanitized config, so it also covers the collections Payload adds after the plugins have run.
Give Payload the config it returns.
An unchanged shallow copy (`{ ...config }`) also works.
A copy with any key changed after the policy was applied stops the boot and names the changed keys, so make such changes inside `buildConfig` or in a plugin.
It does four things, in this order:

1. Assigns every entry to the config.
   A `readVersions` filter is rewritten for the versions collection, so it is written with the document's own field paths.
2. Checks the policy against the config and throws one error that lists every problem:
   a collection or global with no entry; an entry for a slug that does not exist; `"payload-default"` on a collection that is not Payload-internal; a hand-written access function left on a collection, global or field; a guarded plugin whose capabilities are missing from `plugins` or were given different gates; a plugin-locked operation that is not `nobody`; a guarded plugin whose name is a collection slug or starts with `globals`, because Payload routes those paths to the collection or to globals and never reaches the plugin's endpoints.
3. Runs the [endpoint census](#endpoint-census) on the config.
4. Runs the census again after the project's own `onInit`.

Rules worth knowing:

- An auth collection needs `admin`; other collections cannot have it.
- A collection or global with versions needs `readVersions`.
- A config without globals may leave out the `globals` key; with globals, a missing key reports every global as missing.
- `"payload-default"` keeps Payload's own access and is accepted only for `payload-preferences`, `payload-locked-documents`, `payload-jobs`, `payload-kv`, the folders collection and `payload-query-presets`.
  Payload's defaults admit any signed-in user, so the guard also requires a panel user and refuses a user of another auth collection.
  Query presets accept nothing else, because their access carries the per-preset sharing rules.
  `payload-migrations` needs a real entry, because Payload gives it no access of its own, which lets any logged-in user read it.
  The global `payload-jobs-stats`, which Payload adds when a task or workflow has a `schedule`, needs `{ read: nobody, update: nobody }`, because the job scheduler reads and writes it through the database adapter, so no user needs it.
  The boot error names the entry to write for both.
- A plugin field with its own access fails the boot until the policy gives that field an entry.
- Field paths go through groups, arrays, named tabs and blocks: `layout.hero.secret` is the field `secret` of the block `hero` in the blocks field `layout`, whether the block is inline or referenced by slug from `config.blocks`.
  Access written by hand on a named tab fails the boot like on any other field.
  A block referenced by slug is one set of fields wherever it is used, so every entry that reaches one of its fields must give it the same gates.
  Every block in `config.blocks` is audited for hand-written field access, including blocks only rich text uses.
- After adding a collection, add its policy entry and run `payload generate:types`.

## Predicates

A **gate** answers yes or no.
A **filter** answers yes, no, or a `where` that limits the documents.
Only a strict `true` allows; a gate that returns anything but a boolean, or a filter that returns an empty object or a `where` with an `undefined` value (such as `{ owner: { equals: req.user?.id } }` when nobody is signed in), throws.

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
| `siteRender` | a gate that is true only for a read made through `site(payload)`, see [Reads of the public site](#reads-of-the-public-site) |

`principalOf(req)` returns who is calling: `anonymous`, `foreign` (a user of another auth collection, or one the admin collection's `access.admin` refuses) or `panel`, together with the channel (`session`, `api-key`, `mcp`).
`panelUser` is a floor, never a grant, because low-role users and MCP agents are `panel` too.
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

A plugin name is lowercase letters, digits and dashes, because it is the prefix of every endpoint path.

The definition lists the slugs the plugin's `system` may touch:

- `owns`: the collections and globals the plugin creates with `guard.collection` and `guard.global`.
- `manages`: the project's collections and globals the plugin reads and writes, the only slugs `guard.slug` accepts.
- `reads`: slugs the plugin's `system` may only read, such as the admin user collection; every write to them is refused.
  It gets the options and the sanitized config, so `reads: (_options, config) => [config.admin.user]` names the admin user collection whatever the project called it.

The project passes the gates from its policy; `access` is a required option with no default:

```ts
abPlugin({ collections: ["pages"], cronSecret: process.env.AB_CRON_SECRET, access: accessPolicy.plugins.ab });
```

`withAccessPolicy` checks that the plugin got exactly the gates in `policy.plugins.ab`.
A guarded plugin refuses to start when the config did not go through `withAccessPolicy`, on every init.

#### Generic options

A factory that takes a type argument, like `abTestingPlugin<TVariantData>(options)`, keeps it by annotating the exported constant; type arguments do not exist at runtime, so no cast is needed:

```ts
import { createGuardedPlugin, type GuardedPluginOptions } from "@focus-reactive/payload-plugin-guard";
import type { Plugin } from "payload";

const guarded = createGuardedPlugin<AbOptions, AbCapability>({ /* ... */ });

export const abTestingPlugin: <TVariantData extends object = object>(
  options: GuardedPluginOptions<AbOptions<TVariantData>, AbCapability>
) => Plugin = guarded;
```

#### Types for helpers

These are exported so a plugin can pass the facade or its pieces into helpers in other files:

| Type | What it is |
| --- | --- |
| `Guard<TCaps>` | the `guard` facade given to `setup`; `Guard<TCaps>["system"]` types a stored `guard.system` |
| `GuardedPluginOptions<TOptions, TCaps>` | the plugin's options with the required `access` |
| `HookArgs<H>` | the arguments of a Payload hook type `H` plus `caller` and `system` |
| `HookTools` | `{ caller, system }` as hooks get them |
| `PanelHandlerArgs<I>`, `MachineHandlerArgs<I>`, `PublicHandlerArgs<I>` | the arguments of an endpoint handler of each kind |
| `Caller`, `System<A>` | the Local API wrappers |

### Endpoints

`guard.endpoint()` registers the endpoint at the root, under `/<plugin name>/`, so the example above answers `POST /api/ab/duplicate`.
The guard never adds an endpoint to a collection or a global.

| Kind | Who gets in | Handler gets |
| --- | --- | --- |
| `panel` | 401 for anonymous, 403 for a foreign user, 403 for a channel not in `channels` (default `["session"]`), then the capability gate | `input`, `caller`, `system`, `principal`, `req`, `params`, `query` |
| `machine` | `Authorization: Bearer <secret>`, compared in constant time; an empty secret leaves the endpoint unregistered, and a secret shorter than 16 characters throws | `input`, `system`, `req`, `params`, `query` |
| `public` | anyone | `input`, `req`, `params`, `query` |

- `POST`, `PUT`, `PATCH` and `DELETE` need `Content-Type: application/json` and an `input` parser; the body is capped at `maxBodyBytes` (64 KiB by default).
  The parser throws on invalid input and the request is answered with 400.
- The handler's `input` is what the parser returns, with no type arguments to write.
  TypeScript reads an object from top to bottom, so the type reaches the handler only when `input` comes before `handler`; written after it, or left out on a `GET`, the handler gets `unknown`.
  A parser that only passes the body on, `input: (raw) => raw`, gives `unknown`, and the handler then checks the shape itself.
- The handler returns data (sent as JSON) or a `Response`.
- A thrown error is logged in full and answered with a generic body.
  Throw `GuardError(status, publicMessage)` to choose the status and the message.
  `GuardError` extends Payload's `APIError`, so thrown from a hook during a Payload REST or GraphQL request it is answered with its own status and message too.
- `GET /<plugin name>/capabilities` is registered for every plugin with capabilities and is reserved, as [Capability lookup for admin UI](#capability-lookup-for-admin-ui) describes.

#### Logging

| What happens | Level | Logged |
| --- | --- | --- |
| A 401 or 403 from a guarded endpoint: anonymous, foreign user, channel, capability gate, machine secret, or a `GuardError`/`APIError` with that status from the handler | `warn` | `guard: { plugin, kind, endpoint, capability, status, reason, principal: { kind, channel, user: { collection, id } } }` |
| A 401 or 403 thrown inside `guard.hook` | `warn` | `guard: { plugin, hook, status, reason, principal }`, where `hook` names the collection or global, field and operation |
| A not-found answer or another 4xx | not logged | |
| Anything else thrown | `error` | the error |

Request bodies, headers, secrets and user emails are never logged.
A stream of refusals from one principal or address is what probing looks like.
`withAccessPolicy` sets Payload's own `loggingLevels.GuardError` to `info` unless the project set it, so Payload does not log a refused hook again as an error.

#### Listening to refusals

To count refusals, alert on them or send them to a store of your own, pass `onRefusal` as the third argument of `withAccessPolicy`:

```ts
export default withAccessPolicy(accessPolicy, buildConfig({ /* ... */ }), {
  onRefusal: ({ status, plugin, method, path, principal, channel, reason, capability }) => {
    metrics.increment("guard.refusal", { plugin, reason });
  },
});
```

It hears every refusal the table above logs at `warn`, after it is logged.
`reason` is `anonymous`, `foreign`, `channel`, `capability` or `secret` when the guard refused the caller, and `access` for a 401 or 403 thrown inside a handler or a guarded hook.
`principal` is the principal's kind and `channel` its channel; the event carries no user, request, body or header, and it is frozen.
The listener cannot change the answer.
The guard does not wait for it, and an error it throws or a promise it rejects is logged as an error while the request is still refused as before.

### Capability lookup for admin UI

Every guarded plugin with capabilities answers `GET /api/<plugin name>/capabilities` with one boolean per capability of that plugin, for the user who asks:

```ts
// a client component of the ab plugin
const { routes } = useConfig().config;
const response = await fetch(`${routes.api}/ab/capabilities`, { credentials: "include" });
const can = (await response.json()) as { createVariant: boolean; splitTraffic: boolean };
```

- The answer is computed with the gates from the policy and sent with `Cache-Control: no-store`.
- Anonymous callers get 401; a foreign user or a channel other than `session` gets 403, as on a panel endpoint.
- It lists only the asking plugin's capabilities and says nothing about other users.
- Use it to hide or disable controls; every request is still checked on the server.

### Capability check on the server

`holdsCapability(req, { plugin, capability })` answers whether the request holds a capability of a guarded plugin, with the same checks as a panel endpoint: a panel user, on a listed channel (`channels`, default `["session"]`), whom the plugin's gate from the policy admits.
Use it where no guarded endpoint runs: a server component of an admin view, a hook, or a check of a stored grant when the user it names comes back.

```ts
import { holdsCapability } from "@focus-reactive/payload-plugin-guard";

const canSeeSessions = await holdsCapability(req, { plugin: "analytics", capability: "viewSessions" });
```

- It answers `false` to anonymous callers, foreign users and other channels; it never throws for them.
- It throws when the plugin or the capability does not exist, or when the config did not go through `withAccessPolicy`, because that is a mistake in the code, not an answer.
- A capability is never enough on its own: check the user's right on the document as well, as a panel endpoint does.

### MCP tools and skills

A guarded plugin can give AI agents its own tools and a skill through `@payloadcms/plugin-mcp`.
MCP access is closed by default: a tool exists only for a capability the project grants for MCP, in the plugin's policy entry.

```ts
plugins: {
  ab: {
    createVariant: isEditor,
    splitTraffic: isAdmin,
    mcp: { createVariant: isEditor },
  },
},
```

An agent acts for the user who owns the MCP API key and never gets more than that user has in the panel.
`mcp` only narrows: a capability works over MCP when the panel gate admits the user and the `mcp` gate of that capability admits them too.
A capability with no `mcp` gate is refused over MCP.
Write `mcp: "all"` to allow every capability over MCP with the panel gates alone:

```ts
plugins: {
  ab: { createVariant: isEditor, splitTraffic: isAdmin, mcp: "all" },
},
```

The gates a plugin reads from `options.access` follow the same rule for a caller on the `mcp` channel.
So a plugin hook that checks a capability also holds when an agent writes through Payload's own collection tools.
When the project has `mcpPlugin` and the plugin's entry has `mcp`, the guard adds the plugin's skill and its granted tools to the MCP plugin's options before it runs.

```ts
import { z } from "zod";

setup: ({ config, guard }) => {
  guard.tool({
    name: "createVariant",
    capability: "createVariant",
    description: "Creates an A/B test variant of a page. Read the ab skill first.",
    parameters: { collection: z.enum(["pages"]), id: z.union([z.string(), z.number()]) },
    input: parseCreateVariantInput(guard.slug),
    handler: async ({ input, caller }) => await createVariant({ input, caller }),
  });
  guard.skill({
    description: "A/B tests of pages: create a variant, edit it, split traffic, stop a test.",
    body: "# A/B testing\n\nA variant is a copy of an original page...",
  });
  return config;
};
```

- The tool is named `<plugin>_<name>` (`ab_createVariant`).
  It runs only for a panel user on the `mcp` channel whom both the panel gate and the `mcp` gate admit; everyone else gets `{ "error": "Forbidden" }`, and the refusal is logged.
- A tool whose capability has no `mcp` grant is not registered.
  The skill is registered when the plugin's entry has `mcp`, even an empty `mcp: {}`, which suits a plugin that agents use only through collection tools.
- `parameters` is the zod shape MCP clients see; `input` still parses and caps what arrives, as for an endpoint.
- The handler gets `caller`, so it acts with the rights of the user the MCP API key belongs to.
  A `GuardError` answers with its public message, a refusal from Payload with `Forbidden` (logged as a refusal), a document the user cannot see with `Not found`, and any other error with a generic message, with details only in the server log.
- Text that people wrote and a tool returns goes through `fenceUntrusted(text)`, which strips every `<untrusted>` tag variant and wraps the text in `<untrusted>...</untrusted>`; add `untrustedText: UNTRUSTED_NOTICE` to the answer.
  `fenceUntrustedDeep(value)` does the same for every string inside an object or array, keys and non-string values untouched; use it when a tool returns a whole result of visitor- or user-written strings.
- The skill is short Markdown for agents: when to use the plugin, the steps, and the rules.
  The guard adds one `getSkill` tool and one line per skill to the MCP server instructions, so an agent knows which skill to read before it uses a plugin's tools.
- Each tool, `getSkill` included, gets a switch on every MCP API key, like any custom MCP tool.
  Payload turns a new switch on for existing keys, and with database migrations each tool adds a column to `payload-mcp-api-keys`, so create a migration.
- The plugin must run before `mcpPlugin`, which Payload runs with `order: 10`; otherwise building the config fails with an error that says so.

### Local API: `caller` and `system`

`caller` runs the Local API as the requesting user, with `overrideAccess: false`; it does not accept `overrideAccess`, `user` or `showHiddenFields`.

- A refused read and a missing document look the same: `findByID`, `update` and `delete` throw the same `NotFound`, `find` returns an empty page and `count` returns zero.
- `findByIDOrNull` and `findGlobalOrNull` answer `null` instead of throwing when the document is missing or the caller may not read it, so a plugin never catches `Forbidden` or `NotFound` by hand.
  `findGlobal` itself throws Payload's `Forbidden` when the policy refuses the read.
- `create`, `update`, `duplicate` and `updateGlobal` return the document as the caller may read it, or `null`.
- `duplicate` needs the caller's own read right on the source and create right on the collection; a source the caller cannot read throws the same `NotFound` as a missing one.
- `update` and `delete` take an `id`; `delete` returns `{ id }`.
- `caller.can("update", { collection, id })` answers with the caller's own right on that document.
- `findVersions`, `findVersionByID` and `findGlobalVersions` apply `readVersions`; a refused version throws the same `NotFound` as a missing one and a refused list is an empty page.
- `restoreVersion` needs the caller's own read right on the version and update right on the document, and returns the document as the caller may read it, or `null`.
- Reads accept `draft: true` for any collection, including ones the plugin cannot type.

`system(reason)` runs with access off, at depth 0 by default, and only on the slugs the plugin `owns` and `manages`, plus reads of the slugs it lists in `reads`.
Endpoint handlers and `guard.hook` get it bound to the plugin; `guard.system(req, reason)` gives the same `system` anywhere else in the plugin, such as a job handler, a hook added without `guard.hook` or a helper that only has `req`.
A call keeps its `locale` to itself, and its `context` too when you pass one: neither reaches the request or the operations that run beside it.
A hook inside the call still reads and writes every other key of the request's context, so notes that hooks share, such as a list of paths to revalidate, keep working.
To copy that context, a hook spreads it (`{ ...req.context }`); `structuredClone` does not take it.
Inside a transaction, a missing document or a refused read answers `null` or an empty page and leaves the transaction open; where Payload itself has rolled it back, such as for a refused `count`, the error is thrown instead of hidden.
Its results are branded.
An endpoint refuses to return them, or anything inside them, until they go through `project(result, (value) => ...)`, which returns plain data.
The handler of `guard.endpoint`, `route()` and `action()` does not compile when its return type carries the brand, and the response is checked again at runtime; a return typed `any`, such as a React element, compiles and is still checked at runtime.
It has the same methods as `caller` except `duplicate`, `can` and `findGlobalOrNull` (`findByIDOrNull` answers `null` for a missing document), plus writes the Local API cannot express:

- `updatePublishedWithoutDraft({ collection, id, data })` sets fields on the published document and leaves its latest draft as it is, for example a value that must go live without publishing the editor's unfinished changes.
  `data` is keyed by the path of a field, such as `price` or `meta.canonical`; the other fields of a group stay as they are stored.
  A field inside array or blocks rows or inside a localized group has no path of its own, so pass the whole field.
  A `point` is refused, because it is stored in another form than it is read.
  Values of any stored type are in the shape a read with `locale: "all"` and `depth: 0` returns: a localized field is an object with a value per locale, a relationship is an id, and a whole group replaces the stored group.
  Every array and blocks row needs its own `id`, not the `id` of a row in another document.
  It checks the type of single-value scalar fields; the plugin answers for the rest.
  It writes the stored document through the database adapter: no hooks, no validation, no new version.
  The latest version gets the same values when it is not a draft, because the next save starts from it.
  It returns `false` when the document has no published version.
  In a collection without drafts it writes the document itself.
- `lockUntilCommit(key)` waits until no other transaction of the plugin holds the key, and holds it until this one ends.
  Take it before you read a value that you change and write back, or two saves at the same moment can drop each other's change on Postgres.
  It does nothing outside a transaction, and on SQLite and MongoDB, where the database itself refuses or delays the second write.
- `lockDocument({ collection, id })` waits for other transactions that changed the document, so an `update` right after it starts from their values and does not write older ones back.
- `findStored({ collection, where, draft })` reads documents as they are stored, with every locale and without the hooks of the project, for a check that must not depend on what an `afterRead` hook returns or expects.
  Documents in the trash are left out.
- `insertRow({ collection, data })`, `updateRowIf({ collection, id, where, data })` and `deleteRows({ collection, where })` write rows of a collection the calling plugin owns and locks for that operation (`create`, `update`, `delete`), through the database adapter: no hooks, no validation, no versions, no access.
  They are for stores only the plugin writes: an append-only log that a hook refuses to change, or a compare-and-set that must be one statement.
  `updateRowIf` updates the row with `id` only while it also matches `where`, and returns `null` when it no longer does.
  A collection that the calling plugin does not own, or whose operation it does not lock, is refused, even when another plugin owns and locks it.
  Only the `system` of a guarded plugin writes rows, and the standalone `system(req, reason, slugs)` refuses them.

These, `lockDocument` and `updatePublishedWithoutDraft` are the guard's only database writes, so a plugin never needs `payload.db`.
Outside a plugin, the same functions are available as `caller(req)` and `system(req, reason, slugs)`.
The standalone `system` has the same reads and writes on the slugs it is given, except row writes, because it belongs to no plugin that could own and lock a collection.
Their types are exported as `Caller` and `System`, for helpers that take them as an argument.

### Reads of the public site

A site that renders next to Payload reads its content through the Local API, with no user.
Give those reads their own rule with the gate `siteRender`, and make them with `site(payload)`:

```ts
// src/access.policy.ts
const published = filter(() => ({ _status: { equals: "published" } }));
// ...
pages: { read: or(isStaff, and(siteRender, published)), /* ... */ },
```

```ts
// the site's data layer
import { site } from "@focus-reactive/payload-plugin-guard";

const { docs } = await site(payload).find({ collection: "pages", where: { slug: { equals: slug } } });
```

- `siteRender` is true for a read made through `site(payload)`, and for the reads Payload makes on its behalf: the relations it populates and the hooks that pass its `req` on.
- It is false for REST, GraphQL, the MCP endpoint and every request of the admin panel.
  The admin renders its pages and answers its server functions (form state, list and document views, folders) through the Local API, with the signed-in user or with none, so a rule on `req.payloadAPI === "local"` or on a missing user admits the admin panel too.
- No request can set it.
  `site()` marks the read with an object only the guard holds, and no body, header or query equals it.
- `site()` reads with `overrideAccess: false` and refuses `overrideAccess`, `req`, `showHiddenFields` and `disableErrors`.
  It has `find`, `findByID`, `findByIDOrNull`, `count` and `findGlobal`, and no writes.
- It takes `user`, for example the signed-in editor of a draft preview.
  The read then gets what the policy gives that user or the site.
- Use `siteRender` only in read rules, and limit it to what every visitor may see, such as published documents, because any server code that calls `site()` reads what it admits.
- `site()` reads outside the transaction of a request; a hook reads with `caller(req)` or `system(req, reason, slugs)`.

### Owned data and fields

- `guard.collection()` and `guard.global()` create the plugin's own collections and globals.
  They take no `access` and no `endpoints`, because access comes from the policy only.
  A `locked` operation must be `nobody` in the policy, so nobody reaches it over REST or GraphQL and the plugin writes through `system`.
  Consumer `overrides` add fields and hooks; they cannot remove plugin fields or set access.
- `guard.serverField(field)` closes `create` and `update` on a field, so only `system` writes it.
  A policy `fields` entry for it can say `nobody` or set `read`, and the boot fails when it opens `create` or `update`.
- `guard.lockField(field, (doc) => boolean)` closes `update` on a field for the documents the function answers `true` for: the admin shows the field disabled there, and a write as a user keeps the stored value.
  It only narrows: with a policy entry for the field, both must allow the write, and the policy cannot lift the lock.
  Hand-written access on the field is refused at boot as on any field; when the policy replaces it, the lock stays.
  `create` stays open, and `system` still writes the field.
- `guard.stamp(fieldName, ({ req, operation }) => value)` is a `beforeChange` hook that overwrites the field on every write that carries a user.
- `guard.slug(input)` returns the slug when the plugin manages it, otherwise throws `GuardError(400)`.
  Its type covers collections and globals; narrow it when the plugin manages only collections.
- `guard.hook(fn)` turns `fn` into a Payload hook that also gets `caller` and `system` bound to the plugin.
  The hook type comes from where the hook is placed (`hooks: { afterChange: [guard.hook(...)] }`) or is named: `guard.hook<CollectionAfterChangeHook>(fn)`.
  A hook written in another file types its arguments with `HookArgs<CollectionAfterChangeHook>`.

## Routes and server actions in project code

`route()` and `action()` give a Next.js route handler and a `"use server"` action of the project the same checks as `guard.endpoint`.
The handler never gets `payload`.
It gets `caller`, which acts with the rights of the request's user, and in every kind `system(reason, slugs)`, the standalone system.

```ts
// src/app/(frontend)/next/preview/route.ts
import config from "@payload-config";
import { route } from "@focus-reactive/payload-plugin-guard";
import { redirect } from "next/navigation";
import { isEditor } from "@/access.policy";

export const GET = route({
  config,
  method: "GET",
  kind: "panel",
  gate: isEditor,
  input: (raw) => ({ path: String((raw as { path?: unknown }).path ?? "/") }),
  handler: ({ input }) => {
    redirect(/^\/(?![/\\])/u.test(input.path) ? input.path : "/");
  },
});
```

```ts
// src/lib/search/search.ts
"use server";

import config from "@payload-config";
import { action } from "@focus-reactive/payload-plugin-guard";
import { headers } from "next/headers";

export const search = action({
  config,
  headers,
  name: "search",
  kind: "public",
  input: (raw) => ({ query: String((raw as { query?: unknown }).query ?? "").slice(0, 200) }),
  handler: async ({ input, caller }) => {
    const pages = await caller.find({ collection: "pages", where: { title: { like: input.query } } });
    return pages.docs.map((page) => ({ id: page.id, title: page.title }));
  },
});
```

| Kind | Who gets in | Handler gets |
| --- | --- | --- |
| `panel` | a principal of the admin user collection on a channel in `channels` (default `["session"]`) whom `gate` admits; 401 for anonymous, 403 otherwise | `input`, `caller`, `system`, `principal` |
| `machine` | a request that presents `secret`, compared in constant time; an empty secret answers 404, and a secret shorter than 16 characters throws | `input`, `caller` (anonymous), `system` |
| `public` | anyone | `input`, `caller` (with the request's rights), `system` |

- `system(reason, slugs)` is the same in every kind: access off, limited to `slugs`, results branded until `project()`.
  A `public` handler gets it too, because project code has no `req` to call `system` with otherwise, and a route that anyone may call still has work no visitor may do directly, such as provisioning the user of a verified sign-in.
  Since anyone can trigger it, keep it to work whose outcome does not depend on who calls, and return only what `project()` lets through.
- `config` is the config `withAccessPolicy` returned, or the promise of it, such as the `@payload-config` import.
  When Payload cannot start for it, the config did not go through `withAccessPolicy`, or its boot failed, a route answers a generic 500 and an action `{ ok: false, status: 500, error }`, and the error is logged with `console.error`, since there is no Payload logger to use.
- `gate` is a gate, such as one from the policy file; anything else throws when the route or action is defined.
- A route also hands the handler `request` and the route's `params`.
  `method` must match the request (a `GET` route also answers `HEAD`), or it answers 405.
  `POST`, `PUT`, `PATCH` and `DELETE` need `Content-Type: application/json` and an `input` parser, and the body is capped at `maxBodyBytes` (64 KiB by default).
  A `GET` parser gets the search parameters as an object.
  A `machine` route reads the secret from `Authorization: Bearer <secret>`, or from `token(request)`, for a link that carries it in the query, such as the preview link of Live Preview.
- An action takes `headers` (pass `headers` from `next/headers`), a `name` for the log, and an `input` parser for its one argument, capped at `maxInputBytes` (64 KiB by default, form data included).
  A `machine` action reads `Authorization: Bearer <secret>`.
  It answers `{ ok: true, data }` or `{ ok: false, status, error }`.
- The answers to a refusal, invalid input and a thrown error are the same generic bodies an endpoint gives, and the refusals are logged and heard by `onRefusal` with `plugin` left out.
- `redirect()`, `notFound()` and the other errors Next throws to end a request (an error with a `digest`) pass through unchanged.
- Returning a `system()` result without `project()` answers 500, as in an endpoint.
- `bun run check-security` accepts a `"use server"` file whose every exported value is an `action()` call, without a `security-allow` comment.

## Endpoint census

The census walks the config and classifies every endpoint as Payload core, made by the guard, or unregistered.
Payload core is every endpoint Payload registers itself, including those of optional features such as API key reveal (`auth.useAPIKey.reveal`) and `orderable` collections.
Core endpoints are recognised by handler identity against a reference config the guard builds; the handlers Payload creates anew for each config, such as the `POST /reorder` of `orderable`, are recognised by their place and their source text.
It fails when an unregistered root endpoint is not in `policy.allowedEndpoints`, or when any custom endpoint sits on a collection or a global, where it can shadow Payload's own routes.

A plugin that is not built on the guard registers its endpoints the same way your own code does, so each of them needs an entry.
Some appear only when an environment variable is set, and then the census fails on the deployment and not on your machine.
`@payloadcms/storage-vercel-blob` with `clientUploads: true` is one.
With `BLOB_READ_WRITE_TOKEN` set, it adds `POST /vercel-blob-client-upload-route`.
Read what the endpoint checks before you allow it, and write that down as the reason:

```ts
allowedEndpoints: [
  {
    method: "post",
    path: "/vercel-blob-client-upload-route",
    reason: "Vercel Blob client uploads; the storage plugin requires a signed-in user with create or update access to the upload collection",
  },
],
```

It runs twice:

- In `withAccessPolicy`, so a config with an endpoint the census refuses never reaches Payload.
  The promise `withAccessPolicy` returns rejects, and every Payload init that awaits it fails.
- After the project's `onInit`, for the root endpoints added there.

The endpoint lists cannot change outside these checks:

- The collection and global endpoint arrays are frozen when the policy is applied.
- The root endpoint array accepts changes only during the first `onInit` of the config, and is frozen after it.
- A config whose `onInit` never runs, because Payload was started with `disableOnInit` or because Payload's development reload swapped it in, keeps the root list the first census checked.

`@payloadcms/next` adds its Open Graph image route, `GET /og`, to the root endpoints on the first API request, which can come before or after the census.
The guard treats it as core when it arrives after `withAccessPolicy` and outside `onInit`, and lets it in after the census; it is the only change the frozen root array accepts.
Its handler cannot be imported from outside the Next.js bundle, so it is recognised by when it arrives and by its shape, not by identity.
A `GET /og` registered in the config or during `onInit` is classified like any other endpoint.

`census(payload)` returns the same report, with custom GraphQL queries and mutations, job tasks and workflows, and admin views.

### A failed boot is final

When a boot check of the guard fails for a config, the config stays refused for the life of the process:

- Every later Payload init of that config fails with the same error.
  This matters because Payload retries a failed init on the next request and skips `onInit` on that retry.
- Access functions from the policy, guarded endpoints, `caller`, `system` and `holdsCapability` throw that error for a request of that config; guarded endpoints, `route()` and `action()` answer it with a generic 500.

The boot checks are the policy check, the census, the check that Payload got the config `withAccessPolicy` returned or an unchanged copy of it, and a guarded plugin's check that the config went through `withAccessPolicy`.
The guard repeats the last two, and refuses a config whose boot failed, when Payload sets up the database adapter, which every init does, also one that skips `onInit`.
A fixed config is a new config object, and the guard checks it anew.

## Helpers

- `safeEqual(a, b)`: constant-time string comparison.
- `escapeHtml(text)`: escapes `& < > " '`.
- `sandboxHeaders(allow?)`: `Content-Security-Policy: sandbox` and `X-Content-Type-Options: nosniff`, for responses that render user content.
  `allow` lifts only `scripts`, `forms`, `popups` or `modals` (`sandboxHeaders(["scripts"])` sends `sandbox allow-scripts`); the document always keeps an opaque origin, so its scripts never act as the CMS origin.
- `publicUser(user, nameField)`: `{ id, name }`, never the email.
- `safeFetch(url, { allowedHosts, timeoutMs, maxBytes, privateHosts, ...init })`: fetches only allowed hosts over http or https, refuses private, loopback, link-local, 6to4, Teredo and NAT64 addresses, and never follows redirects.
  - The connection goes only to the addresses that were checked.
    The host is resolved once, and the request never resolves it again, so a host that answers a public address for the check and a private one afterwards cannot reach the private one.
    Under the bun runtime, whose `fetch` cannot be pinned, `safeFetch` throws instead of fetching.
  - `timeoutMs` (10 seconds by default) aborts the request and the reading of its body; the call then rejects with a `TimeoutError`, and a `signal` you pass still aborts it too.
  - `maxBytes` caps the response body.
    A `Content-Length` above it rejects the call with a `GuardError(413)`, and a body that grows past it errors while it is read.
    Without it the body has no limit, so set it wherever the host is not fully trusted.
  - `privateHosts: { hosts, reason }` lets listed hosts resolve to private or loopback addresses, for a service the project runs on its own network, such as a local render service.
    Each host must also be in `allowedHosts`, both lists come from the project's config, never from a request, and the reason (at least ten characters) says why, so the allowance is visible in review.
    Redirects are still not followed, so an allowed private host cannot send the request anywhere else.

## FAQ

### Do I need the guard to use a `@focus-reactive` Payload plugin?

Yes, for every plugin built on it.
A guarded plugin refuses to start when the config did not go through `withAccessPolicy`, and `withAccessPolicy` checks that it got exactly the gates in `policy.plugins`.

### How do I stop Local API calls from skipping access control?

Use `caller(req)`, which runs the Local API as the requesting user with `overrideAccess: false`.
For reads of the public site, use `site(payload)` with a `siteRender` rule in the policy.
See [Local API: `caller` and `system`](#local-api-caller-and-system) and [Reads of the public site](#reads-of-the-public-site).

### Why does the boot fail on an endpoint I did not write?

The endpoint census refuses every root endpoint that is not Payload core, not made by the guard and not in `policy.allowedEndpoints`.
Read what the endpoint checks, then add it to `allowedEndpoints` with that as the reason, as in the Vercel Blob example in [Endpoint census](#endpoint-census).

### Can I run Payload on Bun with the guard?

No, run the server on Node.
Under the bun runtime `safeFetch` throws, so every plugin request that goes through it fails.
See [Requirements](#requirements).

### Where do roles come from?

From your own user collection.
A gate is a function of the request, so it reads roles wherever the project keeps them, such as `req.user.roles` in the policy example above.

## Ideal CMS and more plugins

This plugin is maintained by [FocusReactive](https://focusreactive.com/) in the [payload-plugins repository](https://github.com/focusreactive/payload-plugins), together with other plugins for Payload CMS.
[Ideal CMS](https://focusreactive.com/ideal-cms/) is a Payload CMS starter that comes with most of these plugins set up.
Create a project with `npx create-ideal-cms my-app`.
