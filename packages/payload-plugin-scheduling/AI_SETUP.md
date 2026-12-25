# AI integration prompt for @focus-reactive/payload-plugin-scheduling

Paste this prompt into your AI coding agent, such as Claude Code, Cursor or Codex, to add the plugin to an existing Payload project.

```
I want to add scheduled publication to my Payload CMS v3 project using
@focus-reactive/payload-plugin-scheduling. Follow these steps in order, and stop to ask me where a step says so.

## Rules you must follow

- Never write an access rule that admits every logged-in user: no `Boolean(req.user)`, no `() => true`,
  no `({ req }) => !!req.user`. A rule names a role, or it is `nobody`.
- Do not invent roles. Ask me which roles may publish each collection and global.
- Write every policy entry by hand in `src/access.policy.ts`, and grant each capability and each
  collection right explicitly to the roles I name. Nothing is open by default.
- When the boot or a request fails, fix the cause or ask me. Never use `anyone`, a looser gate,
  `overrideAccess` or a removed or disabled check to make an error go away.
- Do not add `overrideAccess: true` anywhere.
- The cron secret goes only into the server's environment, never into a `NEXT_PUBLIC_` variable.

## How it works

The plugin turns on Payload's "Schedule Publish" date picker on the collections and globals I list.
Scheduling creates a job that remembers the user who scheduled it. The job only runs if that user still
may use the admin and still may update the document; otherwise it fails and the document stays a draft.
Only users who may update a document can cancel its pending schedules.
A cron calls `GET /api/scheduled-publish/run` with `Authorization: Bearer <secret>` to run due jobs.
A route file in the app answers that call; it caches when the next schedule is due, so a call with nothing
due does not start Payload or open a database connection.
The plugin declares no capabilities: who may publish comes from the `update` rule of each collection or
global in the access policy.

## Step 1: install

pnpm add @focus-reactive/payload-plugin-scheduling @focus-reactive/payload-plugin-guard

Check that `payload` is 3.90 or later; if it is not, upgrade it first.

## Step 2: ask me about roles

Ask me which collections and globals should get scheduled publishing.
For each of them, look at its `update` rule in the access policy; if it has none, ask me which roles may
publish it. Ask me which roles may run Payload's job queue by hand (`jobs.run`); the safe answer is
admins only.

## Step 3: the access policy file

Open `src/access.policy.ts`, or create it if the project has none, following the guard README
(`defineAccessPolicy`, `gate`, `filter`, `nobody`, checked with `satisfies AccessPolicy<Config>`).
If you create it, every collection and global of the config needs an entry: move each existing
`access` of the project into the file, and ask me for every rule you cannot read from the code.
Make sure it has these entries:

collections: {
  "payload-jobs": "payload-default",
},
jobs: { run: <gate from step 2>, queue: <gate from step 2>, cancel: <gate from step 2> },
plugins: {
  "scheduled-publish": {},
},

## Step 4: register the plugin and wrap the config

// payload.config.ts
import { buildConfig } from 'payload'
import { withAccessPolicy } from '@focus-reactive/payload-plugin-guard'
import { schedulePublicationPlugin } from '@focus-reactive/payload-plugin-scheduling'
import { accessPolicy } from './access.policy'

export default withAccessPolicy(
  accessPolicy,
  buildConfig({
    // ...the existing config
    plugins: [
      schedulePublicationPlugin({
        collections: ['pages'],
        globals: [],
        secret: process.env.CRON_SECRET,
        access: accessPolicy.plugins['scheduled-publish'],
      }),
    ],
  })
)

Add `CRON_SECRET` to `.env` with a long random placeholder and tell me to replace it.

Create the route file next to Payload's own `api/[...slug]/route.ts`, in the `(payload)` route group:

// app/(payload)/api/scheduled-publish/run/route.ts
import config from '@payload-config'
import { scheduledPublishRoute } from '@focus-reactive/payload-plugin-scheduling/next'

export const GET = scheduledPublishRoute({ config })

Ask me how often the cron may run and how late a publish may be. Add a cron at that step that calls
`GET /api/scheduled-publish/run` with `Authorization: Bearer <CRON_SECRET>` (on Vercel, a `schedules` entry
in `vercel.json` with this `path` and `"requestMethod": "GET"`; Vercel sends `CRON_SECRET` itself; every
minute needs the Pro plan, Hobby runs a schedule at most every 15 minutes). Set
`schedulePublish: { timeIntervals: <the cron step in minutes> }` on the plugin so the date picker only
offers times the cron reaches.
Start the app. A missing or wrong policy entry stops the boot with a list of what to fix.
Fix each item; never loosen a rule to make an error go away.

## Step 5: verify, and show me the output

Build and start the app (`next build && next start`), send each request and show me the status code.
Every one of them must be refused. If one succeeds, the setup is wrong: stop and tell me.

1. No secret, expect 401:
   curl -i http://localhost:3000/api/scheduled-publish/run
2. A wrong secret, expect 401:
   curl -i http://localhost:3000/api/scheduled-publish/run -H 'Authorization: Bearer wrong'
3. An admin session without the secret, expect 401:
   curl -i http://localhost:3000/api/scheduled-publish/run -H 'Cookie: <admin cookie>'
4. Creating a job over REST as an admin, expect 403:
   curl -i -X POST http://localhost:3000/api/payload-jobs -H 'Content-Type: application/json' -H 'Cookie: <admin cookie>' -d '{}'

Then, as a user who may update a page, schedule a publish a few minutes ahead, call the route with the
secret after that time, and check that the page is published. Call it a few more times with nothing due
and check that the database got no queries for them: on Neon, the compute stays idle and its activity
shows no new queries; on a local Postgres, `pg_stat_database` counters (`xact_commit`, `tup_returned`)
for the database do not grow.
```
