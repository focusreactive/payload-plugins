# Domain Access Layer (DAL)

App-layer data access lives here. Everything in this folder is a thin, typed
wrapper around Payload's Local API (or other data sources later — Stripe, R2,
Klaviyo, etc.). **Application code never calls `getPayload({ config })`
directly** — it imports from `@/dal/...`.

> Location: `src/lib/dal/`. The import root stays `@/dal` via a tsconfig alias
> (`@/dal` → `./src/lib/dal`), so call sites never reference the physical path.

## Why

- **Single seam.** All app-side data access is in one place: easier to cache,
  trace, mock, and reason about.
- **Single Payload client.** `payload-client.ts` is the one place that calls
  `getPayload({ config })`. Centralizing it keeps caching/instance reuse
  consistent.
- **Domain-shaped API.** Callers ask for `getPageBySlug({ slug, locale })`,
  not `payload.find({ collection: 'page', where: { ... } })`. The shape of
  the query is the DAL's concern; the call site stays readable.
- **Future extensibility.** When this app talks to Stripe / R2 / Klaviyo /
  Algolia, those wrappers live next to the Payload wrappers (`./stripe.ts`,
  `./media-storage.ts`, …) so consumers have one import root.

## Structure

```
src/lib/dal/                  (import root: @/dal)
├── README.md
├── index.ts                  ← public barrel (import from '@/dal')
├── payload-client.ts         ← the ONLY caller of getPayload({ config }), and getSite(): the reads of the public site, through the Local API or over HTTP
├── getSiteReader.ts          ← who the site reads as: the signed-in admin user in draft mode, else an anonymous visitor
├── getPageBySlug.ts          ← page reads
├── getPostBySlug.ts · getPosts.ts · getRelatedPosts.ts   ← post reads + listing + related
├── getGlobals.ts · getSiteSettings.ts · getBlogPageSettings.ts   ← globals
├── getDocument.ts · getAllDocuments.ts                   ← generic find / findByID
├── getPreviewDocument.ts      ← draft header / footer / global block for an editor's preview
├── isEditingTheDraft.ts       ← whether a draft page is read by a signed-in editor, who may edit it in any tab
├── getUnsavedRichText.ts     ← unsaved rich text of the open draft, read as the signed-in editor
├── getNewRow.ts              ← the data of a row the editor is adding on the page, for the preview to show before it is saved
├── getRedirects.ts · getAlternateLocales.ts · getDefaultMediaId.ts
└── searchPosts.ts · runPostSemanticSearch.ts             ← search-backed reads
```

## Where the DAL applies — and where it doesn't

The DAL is **app-layer**. Use it from:

- Route handlers (`src/app/.../route.ts`)
- Server components / pages (`page.tsx`, `layout.tsx`)
- `sitemap.ts`, `robots.ts`, `generateMetadata`, `generateStaticParams`
- API endpoints / webhooks under `src/app/(payload)/api/auth/...`

The DAL is **not** appropriate inside Payload's request lifecycle. There you
already have a transactional `req.payload` and must use it:

- Collection / field / global hooks (`beforeChange`, `afterChange`, …)
- Field `validate` functions
- `access` control functions
- Custom Payload endpoints that receive a `PayloadRequest`

The rule: **inside Payload's request lifecycle, use `req.payload` — outside it,
use the DAL.** Hooks that read sibling data must pass `req` through so the
operation joins the surrounding transaction.

## Access

Every read of the site goes through `getSite()`, which reads with access control and marks the read as the site's, and passes the `user` from `getSiteReader()`.
An anonymous visitor reads only published documents, as `src/access.policy.ts` says: its `siteRender` admits a read made through `getSite()` and nothing else, so the same read made with `getPayloadClient()` is refused.
Draft reads happen only in draft mode, for the signed-in admin user, with that user's access.

### Reads over HTTP

With `SITE_READS_OVER_HTTP=true`, `getSite()` reads over Payload's REST API with the API key of a site client (`SITE_CLIENT_API_KEY`, issued in the admin under Settings > Site clients), from `CMS_SERVER_URL` or, without it, from this deployment.
The DAL functions do not change: the same read gives the same answer either way, and `src/access.policy.ts` admits the key exactly where it admits `siteRender`.
A read that carries a `user`, `draft: true` or `context.visualEditing` still goes through the Local API, because a draft read as the signed-in editor cannot be sent over HTTP.
Each read over HTTP is logged with its duration, as `[site-read] find page 200 87ms`.
The key is refused everything but those reads, and a refused key is logged as an error with `"alert":"api-key-refused"`.
`getPayloadClient()` and what is built on it (previews, admin defaults) still need the database.

### Two contours

With `APP_CONTOUR=website` the deployment is the public site only, and the other deployment, with the variable empty, is the CMS.
`bun run dev` starts the CMS on port 3333 and `bun run dev:website` the Website on 3334, next to it and without a database (`SITE_CLIENT_API_KEY` comes from `.env`).

- The Website reads over HTTP as above and has no `DATABASE_URL` and no `PAYLOAD_SECRET`.
  `/admin`, `/api`, `/next/preview`, `/next/exit-preview` and `/preview` answer 404 there (`next.config.mjs`), so nothing on it starts Payload.
  Previews, drafts and visual editing are served by the CMS.
- Search: the vector index is in the database of the CMS, so the Website asks `GET /api/site-search` of the CMS for the ranking (`src/lib/search/semanticRanking.ts`) and reads the documents with `getSite()`.
  The route admits staff and the key of a site client, and the per-client rate limit stays on the site.
- Cache: `revalidateScopedTag` on the CMS also sends the tag to `POST /next/revalidate` of the Website (`WEBSITE_URL`, `WEBSITE_REVALIDATE_SECRET`), once per change and after the response.
  A request that fails is logged as an error with `"alert":"website-cache-not-revalidated"`, and the Website then serves the old page until the next change of that document.
- A/B: with `EDGE_CONFIG` set, both contours use Edge Config for the manifest; without it the Website reads the global of the CMS over REST on every request.

## How to add a new method

1. Add a typed function in its own file (one read per file is the current convention).
2. Give it a small, named-arg options object.
3. Read through `await getSite()` for content the site renders, or get the
   Payload instance via `await getPayloadClient()` for anything else — never
   import `getPayload` from `payload` outside `payload-client.ts`.
4. Wrap with `react.cache` (per-request memoization) and/or
   `scopedCache` (cross-request cache with tags) as appropriate.
5. Re-export from `src/lib/dal/index.ts` if it's part of the public surface.

## Caching

- `react.cache` deduplicates within a single render pass.
- `scopedCache` (`src/lib/utils/scopedCache.ts`) deduplicates across requests;
  pair it with `revalidateScopedTag` (tag names in `src/lib/utils/cacheTags.ts`).
  Never import `unstable_cache` or `revalidateTag` from `next/cache` directly,
  and lint refuses it: every preview branch shares one Vercel data cache, and
  the wrapper prefixes each key and tag with the branch so one sandbox cannot
  read another's entries.
- Tag every cached read so collection/global hooks can invalidate it via
  `revalidateScopedTag`.

## Future adapters

When this app starts talking to other systems, add a new file next to the
Payload modules:

```
src/lib/dal/
├── stripe.ts            # billing reads / customer portal session
├── media-storage.ts     # R2 / S3 signed-URL issuance
├── klaviyo.ts           # transactional email sends, list operations
└── analytics.ts         # Mixpanel / PostHog server-side events
```

Each adapter exposes a small, domain-shaped surface — never raw client objects.
