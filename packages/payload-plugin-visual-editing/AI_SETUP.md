# AI integration prompt for @focus-reactive/payload-plugin-visual-editing

Paste this prompt into your AI coding agent, such as Claude Code, Cursor or Codex, to add the plugin to an existing Payload project.

```
I want to add click-to-edit to my Payload CMS v3 project using
@focus-reactive/payload-plugin-visual-editing. Follow these steps in order, and stop to ask me where a step says so.

## Rules you must follow

- Never write an access rule that admits every logged-in user: no `Boolean(req.user)`, no `() => true`,
  no `({ req }) => !!req.user`. A rule names a role, or it is `nobody`.
- Do not invent roles. Ask me which roles get each capability.
- Write every policy entry by hand in `src/access.policy.ts`, and grant each capability and each
  collection right explicitly to the roles I name. Nothing is open by default.
- When the boot or a request fails, fix the cause or ask me. Never use `anyone`, a looser gate,
  `overrideAccess` or a removed or disabled check to make an error go away.
- Do not add `overrideAccess: true` anywhere. Every draft read of the site passes `overrideAccess: false`
  and the user it reads for.
- Never enable draft mode, and never read a draft, for a request that is not from a signed-in user of
  the admin collection or does not carry a secret only the CMS knows.
- A secret goes only into the server's environment, never into a `NEXT_PUBLIC_` variable.

## How it works

Draft reads that ask for it get invisible markers in their text values. An overlay on the frontend frames
the marked elements with an Edit badge, and a click focuses that field in the admin (in Live Preview or
in a new admin tab). Markers are removed from every write, and published reads stay clean.
The plugin declares two capabilities that the project grants in its access policy, none with a default:
- `preview`: get a preview grant, so the Live Preview page can read unsaved rich text of a document.
- `editInline`: edit text, rich text and images on the page, which saves drafts.
Every read and save also needs the user's own read or update access to the document and the field.
The plugin owns no collections.
First find out how my frontend renders: React / Next.js (step 6a) or no React, such as a static site
generator, server templates, Vue or Svelte (step 6b).

## Step 1: install

pnpm add @focus-reactive/payload-plugin-visual-editing @focus-reactive/payload-plugin-guard

Check that `payload` and `@payloadcms/ui` are 3.90 or later; if they are not, upgrade them first.
A React frontend needs react 18.2+, a frontend without React needs nothing more.

## Step 2: ask me about roles

Look at the auth collection named in `admin.user` and the roles it has.
Ask me, one question per capability: "Which roles may preview unsaved drafts?" and "Which roles may
edit content directly on the page?". Wait for my answers. Write each answer as a gate in step 3.

## Step 3: the access policy file

Open `src/access.policy.ts`, or create it if the project has none, following the guard README
(`defineAccessPolicy`, `gate`, `filter`, `nobody`, checked with `satisfies AccessPolicy<Config>`).
If you create it, every collection and global of the config needs an entry: move each existing
`access` of the project into the file, and ask me for every rule you cannot read from the code.
Add this entry for the plugin:

plugins: {
  "visual-editing": {
    preview: <gate from my first answer>,
    editInline: <gate from my second answer>,
  },
},

## Step 4: register the plugin and wrap the config

// payload.config.ts
import { buildConfig } from 'payload'
import { withAccessPolicy } from '@focus-reactive/payload-plugin-guard'
import { visualEditingPlugin } from '@focus-reactive/payload-plugin-visual-editing'
import { accessPolicy } from './access.policy'

export default withAccessPolicy(
  accessPolicy,
  buildConfig({
    // ...the existing config
    plugins: [
      visualEditingPlugin({
        access: accessPolicy.plugins['visual-editing'],
        // optionally: instantPreview: true, inlineEditing: true
      }),
    ],
  })
)

Editable collections and globals need versions: { drafts: true } and admin.livePreview.url pointing
at the preview route of the page. Run `payload generate:importmap`, then start the app.
A missing or wrong policy entry stops the boot with a list of what to fix.
Fix each item; never loosen a rule to make an error go away.

## Step 5: the preview route

On Next.js add /next/preview?path=/<slug> and /next/exit-preview as in the plugin README, setup step 3.
The preview route must check, before it calls draftMode().enable(), that the request comes from a signed-in
user of the admin collection (payload.auth({ headers: req.headers })), or, when the site runs on
another origin than Payload, that it carries a secret compared with timingSafeEqual.
It accepts only paths that start with one "/".

## Step 6a: React / Next.js frontend

- Read drafts only for the signed-in user, with their access:
    const { isEnabled } = await draftMode()
    const { user } = isEnabled ? await payload.auth({ headers: await headers() }) : { user: null }
    const draft = Boolean(user)
    payload.find({ collection: 'pages', draft, overrideAccess: false, user,
                   context: { visualEditing: draft }, depth: 1, where: ... })
- Wrap the layout:
    import { VisualEditing } from '@focus-reactive/payload-plugin-visual-editing/client'
    <VisualEditing.Provider available={isEnabled} framedOnly adminBasePath="/admin">
      <VisualEditing.Toggle />
      <VisualEditing.Overlay>{children}</VisualEditing.Overlay>
    </VisualEditing.Provider>
- Rich text, uploads and relationships: spread withVisualEditingPath(value) from /client on the
  element that renders them, e.g. <img {...withVisualEditingPath(page.image)} />

## Step 6b: frontend without React

- Read drafts over REST or GraphQL with draft=true, the x-visual-editing header and the session of a
  Payload user that may only read drafts (Authorization: JWT <token>, or users API-Key <key>).
  Leave the header out of production builds.
- In the preview only, after the page has rendered:
    import { mountVisualEditing } from '@focus-reactive/payload-plugin-visual-editing/dom'
    mountVisualEditing({ adminOrigin: 'https://cms.example.com', framedOnly: true,
                         onSave: () => location.reload() })
- Rich text, uploads and relationships: print the attributes of withVisualEditingPath(value) from
  /dom on the element that renders them. Where a template turns text into an id, slug or selector,
  clean it with stripMarkers(value) first.

## Step 7: verify, and show me the output

With the app running, send each request and show me the status code.
Every one of them must be refused. If one succeeds, the setup is wrong: stop and tell me.

1. Draft mode without a session, expect 401 and no `__prerender_bypass` cookie:
   curl -i 'http://localhost:3000/next/preview?path=/'
2. With instantPreview on, an anonymous preview grant, expect 401:
   curl -i -X POST http://localhost:3000/api/visual-editing/preview-grant -H 'Content-Type: application/json' -d '{}'
3. The same with the session cookie of a user whose role may not preview, expect 403.
4. With inlineEditing on, an edit with the session cookie of a user whose role may not edit on the page, expect 403:
   curl -i -X POST http://localhost:3000/api/visual-editing/field-edit -H 'Content-Type: application/json' -H 'Cookie: <cookie>' -d '{"collectionSlug":"pages","kind":"collection","docId":"1","key":"title","value":"x"}'
5. An edit sent as text/plain with an admin's cookie, expect 415:
   curl -i -X POST http://localhost:3000/api/visual-editing/field-edit -H 'Content-Type: text/plain' -H 'Cookie: <admin cookie>' -d '{}'

Then open a page in the admin, open Live Preview, set the toggle to Always, click a heading and see
its field focused in the form.
```
