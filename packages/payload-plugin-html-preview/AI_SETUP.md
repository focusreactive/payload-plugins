# AI integration prompt for @focus-reactive/payload-plugin-html-preview

Paste this prompt into your AI coding agent, such as Claude Code, Cursor or Codex, to add the plugin to an existing Payload project.

```
I want to add live preview with click-to-edit to my Payload CMS v3 project using
@focus-reactive/payload-plugin-html-preview. My site renders HTML with its own templates.
Follow these steps in order, and stop to ask me where a step says so.

## Rules you must follow

- Never write an access rule that admits every logged-in user: no `Boolean(req.user)`, no `() => true`,
  no `({ req }) => !!req.user`. A rule names a role, or it is `nobody`.
- Do not invent roles. Ask me which roles may see previews.
- Write every policy entry by hand in `src/access.policy.ts`, and grant each capability and each
  collection right explicitly to the roles I name. Nothing is open by default.
- When the boot or a request fails, fix the cause or ask me. Never use `anyone`, a looser gate,
  `overrideAccess` or a removed or disabled check to make an error go away.
- Do not add `overrideAccess: true` anywhere. In the `site` callback, read with `req` and
  `overrideAccess: false`.
- Do not remove the sandbox, and do not serve the preview from the admin's origin any other way.

## How it works

The admin's live preview frame loads `GET /api/html-preview/page/<collection>/<id>`. The plugin
checks that the caller holds the `preview` capability and may read the document, asks the site to
render it (the URL comes from the `site` callback), and returns the HTML with
`Content-Security-Policy: sandbox allow-scripts`. Unsaved edits go through
`POST /api/html-preview/render`, with the same checks. The page's files are fetched from the site
through `/api/html-preview/asset/<token>/...`, only from the origins in `siteOrigins`.
It declares one capability that the project grants in its access policy:
- `preview`: see the site's render of a document in the admin. The caller also needs read rights
  on the document.

## Step 1: install

pnpm add @focus-reactive/payload-plugin-html-preview @focus-reactive/payload-plugin-guard

Check that `payload` is 3.90 or later; if it is not, upgrade it first.

## Step 2: ask me about roles and the site

Look at the auth collection named in `admin.user` and the roles it has.
Ask me: "Which roles may see previews of pages?", "Which collections are pages of the site?" and
"At which origin does the site render a page on request, and how does it check the preview secret?"
Wait for my answers. Write the first answer as a gate in the policy file in step 3.

## Step 3: the access policy file

Open `src/access.policy.ts`, or create it if the project has none, following the guard README
(`defineAccessPolicy`, `gate`, `filter`, `nobody`, checked with `satisfies AccessPolicy<Config>`).
If you create it, every collection and global of the config needs an entry: move each existing
`access` of the project into the file, and ask me for every rule you cannot read from the code.
Add this entry for the plugin:

plugins: {
  "html-preview": { preview: <the gate from my first answer> },
},

## Step 4: register the plugin and wrap the config

// payload.config.ts
import { buildConfig } from 'payload'
import { withAccessPolicy } from '@focus-reactive/payload-plugin-guard'
import { htmlPreviewPlugin } from '@focus-reactive/payload-plugin-html-preview'
import { accessPolicy } from './access.policy'

export default withAccessPolicy(
  accessPolicy,
  buildConfig({
    // ...the existing config
    plugins: [
      htmlPreviewPlugin({
        collections: ['pages'],
        siteOrigins: [process.env.SITE_URL ?? 'http://localhost:8080'],
        site: async ({ req, id }) => {
          const page = await req.payload.findByID({ collection: 'pages', id, req, overrideAccess: false })
          return {
            url: `${process.env.SITE_URL}/api/preview?slug=${encodeURIComponent(page.slug)}`,
            headers: { 'X-Preview-Secret': process.env.PREVIEW_SECRET ?? '' },
          }
        },
        access: accessPolicy.plugins['html-preview'],
      }),
    ],
  })
)

Run `payload generate:importmap`, then start the app.
A missing or wrong policy entry stops the boot with a list of what to fix.
Fix each item; never loosen a rule to make an error go away.

## Step 5: verify, and show me the output

With the app running, send each request and show me the status code.
Every one of them must be refused. If one succeeds, the policy is wrong: stop and tell me.

1. Anonymous preview, expect 401:
   curl -i http://localhost:3000/api/html-preview/page/pages/<page id>
2. The same request with the session cookie of a user whose role may not see previews, expect 403.
3. A file without a valid token, expect 404:
   curl -i http://localhost:3000/api/html-preview/asset/invalid/index.html

Then, as a user who may see previews, open a page in the admin, switch on the live preview, check
that the page shows, edit a field and check that the preview follows, and click a marked section.
Also check that the preview response carries `Content-Security-Policy: sandbox allow-scripts`:
   curl -sI -H 'Cookie: <session cookie>' http://localhost:3000/api/html-preview/page/pages/<page id>
```
