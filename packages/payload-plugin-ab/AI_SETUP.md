# AI integration prompt for @focus-reactive/payload-plugin-ab

Paste this prompt into your AI coding agent, such as Claude Code, Cursor or Codex, to add the plugin to an existing Payload project.

```
I want to add A/B testing to my Payload CMS v3 + Next.js project using
@focus-reactive/payload-plugin-ab. Follow these steps in order, and stop to ask me where a step says so.

## Rules you must follow

- Never write an access rule that admits every logged-in user: no `Boolean(req.user)`, no `() => true`,
  no `({ req }) => !!req.user`. A rule names a role, or it is `nobody`.
  The one exception is `anyone` on the manifest global's read, which the site middleware needs.
- Do not invent roles. Ask me which roles may create variants and which may change the traffic split.
- Write every policy entry by hand in `src/access.policy.ts`, and grant each capability and each
  collection right explicitly to the roles I name. Nothing is open by default.
- When the boot or a request fails, fix the cause or ask me. Never use `anyone`, a looser gate,
  `overrideAccess` or a removed or disabled check to make an error go away.
- Do not add `overrideAccess: true` anywhere, and do not add `access` to the plugin's collection or global.

## How it works

Variants are regular documents in the same collection as the original page, linked to it by an
injected `_abVariantOf` relationship and carrying their share of traffic in `_abPassPercentage`.
The plugin adds a Variants panel to the original page, a `POST /api/ab/variants` endpoint that copies
a page as a variant, a manifest global (`_abManifest`) that the Next.js middleware reads, and an
`ab-experiments` collection. Only the plugin writes the global and the collection.
It declares two capabilities that the project grants in its access policy:
- `createVariant`: copy a page as a variant. The caller also needs read and create rights in the
  collection and update rights on the original page.
- `splitTraffic`: change a variant's share of traffic. The caller also needs update rights on the
  original page.

## Step 1: install

pnpm add @focus-reactive/payload-plugin-ab @focus-reactive/payload-plugin-guard

Check that `payload` is 3.90 or later; if it is not, upgrade it first.

## Step 2: ask me about roles

Look at the auth collection named in `admin.user` and the roles it has.
Ask me: "Which roles may create A/B variants?" and "Which roles may change the traffic split?"
Wait for my answers. Write each answer as a gate in the policy file in step 3.

## Step 3: the access policy file

Open `src/access.policy.ts`, or create it if the project has none, following the guard README
(`defineAccessPolicy`, `gate`, `filter`, `nobody`, `anyone`, checked with `satisfies AccessPolicy<Config>`).
If you create it, every collection and global of the config needs an entry: move each existing
`access` of the project into the file, and ask me for every rule you cannot read from the code.
Add these entries for this plugin:

collections: {
  "ab-experiments": { create: nobody, read: <a staff gate>, update: nobody, delete: nobody },
},
globals: {
  _abManifest: { read: anyone, update: nobody },
},
plugins: {
  ab: { createVariant: <the gate from my first answer>, splitTraffic: <the gate from my second answer> },
},

## Step 4: register the plugin and wrap the config

// payload.config.ts
import { buildConfig } from 'payload'
import { withAccessPolicy } from '@focus-reactive/payload-plugin-guard'
import { abTestingPlugin } from '@focus-reactive/payload-plugin-ab'
import { payloadGlobalAdapter } from '@focus-reactive/payload-plugin-ab/adapters/payload-global'
import { accessPolicy } from './access.policy'

const abAdapter = payloadGlobalAdapter({ serverURL: process.env.NEXT_PUBLIC_SERVER_URL ?? '' })

export default withAccessPolicy(
  accessPolicy,
  buildConfig({
    // ...the existing config
    plugins: [
      abTestingPlugin({
        storage: abAdapter,
        access: accessPolicy.plugins.ab,
        collections: {
          pages: {
            generatePath: ({ doc, locale }) => {
              const slug = doc.slug as string | undefined
              if (!slug) return null
              return locale ? `/${locale}/${slug}` : `/${slug}`
            },
          },
        },
      }),
    ],
  })
)

Ask me: "Which fields must stay the same in every variant, such as a product's price?"
List them under the collection, next to `generatePath`; leave the option out when I name none:

inheritedFields: { price: 'readOnly', currency: 'hidden' }

`readOnly` shows the field disabled on a variant, `hidden` does not show it.
On a variant these fields always keep the original's value, whoever or whatever writes to them, hooks included.
Read the hooks of the collection before you write the list: when a hook computes a field from a listed field,
such as a price with tax, list that field too; when it computes a field from the variant's own content, leave it out.
Do not list the slug or the tenant field: the plugin already manages them.
If the boot refuses a field, follow its message or ask me; never cast the option to silence a type error.

Run `payload generate:types`, then start the app.
A missing or wrong policy entry stops the boot with a list of what to fix.
Fix each item; never loosen a rule to make an error go away.

## Step 5: Next.js middleware

import { NextResponse } from 'next/server'
import { createResolveAbRewrite } from '@focus-reactive/payload-plugin-ab/middleware'
import { payloadGlobalAdapter } from '@focus-reactive/payload-plugin-ab/adapters/payload-global'

const storage = payloadGlobalAdapter({ serverURL: process.env.NEXT_PUBLIC_SERVER_URL ?? '' })
const resolveAbRewrite = createResolveAbRewrite({
  storage,
  getBucket: (v) => v.bucket,
  getRewritePath: (v) => v.rewritePath,
  getPassPercentage: (v) => v.passPercentage,
})

export async function middleware(request) {
  const { pathname } = request.nextUrl
  const result = await resolveAbRewrite(request, pathname, pathname, pathname)
  return result ?? NextResponse.next()
}

// `api` is the route of the Payload REST API: the middleware must not run for it
export const config = { matcher: ['/((?!_next|api|favicon.ico).*)'] }

If the site has routes that must never be a variant (a preview or exit-preview route), pass
`reservedPathPrefixes` with those routes added to the defaults '/api', '/admin', '/_next'.

## Step 6: verify, and show me the output

With the app running, send each request and show me the status code.
Every one of them must be refused. If one succeeds, the policy is wrong: stop and tell me.

1. Anonymous variant creation, expect 401:
   curl -i -X POST http://localhost:3000/api/ab/variants -H 'Content-Type: application/json' -d '{"collection":"pages","id":"<page id>"}'
2. The same request with the session cookie of a user whose role may not create variants, expect 403.
3. Anonymous manifest write, expect 403:
   curl -i -X POST http://localhost:3000/api/globals/_abManifest -H 'Content-Type: application/json' -d '{"manifest":{}}'
4. The same manifest write with an admin's session cookie, expect 403.
5. Anonymous write to the experiments collection, expect 403:
   curl -i -X POST http://localhost:3000/api/ab-experiments -H 'Content-Type: application/json' -d '{}'
6. As a user without splitTraffic, PATCH /api/pages/<variant id> with {"_abPassPercentage": 50}, expect 403.

Then, as a user with createVariant, press "Create variant" on a page and check that the copy appears.
```
