# A/B testing for Payload CMS

`@focus-reactive/payload-plugin-ab`

[a/b variations demo](https://github.com/user-attachments/assets/a22b2abe-bd4f-4350-a0cc-e2628977d8fd)

This plugin runs A/B tests on [Payload CMS](https://payloadcms.com/) v3 pages served by Next.js.
Editors create page variants in the Payload admin and set each variant's share of traffic.
Next.js middleware routes visitors to the original or a variant before rendering, from a prebuilt manifest instead of a query on the pages.
Variants live in the same collection as the original page.

Setting up with an AI agent? Give it [this prompt](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-ab/AI_SETUP.md).

## Features

- **Variants are pages.** A variant is a copy of the original in the same collection, linked by `_abVariantOf`.
  Variant documents are hidden from the list view.
- **Variants panel in the admin.** The sidebar of an original page lists its variants with percentage inputs, and editors add, delete and stop tests there.
- **Fields that stay the original's.** `inheritedFields` lists what a variant may not change, such as a price; the plugin keeps those values equal to the original's.
- **Traffic split through drafts.** Percentage edits are staged on the original page.
  **Save draft** writes them to the variants' drafts, and **Publish** applies them to live traffic.
- **Edge routing from a manifest.** On every save or delete, hooks rebuild a JSON manifest keyed by URL path and write it to a storage adapter, a Payload global or Vercel Global Config.
  `createResolveAbRewrite` reads it in Next.js middleware and rewrites the request.
- **Sticky assignment.** A per-path cookie keeps a returning visitor in the same bucket for 90 days.
- **GA4 attribution.** `<ExperimentTracker>` sets the experiment, variant and visitor id on every later GA4 event, which the [`@focus-reactive/payload-plugin-analytics`](https://www.npmjs.com/package/@focus-reactive/payload-plugin-analytics) A/B tab reads.
- **Localization and multi-tenant.** One manifest entry per locale, and with `tenantField` every variant stays in its original's tenant.
- **Per-user access.** Two capabilities from your access policy, `createVariant` and `splitTraffic`, decide who creates variants and who changes the split.

## Requirements

- `payload ^3.90.0` and `@payloadcms/ui ^3.90.0`.
- `next` and `react` are optional peers, required only for the middleware and for analytics.
  `next` must be 15.2.9+, 15.3.9+ or 15.4.11+ on its minor line, or 16.3.3+, and `react` must be 19.
- Node 22.22 or later.
- [`@focus-reactive/payload-plugin-guard`](../payload-plugin-guard/README.md), with the config wrapped in `withAccessPolicy`.
  Your project's access policy file decides who may create variants and who may change the traffic split.
  Update it together with this plugin: an older guard refuses the locked slug and `inheritedFields` as "hand-written field access".
- `@vercel/global-config` for the Vercel Global Config adapter.

## Quick start

```bash
pnpm add @focus-reactive/payload-plugin-ab @focus-reactive/payload-plugin-guard
```

For the Vercel Global Config adapter, also install:

```bash
pnpm add @vercel/global-config
```

### Step 1: grant the plugin's capabilities in your access policy

The plugin reads every right from your project's access policy file; see the [guard README](../payload-plugin-guard/README.md) for the whole file.
Add the entries for the collection and global the plugin owns, and a gate for each capability:

```ts
// src/access.policy.ts
import {
  anyone,
  defineAccessPolicy,
  gate,
  nobody,
  panelUser,
} from "@focus-reactive/payload-plugin-guard";
import type { PayloadRequest } from "payload";

const rolesOf = (req: PayloadRequest): string[] =>
  req.user?.collection === "users" ? (req.user.roles ?? []) : [];

const isAdmin = gate(({ req }) => rolesOf(req).includes("admin"));
const isMarketer = gate(({ req }) =>
  rolesOf(req).some((role) => ["admin", "marketer"].includes(role))
);

export const accessPolicy = defineAccessPolicy({
  collections: {
    // ...your collections
    "ab-experiments": { create: nobody, read: panelUser, update: nobody, delete: nobody },
  },
  globals: {
    // ...your globals
    _abManifest: { read: anyone, update: nobody },
  },
  jobs: { run: isAdmin, queue: isAdmin, cancel: isAdmin },
  plugins: {
    ab: { createVariant: isMarketer, splitTraffic: isAdmin },
  },
});
```

`create`, `update` and `delete` of `ab-experiments`, and `update` of `_abManifest`, must be `nobody`; the boot fails otherwise.

### Step 2: register the plugin and wrap the config

```ts
// payload.config.ts
import { buildConfig } from "payload";
import { withAccessPolicy } from "@focus-reactive/payload-plugin-guard";
import { abTestingPlugin } from "@focus-reactive/payload-plugin-ab";
import { payloadGlobalAdapter } from "@focus-reactive/payload-plugin-ab/adapters/payload-global";
import { accessPolicy } from "./access.policy";

const abAdapter = payloadGlobalAdapter({
  serverURL: process.env.NEXT_PUBLIC_SERVER_URL ?? "",
});

export default withAccessPolicy(
  accessPolicy,
  buildConfig({
    plugins: [
      abTestingPlugin({
        storage: abAdapter,
        access: accessPolicy.plugins.ab,
        collections: {
          pages: {
            generatePath: ({ doc, locale }) => {
              const slug = doc.slug as string | undefined;
              if (!slug) return null;
              return locale ? `/${locale}/${slug}` : `/${slug}`;
            },
          },
        },
      }),
    ],
  })
);
```

`access` is required and has no default.
The plugin refuses to start without it, and `withAccessPolicy` checks that it got exactly the gates in `accessPolicy.plugins.ab`.

The plugin injects into every configured collection:

- the **Variants panel** in the sidebar of original pages, with percentage inputs and buttons to add and delete variants
- a **"Variant of"** relationship in the sidebar of variant pages
- the `_abVariantOf` and `_abPassPercentage` fields, hidden from editors
- `admin.baseListFilter` to hide variant documents from the list view
- `beforeChange`, `afterOperation` and `beforeDelete` hooks

Upload and auth collections cannot have variants; the plugin refuses to start with one configured.
"Add variant" copies the page with Payload's own Duplicate, so it needs a collection where that works: without `disableDuplicate` and without a custom `id` field.

### Step 3: wire up middleware

```ts
// middleware.ts
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { createResolveAbRewrite } from "@focus-reactive/payload-plugin-ab/middleware";
import { payloadGlobalAdapter } from "@focus-reactive/payload-plugin-ab/adapters/payload-global";

const storage = payloadGlobalAdapter<{
  bucket: string;
  rewritePath: string;
  passPercentage: number;
}>({
  serverURL: process.env.NEXT_PUBLIC_SERVER_URL ?? "",
});

const resolveAbRewrite = createResolveAbRewrite({
  storage,
  getBucket: (v) => v.bucket,
  getRewritePath: (v) => v.rewritePath,
  getPassPercentage: (v) => v.passPercentage,
});

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const result = await resolveAbRewrite(request, pathname, pathname, pathname);
  return result ?? NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next|api|favicon.ico).*)"],
};
```

Replace `api` in the `matcher` when your Payload REST API has another route: the middleware reads the manifest from that API, so it must never run for it.

## How it works

Variants live inside the same collection as the original page:

```
pages collection
├── original   slug: "about"         _abVariantOf: null
├── variant A  slug: "about--4ji9a2" _abVariantOf: <original id>
└── variant B  slug: "about--x2k1f0" _abVariantOf: <original id>
```

On every save or delete, hooks rebuild the **variant manifest**, a plain JSON object keyed by URL path, and write it to the storage adapter.
Next.js middleware reads the manifest at the edge to rewrite the request before any rendering happens.

```
Payload Admin  →  afterOperation hook  →  Storage Adapter
                                                              ↓
                                         { "/about": [variantA, variantB] }
                                                              ↓
                                              Next.js Middleware (edge)
                                                              ↓
                                           Route user to original or variant
```

## Access and capabilities

| Capability | Lets a user | Also needs, on the original page |
| --- | --- | --- |
| `createVariant` | create a variant with the Variants panel or `POST /api/ab/variants`, or link a document to an original page | read, create in the collection, update |
| `splitTraffic` | change a variant's share of traffic, in the panel or by writing `_abPassPercentage` | update |

The capability says who may act at all.
The document rights come from the policy entries you already wrote for the collection.

The Variants panel in the sidebar of the original page shows only what the user can do:

- **Create variant** and **Add variant** need `createVariant`, update rights on the page and create rights in the collection.
- The traffic split can be changed only with `splitTraffic` and update rights on the page.
  Everyone else sees the shares as read-only text, so their saves never carry a split the server would refuse.
- **Stop test** and **Delete variant** need delete rights in the collection.
- A user who can create no variant sees no panel on a page without a test.
- Payload's **Duplicate** on a variant gives a standalone page outside the test, so it needs no capability and leaves the split as it was; a new variant comes only from **Add variant**.

Endpoint and write rules:

- `POST /api/ab/variants` takes `{ "collection": "<slug>", "id": "<id>" }`.
  The collection must be one of the configured collections, and the slug field comes from `slugField` in the config.
  The copy is made with the caller's own rights and mirrors the original's status: a draft original gives a draft variant.
  Anonymous callers get 401; users of another auth collection and users without the capability get 403.
- A write that sets or changes `_abVariantOf`, or changes a variant's `_abPassPercentage` or tenant, is checked on the server for every caller, over REST, GraphQL and the Local API with `overrideAccess: false`.
  The caller needs the capability and update rights on the original page, and on the old original too when a variant moves.
  A variant cannot have variants, and with `tenantField` it must have its original's tenant.
- `_abPendingPercentages`, the split staged on the original page, needs `splitTraffic` and takes whole percentages from 1 to 99.
- Errors from the endpoint carry a generic message; details go to the server log.
  Refusals (401 and 403) from the endpoint and from the plugin's hooks are logged at `warn` with the capability and the caller's kind.
- `GET /api/ab/capabilities` answers a logged-in admin user with `{ "createVariant": boolean, "splitTraffic": boolean }` for that user, so custom admin UI can hide controls; the server still checks every write.

### What the plugin owns

| Slug | Kind | Written by | Read by |
| --- | --- | --- | --- |
| `ab-experiments` | collection | the plugin only | your policy's `read` |
| `_abManifest` | global, with the payload-global adapter | the plugin only | your policy's `read`, which must be `anyone` |

The manifest global must stay readable by anyone, because the site middleware reads it without a session.
For each original page with published variants, it holds the path of the page and the variants' buckets, which are their slugs, their rewrite paths and shares of traffic.
These are published pages that visitors can already reach, so the manifest discloses nothing more, as long as a custom `generateVariantData` returns only routing data.
Whatever `generateVariantData` returns is public.

## Fields that belong to the original

A test compares versions of the content, so some fields, such as a product's price, must be the same in every variant.
List them per collection in `inheritedFields`:

```ts
abTestingPlugin({
  // ...
  collections: {
    products: {
      generatePath,
      inheritedFields: {
        price: "readOnly", // shown on a variant, disabled
        currency: "hidden", // not shown on a variant
        "meta.canonical": "readOnly", // a field of a named group or tab
      },
    },
    pages: { generatePath }, // no list: only the slug is locked
  },
});
```

### Which fields to list

| The field | List it? |
| --- | --- |
| must be the same in every variant: price, currency, stock, category | yes |
| is computed by a hook from a listed field: price with tax | yes, together with that field |
| is computed by a hook from the variant's own content: reading time, search text | no, the hook keeps working on the variant |
| is what the test compares: title, sections, call to action | no |
| is the slug or the tenant | no, the plugin always manages them |

Any stored field can be listed: a number, a relationship, a date with its time zone, a localized field, a group, or a whole array or blocks field.

### What the plugin does

- **On a variant, the original's value always stays.** This is a rule of the test, not of a role: it holds for an admin, for a request over REST, GraphQL or MCP, for code that runs with access off and for the project's own hooks.
  Such a write succeeds and saves the other fields.
- **To change the value, change the original and publish it.** The hooks and the access rules of the field work there as usual, and all variants take the result, in every locale.
  Whoever may update the original changes these fields in its variants too, also in variants they may not update themselves.
- **Drafts stay drafts.** A draft save of a published original changes no variant, and values of an original that is not published reach only the drafts of its variants.
  A variant with unpublished edits gets the new values in its draft and in its published version, and its other edits stay unpublished.
- **A new variant starts with the original's values**, also when it is created or linked over the API with other values.
  Variants that existed before you listed a field get them the next time the original or the variant is saved.
- **Turning an existing page into a variant needs the right to change every listed field**, because the page takes the original's values and keeps them when it is unlinked again.
  Creating a new variant does not need that right.
- **A translation of a variant is its own.** Visitors of a locale see the original until the variant's own required fields are filled in there.
  The original's values are up to date in it from the start, so the form shows them when you translate the variant.
- `hidden` hides the field in the admin only; the API still returns it to whoever may read the variant.

### What can go wrong

A wrong list cannot break a running site: with generated Payload types an unknown path is a type error, and the plugin refuses to start, and says what to do, when a listed field:

- does not exist, for example because the plugin that adds it is registered after this one
- is the slug or the tenant field, which the plugin already manages
- is inside array or blocks rows, or inside a localized group: list the whole field
- is `unique`, holds a unique field or is part of a unique index of the collection, because two documents cannot share the value
- is virtual or a `point`, or has an `afterRead` hook on it or on a group around it, because its stored value cannot be copied

It also refuses `inheritedFields` together with the experimental `localizeStatus` of drafts.

Six cases depend on your project:

- **A variant refuses a value**, for example because a required field of the variant is empty.
  Publishing the original then fails with an error that names the variant; fix that variant and publish again.
  Someone who may not read the variant gets an error without its id and fields, and the server log has the details.
  With database transactions on, nothing is saved, also when the original was one of many in a bulk update.
  Without them, the other pages of a bulk update are saved and synced, and the answer lists this one under `errors`.
- **A variant has unpublished edits.** Its published version is updated without running the collection's hooks, because running them would publish the edits.
  A hook that revalidates a cache does not run for it, and a computed field that is not listed keeps its old value there until the variant is published.
  That is why a field computed from a listed field belongs in the list.
- **A field hook writes to its neighbours.** The plugin sets a listed field in that field's own `beforeChange` hook.
  A `beforeChange` hook of another field that awaits something and then writes `siblingData.price` runs after it, so change a listed field in its own hook or in a collection hook.
  The slug of a variant is set in the same way, so a hook of another field that awaits something and then writes the slug, such as an async `slugify` of Payload's `slugField()`, must skip documents with `_abVariantOf`.
  The hooks of the fields inside a listed group or array also run after it: list the fields of a group one by one when they have hooks, and let a hook inside a row compute only from that row.
- **The collection has an `afterRead` hook.** The plugin copies what a read returns, so this hook must not change a listed field.
- **Publishing needs an approval in `payload-plugin-workflows`.** What the plugin itself writes to a variant, that is the listed fields, its slug and its share, was approved on the original, so the plugin saves the variant with that plugin's bypass flag and does not ask again.
  The flag names only that variant, so it needs the version of `payload-plugin-workflows` released together with this one; an older one asks for the approval.
- **Two saves meet.** Code of your project that saves an original and its variant with the same `req` must await one save before it starts the other; do not put them in one `Promise.all`.
  When a hook of your project saves the original while the plugin is writing its variants, they take that change at the next save of the original.
  On Postgres, saving an original and its variant in two requests at the same moment can end in a deadlock: the database rolls one of them back with an error, and saving again works.

- **A hook fails after the original is stored.** The plugin writes the variants once the whole save has succeeded.
  With database transactions on, the failed save is undone.
  Without them the original keeps the new value, and the variants take it the next time the original is saved.

### The tenant of a page with variants

With `tenantField` set, a variant is always in the tenant of its original.
A page that has variants cannot move to another tenant: delete the variants first, also from the trash.
When code with access off moves it anyway, the variants left behind no longer receive its values, so nothing from the new tenant shows up in the old one.

### The slug of a variant

In a project with a localized slug, a variant gets such an address in every locale in which it is translated and the original has a slug.
The slug of a variant is always locked in the same way, so a hook that builds the slug from the title does not change it.
Only a page that stops being a variant can take another slug.
Restoring an old version of a variant brings back the slugs it had then in the other locales.
A variant is a separate document, so it needs an address of its own for the middleware, `<original slug>--<6 random characters>`; visitors only see the original's URL.

## SEO

A variant is a separate published document that visitors reach through a rewrite of the original path.
Left alone, search engines see it as a duplicate page, so keep variants out of everything a crawler or a visitor can browse.

- Exclude variants from sitemaps and site search.
  Variants are the documents whose `_abVariantOf` field is set:

  ```ts
  const pages = await payload.find({
    collection: "pages",
    overrideAccess: false,
    where: {
      _status: { equals: "published" },
      _abVariantOf: { exists: false },
    },
  });
  ```

- Point a variant's canonical URL (and its hreflang alternates) at the original page, in the same locale.
  A visitor bucketed into the variant still sees the original as canonical, because the rewrite keeps the original URL.
- Give a variant the original's robots directive, never a `noindex` of its own.
  The variant is served at the original URL, so a crawler bucketed into it would read that `noindex` as a directive for the original page.
- Use the original's breadcrumbs and URL in JSON-LD.
- Do not index variants for semantic search, and skip them when you render search results.

## Traffic percentages

Each variant has its own `_abPassPercentage`, versioned together with the variant document.
The draft version holds the value you are editing; the published version holds the value the manifest serves.
The original page has no stored copy of it.

Editing percentages in the Variants panel stages them in `_abPendingPercentages`, a virtual field with no database column, sent with the original's own save:

- **Save draft** on the original writes the new percentages to each variant's draft.
  Live traffic keeps using the previously published split.
- **Publish** on the original applies them to the published variants.
  Only the percentage is published: a variant's unpublished content stays unpublished, and goes live when you publish that variant itself.
- A variant that has never been published takes no traffic, whatever its percentage says.

Each share is a whole number from 1 to 99, and the variants of one page take 99% or less, leaving the original at least 1%.
Two saves that change shares of the same page at the same moment can each pass this check and together exceed 99%.
The manifest is rebuilt from what is stored after every save.
When the published shares exceed 99%, the plugin leaves that page out of the manifest and logs an error, so every visitor sees the original until the split is fixed.

## When the original page changes

- **Publish or save:** the page's manifest entries are rebuilt from its published variants, in every locale.
- **Path change:** the entry under the old path is removed.
- **Unpublish:** the page's manifest entries are removed and its published variants are unpublished, so no variant stays live without its original.
- **Delete:** its variants are deleted, also those in the trash, and its manifest entries and experiment records are removed.
- **A variant moves to another original page:** the entries of both pages are rebuilt.

## Configuration reference

### Plugin options

```ts
// abTestingPlugin<TVariantData>(options) ties the storage adapter and generateVariantData to one variant type.
interface AbTestingPluginConfig<TVariantData extends object = object> {
  storage: StorageAdapter<TVariantData>;
  collections: { [TSlug in CollectionSlug]?: CollectionABConfig<TVariantData, TSlug> };
  access: { createVariant: Gate; splitTraffic: Gate; mcp?: { createVariant?: Gate } }; // required: accessPolicy.plugins.ab
  enabled?: boolean; // default: true; when false, only the plugin's own collection and global are registered
  debug?: boolean; // show the experiments collection in the admin. default: false
  experimentsCollectionSlug?: string; // default: 'ab-experiments'
}
```

### CollectionABConfig

```ts
interface CollectionABConfig<TVariantData = DefaultVariantData, TSlug = CollectionSlug> {
  /**
   * Name of the top-level field that holds the slug. Variant slugs are `{original}--{random}`.
   * It may sit inside a row, a collapsible, an unnamed group or an unnamed tab.
   * Default: 'slug'
   */
  slugField?: string;

  /**
   * Dot-notation path to the tenant field.
   * A variant always has its original's tenant; a write that would change that is refused.
   */
  tenantField?: string;

  /**
   * Fields a variant always takes from its original, by field path.
   * "readOnly" shows the field disabled on a variant, "hidden" does not show it.
   */
  inheritedFields?: { [path: string]: "readOnly" | "hidden" };

  /**
   * Returns the URL path used as the manifest key; it must start with '/'.
   * Return null to skip this document.
   * Receives documents at depth 0, once per locale when localization is enabled.
   *
   * Must also return a valid path for variant slugs (e.g. 'about--4ji9a2')
   * since it is used to compute rewritePath when generateVariantData is omitted.
   */
  generatePath: (args: { doc: Record<string, unknown>; locale: string | undefined }) => string | null;

  /**
   * Builds the data stored per variant in the manifest, which anyone can read.
   * When omitted, auto-generates: { bucket: variantSlug, rewritePath, passPercentage }
   */
  generateVariantData?: (args: {
    doc: Record<string, unknown>; // original document, depth 0
    variantDoc: Record<string, unknown>; // variant document, depth 0
    locale: string | undefined;
  }) => TVariantData;
}

// Default shape when generateVariantData is omitted:
type DefaultVariantData = {
  bucket: string; // variant's slug, e.g. 'about--4ji9a2'
  rewritePath: string; // result of generatePath(variantDoc, locale)
  passPercentage: number; // _abPassPercentage field value
};
```

### StorageAdapter

```ts
type StorageAdapter<TVariantData extends object> =
  // The manifest lives in a Payload global that the plugin creates, owns and writes.
  | { globalSlug: string; read(path: string): Promise<TVariantData[] | null> }
  // The manifest lives outside Payload; the plugin calls write and clear on the server.
  | {
      read(path: string): Promise<TVariantData[] | null>; // must be edge-compatible
      write(path: string, variants: TVariantData[]): Promise<void>;
      clear(path: string): Promise<void>;
    };
```

Implement the second shape to use any backend, such as Redis, Upstash or Vercel KV.
The plugin rebuilds one test at a time: with transactions on Postgres in all server processes, and without transactions in one process.
In the other cases two processes can write at the same moment, so `write` and `clear` must not drop each other's keys; if that happens, the next save of an affected page writes its entry again.

## Storage adapters

### payloadGlobalAdapter

Stores the manifest in a Payload global as a JSON field.
Middleware fetches it through the Payload REST API.

```ts
import { payloadGlobalAdapter } from "@focus-reactive/payload-plugin-ab/adapters/payload-global";

const storage = payloadGlobalAdapter({
  serverURL: "https://cms.example.com", // required for middleware reads
  globalSlug: "_abManifest", // default
  apiRoute: "/api", // default
});
```

The plugin creates and owns the global, and your policy needs an entry for it.
See [Access and capabilities](#access-and-capabilities).
The global is never shown in the admin.
It is a copy of the running experiments that only the plugin writes and the middleware reads.
To inspect it, read `GET /api/globals/_abManifest`, or set `debug: true` to see the experiments collection it is built from.

### vercelGlobalAdapter

Stores the manifest in Vercel Global Config, which the middleware reads at the edge.

```ts
import { vercelGlobalAdapter } from "@focus-reactive/payload-plugin-ab/adapters/vercel-global";

const storage = vercelGlobalAdapter({
  configID: process.env.GLOBAL_CONFIG_ID!,
  configURL: process.env.GLOBAL_CONFIG!,
  vercelRestAPIAccessToken: process.env.VERCEL_REST_API_ACCESS_TOKEN!,
  teamID: process.env.VERCEL_TEAM_ID, // optional
  manifestKey: "ab-testing", // default
});
```

**Required environment variables:** `GLOBAL_CONFIG`, `GLOBAL_CONFIG_ID`, `VERCEL_REST_API_ACCESS_TOKEN`.
Create a Global Config store in the Vercel dashboard (Storage tab) and install `@vercel/global-config`.
Connecting the store to a project sets only `GLOBAL_CONFIG`; set `GLOBAL_CONFIG_ID` yourself to the store ID shown in the dashboard.
The adapter reads the store at `configURL`.
A save fails when the stored manifest cannot be read or the Global Config update fails, so a failure never overwrites other experiments.

Coming from `vercelEdgeAdapter`? See [Migrating from 4.x](#migrating-from-4x).

## Middleware

### createResolveAbRewrite

```ts
import { createResolveAbRewrite } from "@focus-reactive/payload-plugin-ab/middleware";

const resolveAbRewrite = createResolveAbRewrite({
  storage, // same adapter as the plugin
  getBucket: (v) => v.bucket, // extract bucket key
  getRewritePath: (v) => v.rewritePath, // extract internal rewrite URL
  getPassPercentage: (v) => v.passPercentage, // enables weighted routing
  reservedPathPrefixes: ["/api", "/admin", "/_next"], // default
});

// In middleware:
const result = await resolveAbRewrite(
  request,
  pathname, // visiblePathname: used as the per-path cookie key
  pathname, // manifestKey: key to look up in the manifest
  pathname // originalRewritePath: where to send 'original' bucket users
);
```

The three path arguments separate what the user sees, the manifest key and the internal rewrite target.
This helps with locale prefixes:

```ts
const internalPath = `/${locale}${pathname}`;

await resolveAbRewrite(request, pathname, internalPath, internalPath);
```

**Routing:** when `getPassPercentage` is provided, each variant receives its percentage of traffic and the remainder goes to the original.
When it is omitted, all variants and the original get equal shares.

**What the middleware accepts from the manifest.** The middleware validates the manifest it reads from storage and keeps only valid variants:

- A rewrite path must be a same-origin path: one leading `/`, no scheme or host, no `//`, no backslash, no `.` or `..` segment, no encoded `/`, `\` or `.`, no query or fragment.
- A rewrite path under a reserved prefix is ignored.
  The defaults are `/api`, `/admin` and `/_next`.
  Pass `reservedPathPrefixes` to add routes of your own that must never be a variant, such as a preview route, and keep the defaults in the list.
- A share must be a whole number from 1 to 99, and a variant with any other value is ignored.
  When the shares add up to more than 99, the page is served without the experiment.
- Buckets must be non-empty strings, unique, and not `original`.
  Unknown fields are ignored, and the manifest is looked up by its own keys only.

**Sticky assignment.** The middleware stores the bucket in a per-path cookie that outlives the browser session, so a returning visitor sees the same variant.
If the bucket cookie is gone, the middleware restores the assignment from the experiment cookie; a bucket whose variant no longer exists is drawn again.

### Cookie system

| Cookie | Default name | Lifetime | Purpose |
| --- | --- | --- | --- |
| Bucket | `payload_ab_bucket_{path}` | 90 days | Which bucket this user is in |
| Visitor ID | `ab_visitor_id` | 365 days | Persistent visitor identifier for analytics |
| Experiment | `exp_{path}` | 90 days | Bucket name readable client-side by analytics hooks |

The cookies are set with `Secure` when the request is over https.
The bucket cookie name encodes each segment of the manifest key, so a key with spaces or reserved characters still gives a valid name.

Override names and lifetimes (`visitorIdMaxAge`, `expCookieMaxAge`, `bucketCookieMaxAge`, in seconds) by passing a `cookies` config to `createResolveAbRewrite`:

```ts
import type { AbCookieConfig } from "@focus-reactive/payload-plugin-ab/middleware";

// Define once, share between middleware and analytics
export const abCookies: AbCookieConfig = {
  visitorIdCookieName: "my_visitor_id",
  getExpCookieName: (key) => `ab_exp_${key}`,
};
```

Use `resolveAbCookieNames(config, experimentId)` in Server Components to derive cookie names as plain strings for passing to Client Components:

```ts
import { resolveAbCookieNames } from "@focus-reactive/payload-plugin-ab/middleware";

const { variantCookieName, visitorCookieName } = resolveAbCookieNames(abCookies, "/en/about");
```

## Analytics integration

Mount `<ExperimentTracker experimentId={manifestKey} />` on each variant-served page.
It sets three GA4 event-scoped custom dimensions on every later event:

- `fr_ab_experiment`: the experiment id, which is the manifest key, for example `/en/about`
- `fr_ab_variant`: the assigned bucket, `original` or a variant slug
- `fr_ab_visitor_id`: the `ab_visitor_id` cookie value

Register these three dimensions in your GA4 property.
The `@focus-reactive/payload-plugin-analytics` A/B tab reads them to compute exposure, conversion rate, lift, significance and SRM.
Conversions are the analytics plugin's existing `lead_action` events on the experiment page; there is no separate A/B conversion event.

The plugin creates and owns an `ab-experiments` collection, hidden unless `debug: true`.
It records each experiment's `startedAt` when the first variant is published.
Only the plugin writes it; your policy decides who reads it.

### Using ExperimentTracker

```tsx
// app/[locale]/[slug]/page.tsx  (Server Component)
import { ExperimentTracker } from "@focus-reactive/payload-plugin-ab/analytics/client";
import { resolveAbCookieNames } from "@focus-reactive/payload-plugin-ab/middleware";

export default async function Page({ params }) {
  const { locale, slug } = await params;
  const page = await findPage({ locale, slug, depth: 1 }); // your own query
  // A variant is served on the path of its original, and the cookies are named after that path.
  const original = typeof page._abVariantOf === "object" && page._abVariantOf ? page._abVariantOf : page;
  const experimentId = `/${locale}/${original.slug}`;
  const { variantCookieName, visitorCookieName } = resolveAbCookieNames(undefined, experimentId);

  return (
    <>
      {/* page content */}
      <ExperimentTracker
        experimentId={experimentId}
        variantCookieName={variantCookieName}
        visitorCookieName={visitorCookieName}
      />
    </>
  );
}
```

`ExperimentTracker` is a Client Component.
Props:

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `experimentId` | `string` | Yes | Manifest key: the path of the original page (e.g. `/en/about`), also on a variant |
| `variantCookieName` | `string` | No | Override the cookie name for variant bucket (use `resolveAbCookieNames`) |
| `visitorCookieName` | `string` | No | Override the cookie name for visitor ID (use `resolveAbCookieNames`) |

## Multi-tenant support

With `@payloadcms/plugin-multi-tenant`, remove the `/populate-tenant-options` endpoint it adds to the tenants collection, or the access policy refuses to start; `apps/multi-tenancy-demo` in this repository shows how.

```ts
abTestingPlugin({
  storage,
  access: accessPolicy.plugins.ab,
  collections: {
    pages: {
      tenantField: "tenant", // dot-notation path to a field that holds one tenant, not localized
      generatePath: ...,
    },
  },
});
```

When set, the server keeps every variant in its original's tenant:

- A variant created with the endpoint is a copy and keeps the original's tenant.
- A write that links a document to an original page of another tenant, or changes a variant's tenant, is refused with a validation error.
- The tenant field is hidden on variant pages in the admin.

Your policy entries for the collection, which every variant write goes through, decide who may read and write each tenant's pages.
Percentage validation is per original page, so it never mixes tenants.

A manifest key belongs to one original page.
When two original pages produce the same `generatePath` result, such as the same slug in two tenants, the first page to publish variants keeps the key, the other page's variants are not served, and the server logs an error.
Include the tenant or host in the path your middleware looks up so that every tenant's page has its own key.

## Localization support

Localization needs no extra config.
When `payload.config.localization` is set, the plugin goes through every locale on each save and writes a separate manifest entry per locale.
`locale` is `undefined` when localization is not configured.

```ts
generatePath: ({ doc, locale }) => {
  const slug = doc.slug as string | undefined;
  if (!slug) return null;
  return locale ? `/${locale}/${slug}` : `/${slug}`; // '/en/about', '/fr/about'
};
```

## Migrating from 4.x

Vercel renamed Edge Config to Global Config, and 5.0 replaces `vercelEdgeAdapter` with `vercelGlobalAdapter`.
Projects on `payloadGlobalAdapter` or a custom adapter need no changes.

### What changes

- The `@focus-reactive/payload-plugin-ab/adapters/vercel-edge` export is gone; `vercelGlobalAdapter` lives at `@focus-reactive/payload-plugin-ab/adapters/vercel-global` and takes the same options.
- The adapter needs `@vercel/global-config` instead of `@vercel/edge-config`.
- The adapter reads the store at `configURL`; `vercelEdgeAdapter` read the store named by the `EDGE_CONFIG` environment variable.
- A save fails when the stored manifest cannot be read, instead of writing a manifest that holds only the saved page.

### Steps

1. Install the new SDK and remove the old one:
   `pnpm add @vercel/global-config && pnpm remove @vercel/edge-config`.
2. Swap the import and the function name:

   ```ts
   import { vercelGlobalAdapter } from "@focus-reactive/payload-plugin-ab/adapters/vercel-global";

   const storage = vercelGlobalAdapter({
     configID: process.env.EDGE_CONFIG_ID!,
     configURL: process.env.EDGE_CONFIG!,
     vercelRestAPIAccessToken: process.env.VERCEL_REST_API_ACCESS_TOKEN!,
   });
   ```

Existing stores and `EDGE_CONFIG` connection strings keep working, so you can keep the `EDGE_CONFIG*` environment variables if your project already has them.

## Migrating from 2.x

3.0 moves the plugin onto [`@focus-reactive/payload-plugin-guard`](../payload-plugin-guard/README.md).
[Upgrading to the guard](../../docs/upgrading-to-guard.md) explains the model all the plugins share, with a complete example.
Every access rule is now written by hand in your project's `src/access.policy.ts`, and nothing is open by default.
An entry you leave out stops the boot, and a capability you do not grant is refused for everyone.

### What changes

- Payload and every `@payloadcms/*` package 3.90 or later, with the React and Next versions Payload 3.90 requires, Node 22.22 or later, and `@focus-reactive/payload-plugin-guard` installed next to the plugin.
- `access` is a required option with no default; the plugin's two capabilities replace the old open endpoint.
- The variant endpoint moved from `POST /api/_ab/duplicate` with `{ collectionSlug, docId, slugField }` to `POST /api/ab/variants` with `{ collection, id }`.
  The slug field comes from `slugField` in the plugin config, and the Variants panel already uses the new endpoint.
- Setting or changing `_abVariantOf`, or changing a variant's `_abPassPercentage`, is checked on the server for every caller, over REST, GraphQL and the Local API with `overrideAccess: false`.
  It needs the capability and update rights on the original page.
- REST and GraphQL writes to `ab-experiments` and `_abManifest` are refused for everyone, and your policy decides who reads `ab-experiments`; it is no longer readable by anyone by default.
- Custom storage adapters: `write(path, variants)` and `clear(path)` no longer receive `payload`, and `createGlobal` is gone.
  An adapter that keeps the manifest in a Payload global returns `{ globalSlug, read }`, and the plugin creates and writes that global; code that read `abAdapter.createGlobal(false).slug` reads `abAdapter.globalSlug`.
- `generatePath` and `generateVariantData` receive documents at depth 0, not 1.
- The middleware ignores rewrite paths under `/api`, `/admin` and `/_next`, and shares that are not whole numbers from 1 to 99; a variant at 100% is no longer served.
- Unpublishing an original page unpublishes its variants, and deleting it deletes them, instead of leaving them as standalone published pages.
- Upload and auth collections can no longer be configured, and `slugField` must be a top-level field of the collection.
- The type argument stays: `abTestingPlugin<MyVariantData>({ ... })` types `storage` and `generateVariantData` together, as before.

### Steps

1. Upgrade `payload` and every `@payloadcms/*` package to 3.90 or later, run the server on Node 22.22 or later, and install the guard:
   `pnpm add @focus-reactive/payload-plugin-guard @focus-reactive/payload-plugin-ab`.
2. Add the plugin's entries to `src/access.policy.ts`, with gates for your own roles; if the project has no policy file yet, write it first as the [guide](../../docs/upgrading-to-guard.md#steps) describes.

   ```ts
   // src/access.policy.ts, inside defineAccessPolicy({ ... })
   collections: {
     "ab-experiments": { create: nobody, read: panelUser, update: nobody, delete: nobody },
   },
   globals: {
     _abManifest: { read: anyone, update: nobody },
   },
   plugins: {
     ab: { createVariant: isMarketer, splitTraffic: isAdmin },
   },
   ```

   - `createVariant`: copy a page as a variant, or link a document to an original page; the user also needs read and create rights in the collection and update rights on the original.
   - `splitTraffic`: change a variant's share of traffic; the user also needs update rights on the original.
   - `ab-experiments`: the experiment records, written only by the plugin; `read` decides who sees them, also in the analytics A/B tab.
   - `_abManifest` (with the payload-global adapter): the routing manifest, written only by the plugin; `read` must be `anyone`, because the site middleware reads it without a session.
3. Pass `access: accessPolicy.plugins.ab` to `abTestingPlugin`, and export the config wrapped: `export default withAccessPolicy(accessPolicy, buildConfig({ ... }))`.
4. No database migration is needed, because the plugin's collection, global and fields keep their columns.
5. Re-test: an anonymous `POST /api/ab/variants` answers 401 and one from a user without `createVariant` 403; a REST write to `/api/globals/_abManifest` as an admin answers 403.
   Then a user with `createVariant` creates a variant from the Variants panel, a user with `splitTraffic` publishes a new split, and the middleware serves the variant at its share.

## AI agents over MCP

MCP access is off until you grant it in the policy, next to the panel grants:

```ts
plugins: {
  ab: {
    createVariant: isMarketer,
    splitTraffic: isAdmin,
    mcp: { createVariant: isMarketer, splitTraffic: isAdmin },
  },
},
```

Over MCP a user never gets more than their panel grant: the `mcp` gate only narrows it, and `mcp: "all"` allows every capability with the panel gates alone.

With `@payloadcms/plugin-mcp` in the project and that grant, the plugin adds tools and a skill to its MCP server.
Every tool acts as the user the MCP API key belongs to, whom the `mcp` gate of its capability must admit, and who needs the same document rights as in the admin panel.

| Tool | Capability | What it does |
| --- | --- | --- |
| `ab_createVariant` | `createVariant` | Takes `{ "collection", "id" }` and creates a variant, as `POST /api/ab/variants` does. |
| `ab_getTest` | `createVariant` | Takes `{ "collection", "id" }` of an original page and answers its variants (`id`, `slug`, `status`, `passPercentage`) and the share the original keeps. Shares are the draft values the panel shows. |
| `ab_splitTraffic` | `splitTraffic` | Takes `{ "collection", "id", "split" }`, where `split` maps variant ids to whole percentages from 1 to 99, and stages it on the original page as the panel does: it saves a draft of the original, and the split goes live when the original is published. The total of all variants must stay at 99 or less. Variants left out keep their share. |

There is no tool to stop a test: the skill tells agents to delete the variants with Payload's own collection delete tool, which needs delete rights in the collection.

The `ab` skill is short instructions for agents: how to create a variant, edit it, read and split traffic, and stop a test.
The MCP server instructions tell agents to read it with `getSkill` before they use the tools.

A tool exists only for a capability with an `mcp` grant, and the skill whenever the entry has `mcp`.
Each MCP API key has a switch for every tool (`abCreateVariant`, `abGetTest`, `abSplitTraffic`) and for `getSkill` in **MCP > API Keys**.
Payload turns a new switch on for existing keys, so review the keys after you upgrade.
With database migrations, create a migration after you upgrade: each tool adds a column to `payload-mcp-api-keys`.

## Exports reference

| Import path | Exports |
| --- | --- |
| `@focus-reactive/payload-plugin-ab` | `abTestingPlugin`, `AbTestingPluginConfig`, `CollectionABConfig`, `StorageAdapter`, `AbCookieConfig`, `resolveAbCookieNames`, `ResolvedAbCookieNames`, `AB_EXPERIMENTS_SLUG`, `AB_DIMENSION_PARAMS` |
| `@focus-reactive/payload-plugin-ab/adapters/payload-global` | `payloadGlobalAdapter` |
| `@focus-reactive/payload-plugin-ab/adapters/vercel-global` | `vercelGlobalAdapter`, `VercelGlobalAdapterConfig` |
| `@focus-reactive/payload-plugin-ab/middleware` | `createResolveAbRewrite`, `resolveAbCookieNames`, `AbCookieConfig`, `ResolveAbRewriteConfig` |
| `@focus-reactive/payload-plugin-ab/analytics` | `ExperimentTracker`, `ExperimentTrackerProps`, `AbCookieConfig`, `resolveAbCookieNames`, `ResolvedAbCookieNames` |
| `@focus-reactive/payload-plugin-ab/analytics/client` | `ExperimentTracker`, `ExperimentTrackerProps`, `AbCookieConfig`, `resolveAbCookieNames`, `ResolvedAbCookieNames` |

## FAQ

### How do I A/B test a page in Payload CMS?

Register `abTestingPlugin` for the page collection and wire `createResolveAbRewrite` into your Next.js middleware, as in [Quick start](#quick-start).
An editor with `createVariant` then presses **Create variant** in the sidebar of a page, edits the copy, sets its share of traffic and publishes the original.

### Does a returning visitor see the same variant?

Yes.
The middleware keeps the bucket in a per-path cookie for 90 days.
See [Cookie system](#cookie-system).

### Do variants clutter the collection list view?

No.
The plugin hides variant documents from the list view, and editors reach them from the Variants panel of the original page.
See [Features](#features).

### How do I measure which variant wins?

Mount `<ExperimentTracker>` on variant-served pages and register its three dimensions in GA4.
The A/B tab of `@focus-reactive/payload-plugin-analytics` then reads them.
See [Analytics integration](#analytics-integration).

### Do I need Vercel to run it?

No.
`payloadGlobalAdapter` keeps the manifest in a Payload global that the middleware reads over the REST API, and the `StorageAdapter` interface lets you use any backend.
`vercelGlobalAdapter` is the option for Vercel Global Config.

### Does it work with localized and multi-tenant sites?

Yes.
The plugin writes one manifest entry per locale, and with `tenantField` every variant stays in its original's tenant.
See [Localization support](#localization-support) and [Multi-tenant support](#multi-tenant-support).

## Ideal CMS and more plugins

This plugin is maintained by [FocusReactive](https://focusreactive.com/) in the [payload-plugins repository](https://github.com/focusreactive/payload-plugins), together with other plugins for Payload CMS.
[Ideal CMS](https://focusreactive.com/ideal-cms/) is a Payload CMS starter that comes with most of these plugins set up.
Create a project with `npx create-ideal-cms my-app`.
