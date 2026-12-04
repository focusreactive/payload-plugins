# @focus-reactive/payload-plugin-scheduling

Scheduled publication plugin for [Payload CMS](https://payloadcms.com/) v3.
Set a future publish date on any draft document and it goes live automatically, with no manual publishing.

The plugin enables Payload's built-in `schedulePublish` drafts feature on selected collections and globals, routes the resulting jobs through an isolated queue, and gives your cron a Bearer-token-protected route that runs the queue.
The route remembers when the next schedule is due, so a cron call with nothing due answers without starting Payload or touching the database, and a database that scales to zero stays asleep.
A scheduled publish runs with the rights of the user who scheduled it, checked again when it runs.

The plugin is built on [`@focus-reactive/payload-plugin-guard`](../payload-plugin-guard/README.md).

**Requirements:** Payload `^3.90.0`, Next.js `^15.1.0` or `^16.0.0` (for `after()`), `@focus-reactive/payload-plugin-guard`, and a config wrapped in `withAccessPolicy`.

---

## AI Integration Prompt

> Copy and paste this prompt into your AI assistant (Cursor, Claude, etc.) to integrate the plugin into an existing Payload project.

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
`GET /api/scheduled-publish/run` with `Authorization: Bearer <CRON_SECRET>` (on Vercel, a `crons` entry
in `vercel.json`; Vercel sends `CRON_SECRET` itself; every minute needs the Pro plan, Hobby runs crons
once a day). Set `schedulePublish: { timeIntervals: <the cron step in minutes> }` on the plugin so the
date picker only offers times the cron reaches.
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

---

## How it works

```
Editor sets or cancels a "Schedule Publish" date in Payload Admin
              ↓
Payload creates (or deletes) a schedulePublish job that names the editor
              ↓
The plugin checks the editor may update the document, routes the job to the "scheduled-publish" queue,
and clears the cached time of the next due schedule
              ↓
Cron calls GET /api/scheduled-publish/run with the secret
              ↓
The route checks the secret, then reads the cached next due time
  ├─ cached, nothing due yet → { "ok": true }, Payload is not started, the database is not touched
  ├─ not cached → Payload starts and reads the next due time, which is cached
  │    └─ nothing due yet → { "ok": true }, the queue does not run
  └─ due, or the lookup failed or timed out → Payload runs the due jobs of the queue
              ↓
For each due job, the plugin checks again that the editor may use the admin and update the document
              ↓
Payload publishes the document as the editor
```

The plugin hooks into Payload's own `schedulePublish` task; it does not implement its own publish logic.
It leaves `jobs.runHooks` as your config sets it.
Keep it off on Payload 3.90: with it on, Payload fails every job of the app after its handler has run, because the job's log entry does not pass validation.

---

## Setup

### 1. Install

```bash
pnpm add @focus-reactive/payload-plugin-scheduling @focus-reactive/payload-plugin-guard
```

**Peer dependencies:** `payload ^3.90.0`, `next ^15.1.0 || ^16.0.0`

### 2. Add the policy entries

The plugin declares no capabilities, but the guard needs an entry for it.
Who may publish a document is the `update` rule of its collection or global.

```ts
// src/access.policy.ts
export const accessPolicy = defineAccessPolicy({
  collections: {
    // ...your collections
    "payload-jobs": "payload-default",
  },
  globals: {
    // ...your globals
  },
  jobs: { run: isAdmin, queue: isAdmin, cancel: isAdmin },
  plugins: {
    "scheduled-publish": {},
  },
}) satisfies AccessPolicy<Config>;
```

`jobs.run` decides who may run Payload's own `/api/payload-jobs/run`; keep it to admins.
Every scheduled publish is checked against its scheduler whichever way the queue runs.

### 3. Register the plugin and wrap the config

```ts
// payload.config.ts
import { buildConfig } from "payload";
import { withAccessPolicy } from "@focus-reactive/payload-plugin-guard";
import { schedulePublicationPlugin } from "@focus-reactive/payload-plugin-scheduling";

import { accessPolicy } from "./access.policy";

export default withAccessPolicy(
  accessPolicy,
  buildConfig({
    plugins: [
      schedulePublicationPlugin({
        collections: ["pages"],
        secret: process.env.CRON_SECRET,
        access: accessPolicy.plugins["scheduled-publish"],
      }),
    ],
  })
);
```

The plugin injects into every configured collection and global `versions.drafts.schedulePublish: true`, which enables the "Schedule Publish" date picker in the admin sidebar.

### 4. Add the run route

Create a route file in the `(payload)` route group, next to Payload's `api/[...slug]/route.ts`.
Next.js prefers it over Payload's catch-all, so it answers `GET /api/scheduled-publish/run`.
With a custom `routes.api` or a Next.js `basePath`, put the file at the matching path, so it answers the URL your cron calls:

```ts
// app/(payload)/api/scheduled-publish/run/route.ts
import config from "@payload-config";
import { scheduledPublishRoute } from "@focus-reactive/payload-plugin-scheduling/next";

export const GET = scheduledPublishRoute({ config });
```

The route reads the secret, the queue and the cache lifetime from the plugin's options. On each call it:

1. Answers `404` when the plugin has no secret and `401` for a missing or wrong `Authorization: Bearer <secret>`, before Payload starts.
2. Reads the cached time of the next due schedule. When it is cached and nothing is due yet, it answers `{ "ok": true }` without starting Payload, so the database is not touched.
3. When the time is not cached, it starts Payload, reads the next due time from the jobs and caches it; with nothing due yet it answers `{ "ok": true }` without running the queue.
4. When a schedule is due, or reading the next due time failed or took over three seconds, it runs the due jobs of the queue and answers `{ "ok": true }`.

When a schedule is added or cancelled from the admin, a REST call or a server action, the plugin clears the cached time about five seconds after the response, with `after()`.
The wait lets a cron call that read the database just before the change finish, so the old time it cached is cleared too; the function stays alive for those five seconds.
A schedule due within those five seconds can run one cron step later.
This needs a host that supports `waitUntil` (Vercel and `next start` do) and a function `maxDuration` of at least the request time plus about five seconds; on Vercel without Fluid compute the default is 10 seconds.
On a host without either, set a small `cacheLifetimeSeconds`, which bounds how late a changed schedule can be picked up.
A schedule queued where clearing cannot be deferred, such as a script outside a Next.js request or a host without `waitUntil`, cannot clear the cache; the server logs a warning with the reason, and the route picks the schedule up within the cache lifetime (`cacheLifetimeSeconds`, one day by default) plus one cron step, because when the lifetime ends the cached time is served once more while it refreshes in the background.
Without the route file, the plugin's own endpoint answers the cron as before, and every call starts Payload and opens a database connection.

### 5. Set up a cron

Call `GET /api/scheduled-publish/run` at the step you accept as the delay of a publish: a document goes live at the first cron call after its date.
With the route file an idle call costs no database time, so any step is cheap.
Set `schedulePublish: { timeIntervals: <minutes> }` to the same step, so editors can only pick times the cron reaches.

#### Vercel

```json
{
  "crons": [
    {
      "path": "/api/scheduled-publish/run",
      "schedule": "0 * * * *"
    }
  ]
}
```

Vercel sends `CRON_SECRET` as `Authorization: Bearer $CRON_SECRET` when it triggers a cron.
Set `CRON_SECRET` in the Vercel project settings and pass it to the plugin's `secret` option.
Cron jobs on the Hobby plan run at most once a day; an hourly or per-minute schedule needs the Pro plan.

#### External cron / curl

```bash
curl -X GET https://your-cms.com/api/scheduled-publish/run \
  -H "Authorization: Bearer YOUR_SECRET"
```

#### What a cron costs on a database that scales to zero

A database that suspends when idle, such as Neon, bills for every period it is awake: each wake-up keeps it running for about five minutes.
Without the route file every cron call starts Payload, which connects to the database before the secret is even checked; a call that is refused with `401` wakes it too.
An hourly cron then keeps a 1 CU Neon compute awake for about 64 hours a month (about $7 per site), and a cron every minute never lets it sleep (about $76 per site).
With the route file the database wakes only when a schedule is due, when the cached time expires once per cache lifetime, and when an editor works in the admin anyway.

#### Self-hosted Next.js

On Vercel the cached time lives in the [Data Cache](https://vercel.com/docs/runtime-cache/data-cache), which applies a cleared tag in every region within 300 ms.
`next start` keeps cached values on disk but the record of what was cleared in memory, so after a restart, or on a second instance, the route can serve an old time for up to the cache lifetime plus one cron step.
Run several instances with a shared [`cacheHandler`](https://nextjs.org/docs/app/api-reference/config/next-config-js/incrementalCacheHandlerPath), or set `cacheLifetimeSeconds` to the delay you accept after a restart.

---

## Options

| Option            | Type                              | Required | Default               | Description                                                              |
| ----------------- | --------------------------------- | -------- | --------------------- | ------------------------------------------------------------------------ |
| `access`          | `accessPolicy.plugins["scheduled-publish"]` | **Yes**  | none                  | The plugin's entry from your access policy                               |
| `secret`          | `string \| undefined`             | **Yes**  | none                  | Bearer token for the run endpoint; when empty the endpoint is not added  |
| `collections`     | `string[]`                        | No       | `[]`                  | Collection slugs to enable scheduled publishing on                       |
| `globals`         | `string[]`                        | No       | `[]`                  | Global slugs to enable scheduled publishing on                           |
| `queue`           | `string`                          | No       | `"scheduled-publish"` | Queue name for scheduled publish jobs                                    |
| `schedulePublish` | `SchedulePublish`                 | No       | `true`                | Options for the date picker, such as `timeIntervals` to match your cron  |
| `cacheLifetimeSeconds` | `number`                     | No       | `86400`               | How long the run route trusts its cached next due time; a schedule queued outside a Next.js request is picked up within it plus one cron step; costs one database wake-up per lifetime; a positive whole number |

---

## Access

- `GET /api/scheduled-publish/run` needs `Authorization: Bearer <secret>`; the secret is compared in constant time.
  A session cookie is not enough, whatever the user's role.
  Without a secret the endpoint is not registered and the server logs a warning; the route file then answers `404`.
- The route file checks the secret before Payload starts, so a refused call does not reach the database.
- A scheduled publish is created only for a user of the admin collection who may update the document or global.
  A job without a user, or with a user of another auth collection, is refused.
- When the job runs, the plugin loads that user again and checks that they may still use the admin and still may update the document.
  If the user was deleted, lost admin access or lost the update right, the job fails and the document stays as it was.
- Cancelling a pending scheduled publish needs the update right on its document.
- Creating jobs over REST stays closed, as Payload's default jobs access has it.

The endpoint answers:

| Status | When                                                        |
| ------ | ----------------------------------------------------------- |
| `200`  | `{ "ok": true }`, due jobs were run or nothing was due      |
| `401`  | missing or wrong secret                                     |
| `404`  | the route file is used and the plugin has no secret         |
| `500`  | the jobs runner threw                                       |

---

## Versioning & Drafts Behaviour

- If the collection has no `versions` config, the plugin adds `{ drafts: { schedulePublish: true } }`.
- If `versions` is `true` or has `drafts: true`, the plugin replaces `drafts` with `{ schedulePublish: true }`.
- If `versions.drafts` is an object, the plugin merges `schedulePublish: true` into it and keeps other draft options such as `autosave`.

---

## Migrating from 1.x

2.0 moves the plugin onto [`@focus-reactive/payload-plugin-guard`](../payload-plugin-guard/README.md); [Upgrading to the guard](../../docs/upgrading-to-guard.md) explains the model all the plugins share, with a complete example.
Every access rule is now written by hand in your project's `src/access.policy.ts`, and nothing is open by default: an entry you leave out stops the boot, and a capability you do not grant is refused for everyone.

### What changes

- Payload and every `@payloadcms/*` package 3.90 or later, with the React and Next versions Payload 3.90 requires, Node 22.22 or later, and `@focus-reactive/payload-plugin-guard` installed next to the plugin.
- `access` is a required option; the plugin declares no capabilities, so it is the empty `scheduled-publish` entry of the policy.
- A scheduled publish runs with the rights of the user who scheduled it, checked when it is created and again when it runs.
  Jobs created by code without a `user` are refused; schedule from the admin, or queue the job with a user who may update the document.
- Cancelling a pending schedule needs the update right on its document.
- The plugin no longer turns on `jobs.runHooks`, which made every job of the app fail after it ran.
  Hooks your project added to the jobs collection now run when a job is queued or run only if you set `jobs.runHooks` yourself.
- `secret` may be empty: the run endpoint is then not registered, instead of answering every request with 401.

### Steps

1. Upgrade `payload` and every `@payloadcms/*` package to 3.90 or later, run the server on Node 22.22 or later, and install the guard:
   `pnpm add @focus-reactive/payload-plugin-guard @focus-reactive/payload-plugin-scheduling`.
2. Add the plugin's entries to `src/access.policy.ts`, with gates for your own roles; if the project has no policy file yet, write it first as the [guide](../../docs/upgrading-to-guard.md#steps) describes.

   ```ts
   // src/access.policy.ts, inside defineAccessPolicy({ ... })
   collections: {
     "payload-jobs": "payload-default",
   },
   jobs: { run: isAdmin, queue: isAdmin, cancel: isAdmin },
   plugins: {
     "scheduled-publish": {},
   },
   ```

   - Who may schedule a publish is the `update` rule of the document's collection or global; there is no capability of its own.
   - `jobs.run` decides who may call Payload's own `/api/payload-jobs/run`; keep it to admins.
3. Pass `access: accessPolicy.plugins["scheduled-publish"]` to `schedulePublicationPlugin`, and export the config wrapped: `export default withAccessPolicy(accessPolicy, buildConfig({ ... }))`.
4. Database: no migration; the plugin adds no fields.
5. Re-test: `GET /api/scheduled-publish/run` without the bearer secret answers 401, also with an admin's session cookie; schedule a publish as an editor and check that it runs; remove that editor's update right and check that the next due job fails and leaves the document as it was.

---

## Exports Reference

| Import path                                      | Exports                                                        |
| ------------------------------------------------ | -------------------------------------------------------------- |
| `@focus-reactive/payload-plugin-scheduling`      | `schedulePublicationPlugin`, `SchedulePublicationPluginConfig` |
| `@focus-reactive/payload-plugin-scheduling/next` | `scheduledPublishRoute`                                        |
