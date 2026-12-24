# AI integration prompt for @focus-reactive/payload-plugin-comments

Paste this prompt into your AI coding agent, such as Claude Code, Cursor or Codex, to add the plugin to an existing Payload project.

```
I want to add collaborative comments to my Payload CMS v3 project using
@focus-reactive/payload-plugin-comments. Follow these steps in order, and stop to ask me where a step says so.

## Rules you must follow

- Never write an access rule that admits every logged-in user: no `Boolean(req.user)`, no `() => true`,
  no `({ req }) => !!req.user`. A rule names a role, or it is `nobody`.
- Do not invent roles. Ask me which roles get each capability of the plugin.
- Write every policy entry by hand in `src/access.policy.ts`, and grant each capability and each
  collection right explicitly to the roles I name. Nothing is open by default.
- When the boot or a request fails, fix the cause or ask me. Never use `anyone`, a looser gate,
  `overrideAccess` or a removed or disabled check to make an error go away.
- Do not add `overrideAccess: true` anywhere, and do not add `access` to the `comments` or
  `comment-reads` collections: their policy entries are `nobody` for every operation.

## How it works

The plugin adds comments to the collections and globals listed in its options, and to no others.
It stores them in a `comments` collection and read markers in a `comment-reads` collection.
Only the plugin's own endpoints under `/api/comments-plugin/` read or write them; REST and GraphQL
on both collections are closed for everyone.
The server sets the author, the tenant, the resolver and the mention snapshots; a client cannot send them.
A user sees and comments on a document only when they can read that document.
It declares four capabilities that the project grants in its access policy:
- `view`: see comments, unread mention counts, and mark comments that mention them as read.
- `comment`: write comments, mention users, and delete their own comments.
- `resolve`: resolve and reopen comments.
- `moderate`: delete other users' comments.

## Step 1: install

pnpm add @focus-reactive/payload-plugin-comments @focus-reactive/payload-plugin-guard

Check that `payload` is 3.90 or later; if it is not, upgrade it first.

## Step 2: ask me about roles

Look at the auth collection named in `admin.user` and the roles it has.
Ask me, one question per capability:
"Which roles may see comments?", "Which roles may write comments?",
"Which roles may resolve comments?" and "Which roles may delete other users' comments?"
Wait for my answers. Write each answer as a gate in the policy file in step 3.
Also ask me which collections and globals should have comments, and which field is each collection's title.

## Step 3: the access policy file

Open `src/access.policy.ts`, or create it if the project has none, following the guard README
(`defineAccessPolicy`, `gate`, `filter`, `nobody`, checked with `satisfies AccessPolicy<Config>`).
If you create it, every collection and global of the config needs an entry: move each existing
`access` of the project into the file, and ask me for every rule you cannot read from the code.
Add these entries for this plugin:

collections: {
  comments: { create: nobody, read: nobody, update: nobody, delete: nobody },
  "comment-reads": { create: nobody, read: nobody, update: nobody, delete: nobody },
},
plugins: {
  "comments-plugin": {
    view: <the gate from my first answer>,
    comment: <the gate from my second answer>,
    resolve: <the gate from my third answer>,
    moderate: <the gate from my fourth answer>,
  },
},

## Step 4: register the plugin and wrap the config

// payload.config.ts
import { buildConfig } from 'payload'
import { withAccessPolicy } from '@focus-reactive/payload-plugin-guard'
import { commentsPlugin } from '@focus-reactive/payload-plugin-comments'
import { accessPolicy } from './access.policy'

export default withAccessPolicy(
  accessPolicy,
  buildConfig({
    // ...the existing config
    plugins: [
      commentsPlugin({
        collections: [{ slug: 'pages', titleField: 'title' }],
        globals: ['settings'],
        usernameFieldPath: 'name',
        access: accessPolicy.plugins['comments-plugin'],
      }),
    ],
  })
)

If the project uses @payloadcms/plugin-multi-tenant, add `tenant` as in the plugin README's
"Multi-tenancy" section, with `userHasAccessToAllTenants` set to the same function the
multi-tenant plugin uses.

Run `payload generate:importmap` and `payload generate:types`.
With a SQL adapter, run `payload migrate:create` and `payload migrate`.
Start the app.
A missing or wrong policy entry stops the boot with a list of what to fix.
Fix each item; never loosen a rule to make an error go away.

## Step 5: verify, and show me the output

With the app running, send each request and show me the status code.
Every one of them must be refused. If one succeeds, the policy is wrong: stop and tell me.

1. Anonymous comment, expect 401:
   curl -i -X POST http://localhost:3000/api/comments-plugin/create -H 'Content-Type: application/json' -d '{"collectionSlug":"pages","documentId":1,"text":"hi"}'
2. The same request with the session cookie of a user whose role may not write comments, expect 403.
3. Anonymous list, expect 401:
   curl -i -X POST http://localhost:3000/api/comments-plugin/list -H 'Content-Type: application/json' -d '{}'
4. A direct write to the comments collection with an admin's session cookie, expect 403:
   curl -i -X POST http://localhost:3000/api/comments -H 'Content-Type: application/json' -d '{"text":"hi"}'
5. A direct read of the comments collection with an admin's session cookie, expect 403:
   curl -i http://localhost:3000/api/comments
6. A direct write to the read markers with an admin's session cookie, expect 403:
   curl -i -X POST http://localhost:3000/api/comment-reads -H 'Content-Type: application/json' -d '{}'

Then, as a user who may write comments, open a configured document, post a comment that mentions
a colleague, and check that it appears.
```
