---
name: payload-plugin-ab
description: >
  Use this skill for anything involving the payload-plugin-ab Payload CMS plugin.
  Triggers include: installing payload-plugin-ab, configuring its options, asking
  what it does, troubleshooting errors, upgrading versions, setting up A/B testing,
  configuring storage adapters, writing Next.js middleware for variant routing,
  setting up analytics tracking, and answering questions about its API. If the user
  mentions "payload-plugin-ab", "A/B testing plugin", "variant routing", "ab testing",
  "abTestingPlugin", or "variant manifest" in any Payload CMS context, always use this skill.
---

# payload-plugin-ab

> Adds A/B testing to Payload CMS + Next.js: create page variants in the admin UI, route traffic at the edge via Next.js middleware, and stamp GA4 custom dimensions for analytics attribution via `ExperimentTracker`.

**Source**: [github.com/focusreactive/payload-plugins](https://github.com/focusreactive/payload-plugins)
**npm**: `@focus-reactive/payload-plugin-ab`
**Payload versions**: 3.90 or later

Since 3.0 the plugin is built on `@focus-reactive/payload-plugin-guard`.
It needs a required `access` option with the gates `createVariant` and `splitTraffic` from the project's `src/access.policy.ts`, policy entries for `ab-experiments` and `_abManifest`, and a config wrapped in `withAccessPolicy`.
The package README ("Access and capabilities", "Migrating from 2.x") and the AI Integration Prompt in `AI_SETUP.md` are the source of truth; never write an access rule that admits every logged-in user, and ask which roles get each capability.

---

## Quick Start

### 1. Installation

```bash
pnpm add @focus-reactive/payload-plugin-ab @focus-reactive/payload-plugin-guard
```

**Peer dependencies:** `payload ^3.90.0`, `@payloadcms/ui ^3.90.0`, `next ^14 || ^15 || ^16`, `react ^18 || ^19`.

For Vercel Global Config storage: `pnpm add @vercel/global-config`

---

### 2. Register the plugin

```ts
// payload.config.ts
import { buildConfig } from "payload";
import { withAccessPolicy } from "@focus-reactive/payload-plugin-guard";
import { abTestingPlugin } from "@focus-reactive/payload-plugin-ab";
import { payloadGlobalAdapter } from "@focus-reactive/payload-plugin-ab/adapters/payload-global";
import { accessPolicy } from "./access.policy"; // with plugins.ab, "ab-experiments" and _abManifest entries

const abAdapter = payloadGlobalAdapter({
  serverURL: process.env.NEXT_PUBLIC_SERVER_URL ?? "",
});

export default withAccessPolicy(accessPolicy, buildConfig({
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
  // ... rest of your config
}));
```

### 3. Add Next.js middleware

```ts
// middleware.ts
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { createResolveAbRewrite } from "@focus-reactive/payload-plugin-ab/middleware";
import { payloadGlobalAdapter } from "@focus-reactive/payload-plugin-ab/adapters/payload-global";

const storage = payloadGlobalAdapter<{ bucket: string; rewritePath: string; passPercentage: number }>({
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

### 4. Regenerate the import map

```bash
npx payload generate:importmap
# or: bunx payload generate:importmap
```

Without this, the Variants sidebar panel will not appear in the admin UI.

---

## Configuration Reference

| Option        | Type                                 | Default | Description                                        |
| ------------- | ------------------------------------ | ------- | -------------------------------------------------- |
| `enabled`     | `boolean`                            | `true`  | Enable/disable the plugin entirely                 |
| `debug`       | `boolean`                            | `false` | Show the `ab-experiments` collection in the admin sidebar |
| `collections` | `Record<string, CollectionABConfig>` | —       | **Required.** Key = collection slug                |
| `storage`     | `StorageAdapter`                     | —       | **Required.** Where to store the variant manifest  |

### CollectionABConfig

```ts
interface CollectionABConfig<TVariantData = DefaultVariantData> {
  slugField?: string; // field used to generate variant slugs (default: "slug")
  tenantField?: string; // dot-notation path; the server keeps a variant in its original's tenant
  inheritedFields?: { [path: string]: "readOnly" | "hidden" }; // fields a variant always takes from its original
  generatePath(args: {
    // REQUIRED: maps doc to manifest key (URL path)
    doc: Record<string, unknown>;
    locale: string | undefined;
  }): string | null;
  generateVariantData?(args: {
    // optional: custom manifest data shape
    doc: Record<string, unknown>;
    variantDoc: Record<string, unknown>;
    locale: string | undefined;
  }): TVariantData;
}
```

`generatePath` is the only required function. Return `null` to skip a document (e.g., drafts or documents without a slug).

`generateVariantData` is optional. When omitted, the default shape is used:

```ts
type DefaultVariantData = {
  bucket: string; // variant's slug, e.g. "about--4ji9"
  rewritePath: string; // generatePath(variantDoc)
  passPercentage: number; // traffic % (1–99)
};
```

---

### Storage Adapters

#### payloadGlobalAdapter (recommended for most setups)

Stores the manifest in a Payload Global. Middleware reads it via the Payload REST API.

```ts
import { payloadGlobalAdapter } from "@focus-reactive/payload-plugin-ab/adapters/payload-global";

const storage = payloadGlobalAdapter({
  serverURL: process.env.NEXT_PUBLIC_SERVER_URL ?? "", // required
  globalSlug: "_abManifest", // optional, default: "_abManifest"
  apiRoute: "/api", // optional, default: "/api"
});
```

#### vercelGlobalAdapter (for sub-millisecond edge reads)

Stores the manifest in Vercel Global Config. Requires additional env vars.

```ts
import { vercelGlobalAdapter } from "@focus-reactive/payload-plugin-ab/adapters/vercel-global";

const storage = vercelGlobalAdapter({
  configID: process.env.GLOBAL_CONFIG_ID!,
  configURL: process.env.GLOBAL_CONFIG!,
  vercelRestAPIAccessToken: process.env.VERCEL_REST_API_ACCESS_TOKEN!,
  teamID: process.env.VERCEL_TEAM_ID, // optional
  manifestKey: "ab-testing", // optional, default: "ab-testing"
});
```

Required env vars for Vercel Global Config: `GLOBAL_CONFIG`, `GLOBAL_CONFIG_ID`, `VERCEL_REST_API_ACCESS_TOKEN`.
Vercel sets only `GLOBAL_CONFIG` when the store is connected to a project; set `GLOBAL_CONFIG_ID` yourself to the store ID from the Vercel dashboard.

---

## What the Plugin Adds

1. **`_abVariants` sidebar field** — Rendered on original documents only. Shows variant list with per-variant traffic %, an "Add Variant" button, and delete controls.
2. **`_abVariantOf` relationship field** — Read-only, sidebar. Visible on variant documents only; links back to the parent original.
3. **`_abPassPercentage` hidden number field** — Stores traffic % (1–99) for a variant. Managed via the Variants panel; not exposed as a direct form field.
4. **`_abVariantPercentages` hidden JSON field** — Buffers pending % changes on the original; synced to variant docs on save.
5. **Modified slug field** — Hidden and locked on variants (auto-generated as `{originalSlug}--{6 random characters}`); no user, code or hook can change it while the page is a variant.
6. **`POST /api/ab/variants` endpoint**: creates a variant by copying the parent with the caller's own rights (needs the `createVariant` capability and update rights on the parent), setting a new slug and `_abPassPercentage: 1`.
7. **Hooks** — `beforeChange` validates % sums; `afterOperation` updates the inherited fields, syncs percentages and recomputes the manifest once the save is complete; deleting a page removes its variants and manifest entries.
8. **`_abManifest` global** — Never shown in the admin; read it at `GET /api/globals/_abManifest`. Stores the variant routing table read by middleware.

---

## Usage Patterns

### Localization (automatic)

When `payload.config.localization` is configured, the plugin writes a separate manifest entry per locale automatically. No extra configuration needed — `locale` is passed to `generatePath`.

```ts
generatePath: ({ doc, locale }) => {
  const slug = doc.slug as string;
  return locale ? `/${locale}/${slug}` : `/${slug}`;
},
```

### Multi-tenancy

```ts
abTestingPlugin({
  storage,
  access: accessPolicy.plugins.ab,
  collections: {
    pages: {
      tenantField: "tenant", // a variant always has its original's tenant
      generatePath: ({ doc, locale }) => {
        const tenantId = String(doc.tenant); // documents arrive at depth 0, so this is the id
        const slug = doc.slug as string;
        return locale ? `/${tenantId}/${locale}/${slug}` : `/${tenantId}/${slug}`;
      },
    },
  },
});
```

### Fields that stay the same in every variant

```ts
abTestingPlugin({
  storage,
  access: accessPolicy.plugins.ab,
  collections: {
    products: {
      generatePath: ({ doc }) => `/${doc.slug}`,
      inheritedFields: {
        price: "readOnly", // shown on a variant, disabled
        priceWithTax: "hidden", // not shown; computed from price by a hook, so it is listed too
        "meta.canonical": "readOnly", // a field of a named group or tab
      },
    },
  },
});
```

On a variant these fields always keep the original's value, whatever a user, code with access off or a project hook writes; the write itself succeeds.
To change one, change the original and publish it: its hooks run there, and all variants take the result.
List a field computed from a listed field; do not list a field computed from the variant's own content, or the slug and the tenant.

### Custom variant data shape

```ts
abTestingPlugin({
  storage,
  access: accessPolicy.plugins.ab,
  collections: {
    pages: {
      generatePath: ({ doc }) => `/${doc.slug}`,
      generateVariantData: ({ variantDoc, locale }) => ({
        bucket: variantDoc.slug as string,
        rewritePath: `/${locale ?? "en"}/${variantDoc.slug}`,
        passPercentage: variantDoc._abPassPercentage as number,
        title: variantDoc.title as string, // add extra data for analytics
      }),
    },
  },
});
```

### Analytics integration

Mount `<ExperimentTracker experimentId={manifestKey} />` on each variant-served
page. It stamps three GA4 event-scoped custom dimensions on every subsequent event:

- `fr_ab_experiment` — the experiment id (manifest key, e.g. `/en/about`)
- `fr_ab_variant` — the assigned bucket (`original` or a variant slug)
- `fr_ab_visitor_id` — the `ab_visitor_id` cookie value

Register these three dimensions in your GA4 property. The
`@focus-reactive/payload-plugin-analytics` A/B tab reads them to compute
exposure, conversion-rate, lift, significance, and SRM. Conversions are the
analytics plugin's existing `lead_action` events on the experiment page — there
is no separate AB conversion event.

The plugin auto-creates an `ab-experiments` collection (hidden unless `debug: true`)
that records each experiment's `startedAt` on first variant publish.

```tsx
// Server component
import { ExperimentTracker } from "@focus-reactive/payload-plugin-ab/analytics/client";
import { resolveAbCookieNames } from "@focus-reactive/payload-plugin-ab/middleware";

export default async function Page({ params }) {
  const page = await findPage((await params).slug, { depth: 1 }); // your own query
  // On a variant, the path of its original: the cookies are named after it
  const original = typeof page._abVariantOf === "object" && page._abVariantOf ? page._abVariantOf : page;
  const experimentId = `/${original.slug}`;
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

---

## Pitfalls

- **Import map must be regenerated** — Run `payload generate:importmap` after adding the plugin. Without it, the Variants sidebar panel will not appear.
- **`generatePath` returning `null`** — Documents where `generatePath` returns `null` are silently skipped in the manifest. This is intentional for drafts or incomplete documents.
- **`serverURL` is required for payloadGlobalAdapter** — Middleware reads the manifest via HTTP, so the URL must be reachable from the edge.
- **Vercel Global Config needs 4 env vars** — `GLOBAL_CONFIG`, `GLOBAL_CONFIG_ID`, `VERCEL_REST_API_ACCESS_TOKEN`, and optionally `VERCEL_TEAM_ID`. Vercel sets only `GLOBAL_CONFIG`; `GLOBAL_CONFIG_ID` is the store ID from the Vercel dashboard and must be set by hand. Missing any one causes adapter initialization failures.
- **Total traffic percentage must not exceed 100** — The `beforeChange` hook validates that the sum of all variant `_abPassPercentage` values stays below 100. The original always gets the remainder.
- **Variants are hidden from list views** — Variant documents (those with `_abVariantOf` set) are filtered out of collection list views. They are only accessible from the Variants panel on the original.
- **Do not set `debug: true` in production** — This exposes the `ab-experiments` collection in the admin sidebar, which is intended only for development debugging.
- **A write to an inherited field of a variant changes nothing** — This is by design, not a bug or a missing right. Write to the original instead; never work around it with `overrideAccess` or a hook.
- **Linking an existing page as a variant answers 400** — The user must be able to change every field in `inheritedFields`. Create a new variant instead of linking the page.
- **Never save an original and its variant in one `Promise.all` with the same `req`** — Await one save, then start the other.
- **The boot refuses a field in `inheritedFields`** — It is unknown, unique, virtual, inside array or blocks rows, inside a localized group, has an `afterRead` hook, or is the slug or tenant. Follow the message; never cast the option to silence a type error.
- **SQL adapters need a migration** — After adding the plugin, run `payload migrate:create` and `payload migrate` to add the new hidden fields to the database.

---

## FAQ

**Q: Do I need to add anything to individual collection configs?**
A: No. The plugin patches collections automatically based on the slugs provided in the `collections` config key. No changes to your existing collection definitions are needed.

**Q: Can I use the plugin with MongoDB?**
A: Yes. No migration is needed for MongoDB. SQL adapters (Postgres, SQLite) require running a migration.

**Q: How are variants created?**
A: Via the Variants panel in the sidebar of any original document. Clicking "Add Variant" calls the `POST /api/ab/variants` endpoint, which copies the document with the caller's rights, a new slug (`original--xxxxxx`) and initial traffic of 1%.

**Q: How do I keep a price or another field equal in all variants?**
A: List it in `inheritedFields` of the collection. See "Fields that belong to the original" in the package README.

**Q: How does sticky variant routing work?**
A: On first visit, the middleware assigns a bucket (variant or original) based on weighted random selection and writes a 90-day cookie (`payload_ab_bucket_{path}`, lifetime set by `bucketCookieMaxAge`, defaulting to `expCookieMaxAge`). On subsequent visits, the middleware reads that cookie and routes to the same variant every time. If that cookie is missing, it restores the bucket from `exp_{path}`; a bucket whose variant no longer exists is drawn again.

**Q: What cookies does the plugin set?**
A: Three cookies: `payload_ab_bucket_{path}` (90-day, bucket assignment), `ab_visitor_id` (365-day, persistent visitor ID for analytics), `exp_{path}` (90-day, client-readable for analytics adapters).

**Q: How does analytics attribution work?**
A: Mount `<ExperimentTracker>` on each variant-served page. It stamps three GA4 event-scoped custom dimensions (`fr_ab_experiment`, `fr_ab_variant`, `fr_ab_visitor_id`) on every subsequent event. Register those dimensions in your GA4 property, then use `@focus-reactive/payload-plugin-analytics` to view exposure and conversion-rate results per experiment.

**Q: What happens if `generatePath` returns the same path for multiple documents?**
A: The last document processed will overwrite earlier entries in the manifest. Ensure `generatePath` returns unique paths per document.

## Further Reading

- Working examples → `./examples.md`
