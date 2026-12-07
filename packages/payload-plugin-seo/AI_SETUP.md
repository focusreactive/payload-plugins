# AI integration prompt for @focus-reactive/payload-plugin-seo

Paste this prompt into your AI coding agent, such as Claude Code, Cursor or Codex, to add the plugin to an existing Payload project.

```
I want to add live SEO analysis to my Payload CMS v3 + Next.js project using
@focus-reactive/payload-plugin-seo. Follow these steps in order, and stop to ask me where a step
says so.

## Rules you must follow

- Never write an access rule that admits every logged-in user: no `Boolean(req.user)`, no `() => true`,
  no `({ req }) => !!req.user`. A rule names a role, or it is `nobody`.
- Do not invent roles. Ask me which roles may use each capability.
- Write every policy entry by hand in `src/access.policy.ts`, and grant each capability and each
  collection right explicitly to the roles I name. Nothing is open by default.
- When the boot or a request fails, fix the cause or ask me. Never use `anyone`, a looser gate,
  `overrideAccess` or a removed or disabled check to make an error go away.
- Do not add `overrideAccess: true` anywhere, and do not open the `seo-keyphrases` collection:
  every operation on it stays `nobody`.
- Pass the OpenAI key explicitly in `generation.apiKey`; never send it to the browser.

## How it works

The plugin adds an SEO button to the document toolbar of each configured collection. The button
opens a drawer that reads the live (unsaved) form values, runs YOUR registered content extractor to
build the body content, and runs the Yoast engine in the browser. Content extraction is app-owned:
the extractor receives the raw form values plus a toolkit ({ resolveDocs, helpers }), fetches the
referenced docs it needs through resolveDocs, and returns a ContentNode[] the plugin serializes.

By default the keyphrase index stores keyphrases in a hidden, locked `seo-keyphrases` collection and
adds the endpoints `/api/seo/keyphrases`, `/api/seo/keyphrase-usage` and `/api/seo/link-suggestions`.
With `generation.apiKey` set it also adds `POST /api/seo/generate` and AI title and description
generation. It declares three capabilities that the project grants in its access policy:
- `viewKeyphrases`: read a document's keyphrases, see where a keyphrase is already used, and get
  internal link suggestions. The caller also needs read rights on the document.
- `editKeyphrases`: save a document's keyphrases. The caller also needs update rights on it.
- `generate`: generate a title or description with OpenAI, from the Generate button or on publish.
  The caller also needs update rights on the document (create rights for a new one).

## Step 1: install

pnpm add @focus-reactive/payload-plugin-seo @focus-reactive/payload-plugin-guard

Check that `payload` is 3.90 or later; if it is not, upgrade it first.

## Step 2: ask me about roles

Look at the auth collection named in `admin.user` and the roles it has.
Ask me: "Which roles may see keyphrases?", "Which roles may change them?", "Which roles may
generate titles and descriptions with OpenAI?" and "Which collections get the SEO drawer?"
Wait for my answers. Write each answer as a gate in the policy file in step 3.

## Step 3: the access policy file

Open `src/access.policy.ts`, or create it if the project has none, following the guard README
(`defineAccessPolicy`, `gate`, `filter`, `nobody`, checked with `satisfies AccessPolicy<Config>`).
If you create it, every collection and global of the config needs an entry: move each existing
`access` of the project into the file, and ask me for every rule you cannot read from the code.
Add these entries for the plugin:

collections: {
  'seo-keyphrases': { create: nobody, read: nobody, update: nobody, delete: nobody },
},
plugins: {
  seo: {
    viewKeyphrases: <the gate from my first answer>,
    editKeyphrases: <the gate from my second answer>,
    generate: <the gate from my third answer>,
  },
},

Leave out the `seo-keyphrases` entry only if I ask for `keyphraseIndex: false`.

## Step 4: register the plugin and wrap the config

// payload.config.ts
import { buildConfig } from 'payload'
import { withAccessPolicy } from '@focus-reactive/payload-plugin-guard'
import { seoPlugin } from '@focus-reactive/payload-plugin-seo'
import { accessPolicy } from './access.policy'

export default withAccessPolicy(
  accessPolicy,
  buildConfig({
    // ...the existing config
    plugins: [
      seoPlugin({
        collections: [
          {
            slug: 'pages',
            fields: { seoTitle: 'seoTitle', metaDescription: 'metaDescription', slug: 'slug' },
            // REQUIRED: lookup key for a content extractor you register (see step 6).
            extractContentPath: '@/seo/extractPageContent#default',
          },
        ],
        site: { name: 'My Site', baseUrl: 'https://example.com', faviconUrl: '/favicon.ico' },
        supportedLocales: ['en'],
        // Only if I want AI generation:
        generation: { apiKey: process.env.OPENAI_API_KEY },
        access: accessPolicy.plugins.seo,
      }),
    ],
  })
)

The keyphrase index adds a collection, so on SQL adapters run `payload migrate:create`.
Run `payload generate:importmap`, then start the app.
A missing or wrong policy entry stops the boot with a list of what to fix.
Fix each item; never loosen a rule to make an error go away.

## Step 5: admin styles and Next.js

In your Payload admin CSS (e.g. app/(payload)/custom.scss):

@import "@focus-reactive/payload-plugin-seo/admin.css";

In next.config.mjs:

const nextConfig = {
  transpilePackages: ['@yoast/search-metadata-previews', '@yoast/components'],
}

## Step 6: write and register a content extractor (REQUIRED)

Content extraction is entirely yours: there is no built-in walker, and extractContentPath is
required. Write an extractor and register it under the same key, from an admin-mounted client
module:

// src/seo/extractPageContent.ts
import type { ContentExtractor } from '@focus-reactive/payload-plugin-seo/content'
const extractPageContent: ContentExtractor = async (values, ctx, { resolveDocs, helpers }) => {
  // 1. collect ids from the RAW values (relationship/upload fields are ids)
  // 2. const docs = await resolveDocs([{ collection: 'media', ids, select: ['url','alt'] }])
  // 3. build the IR with helpers
  return helpers.compact([helpers.heading(1, values.title as string) /* ... */])
}
export default extractPageContent

// src/providers/SeoExtractorRegistrar.tsx   ("use client")
import { registerContentExtractors } from '@focus-reactive/payload-plugin-seo/content'
import extractPageContent from '@/seo/extractPageContent'
registerContentExtractors({ '@/seo/extractPageContent#default': extractPageContent })
// export a component that renders {children} and mount it via admin.components.providers

## Step 7: verify, and show me the output

With the app running, send each request and show me the status code.
Every one of them must be refused. If one succeeds, the policy is wrong: stop and tell me.

1. Anonymous keyphrases, expect 401:
   curl -i 'http://localhost:3000/api/seo/keyphrases?collection=pages&docId=<page id>&locale=en'
2. The same request with the session cookie of a user whose role may not see keyphrases, expect 403.
3. The keyphrase collection through the REST API, as an admin, expect 403:
   curl -i -H 'Cookie: <admin session cookie>' http://localhost:3000/api/seo-keyphrases
4. With generation on, anonymous generation, expect 401:
   curl -i -X POST -H 'Content-Type: application/json' -d '{}' http://localhost:3000/api/seo/generate

Then, as a user who may edit keyphrases, open a page, open the SEO drawer, add a keyphrase, reload
and check that it is still there.

## Important notes

- The plugin reads UNSAVED form values, so while the drawer is open the analysis updates live as you type (debounced ~1s). With the drawer closed, the score badge is refreshed on load, when the drawer opens and after each save.
- relationship/upload fields arrive as ids; use toolkit.resolveDocs(queries) to fetch only the
  docs/fields you need, then read them with store.get(). In the browser resolveDocs reads through
  the REST API with the editor's session; on the server it reads with the rights of the user who
  saves the document.
- Non-English analysis requires the locale code in `supportedLocales`; the matching Yoast
  language pack is dynamically imported on demand.
- Add a per-collection `resolveUrl: ({ doc, locale, req }) => string | null` to show public URLs
  in link suggestions.
```
