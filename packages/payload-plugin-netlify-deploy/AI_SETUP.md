# AI integration prompt for @focus-reactive/payload-plugin-netlify-deploy

Paste this prompt into your AI coding agent, such as Claude Code, Cursor or Codex, to add the plugin to an existing Payload project.

```
I want to add a Netlify deploy button to my Payload CMS v3 project using
@focus-reactive/payload-plugin-netlify-deploy. Follow these steps in order, and stop to ask me where a step says so.

## Rules you must follow

- Never write an access rule that admits every logged-in user: no `Boolean(req.user)`, no `() => true`,
  no `({ req }) => !!req.user`. A rule names a role, or it is `nobody`.
- Do not invent roles. Ask me which roles get each capability.
- Write every policy entry by hand in `src/access.policy.ts`, and grant each capability and each
  collection right explicitly to the roles I name. Nothing is open by default.
- When the boot or a request fails, fix the cause or ask me. Never use `anyone`, a looser gate,
  `overrideAccess` or a removed or disabled check to make an error go away.
- Do not add `overrideAccess: true` anywhere, and do not add `access` to the plugin's collections.
- The Netlify token goes only into the server's environment, never into a `NEXT_PUBLIC_` variable.

## How it works

The plugin adds a Deploy button beside Save on the collections I list, and optionally in the admin's
top bar. Its endpoints live under `/api/netlify-deploy/`. It declares five capabilities that the
project grants in its access policy, none with a default:
- `viewStatus`: see the site's state, its recent deploys and who started them.
- `viewLog`: read a build's log, which can contain whatever the build prints.
- `build`: start a build.
- `discard`: cancel a running build or delete a finished preview.
- `publish`: put a finished preview live.
On a document's button, every action also needs read access to that document.
The plugin owns two collections, `netlify-deploy-locks` and `netlify-deploy-builds`, that only it writes.

## Step 1: install

pnpm add @focus-reactive/payload-plugin-netlify-deploy @focus-reactive/payload-plugin-guard

Check that `payload` is 3.90 or later; if it is not, upgrade it first.

## Step 2: ask me about roles

Look at the auth collection named in `admin.user` and the roles it has.
Ask me, one question per capability: "Which roles may see the deploy status?", "Which roles may read
build logs?", "Which roles may start a build?", "Which roles may discard a preview or cancel a build?",
"Which roles may publish to production?".
Wait for my answers. Write each answer as a gate in the policy file in step 3.

## Step 3: the access policy file

Open `src/access.policy.ts`, or create it if the project has none, following the guard README
(`defineAccessPolicy`, `gate`, `filter`, `nobody`, checked with `satisfies AccessPolicy<Config>`).
If you create it, every collection and global of the config needs an entry: move each existing
`access` of the project into the file, and ask me for every rule you cannot read from the code.
Add these entries for this plugin:

collections: {
  "netlify-deploy-locks": { create: nobody, read: nobody, update: nobody, delete: nobody },
  "netlify-deploy-builds": { create: nobody, read: nobody, update: nobody, delete: nobody },
},
plugins: {
  "netlify-deploy": {
    viewStatus: <gate from my first answer>,
    viewLog: <gate from my second answer>,
    build: <gate from my third answer>,
    discard: <gate from my fourth answer>,
    publish: <gate from my fifth answer>,
  },
},

## Step 4: register the plugin and wrap the config

// payload.config.ts
import { buildConfig } from 'payload'
import { withAccessPolicy } from '@focus-reactive/payload-plugin-guard'
import { netlifyDeployPlugin } from '@focus-reactive/payload-plugin-netlify-deploy'
import { accessPolicy } from './access.policy'

export default withAccessPolicy(
  accessPolicy,
  buildConfig({
    // ...the existing config
    plugins: [
      netlifyDeployPlugin({
        token: process.env.NETLIFY_AUTH_TOKEN,
        site: '<the Netlify site id or domain>',
        collections: ['pages'],
        access: accessPolicy.plugins['netlify-deploy'],
      }),
    ],
  })
)

Ask me for the site and the collections. Add `NETLIFY_AUTH_TOKEN` to `.env` with a placeholder and
tell me to fill it in. Run `payload generate:types` and `payload generate:importmap`, then start the app.
A missing or wrong policy entry stops the boot with a list of what to fix.
Fix each item; never loosen a rule to make an error go away.

## Step 5: verify, and show me the output

With the app running, send each request and show me the status code.
Every one of them must be refused. If one succeeds, the policy is wrong: stop and tell me.

1. Anonymous status, expect 401:
   curl -i http://localhost:3000/api/netlify-deploy/status
2. Anonymous build, expect 401:
   curl -i -X POST http://localhost:3000/api/netlify-deploy/build -H 'Content-Type: application/json' -d '{}'
3. A build with the session cookie of a user whose role may not build, expect 403.
4. A publish with the session cookie of a user whose role may not publish, expect 403:
   curl -i -X POST http://localhost:3000/api/netlify-deploy/publish -H 'Content-Type: application/json' -H 'Cookie: <cookie>' -d '{"deployId":"000000000000000000000000"}'
5. An admin's write to the plugin's collection, expect 403:
   curl -i -X POST http://localhost:3000/api/netlify-deploy-builds -H 'Content-Type: application/json' -H 'Cookie: <admin cookie>' -d '{}'

Then, as a user who may build, open a document of a listed collection and check that the Deploy button appears.
```
