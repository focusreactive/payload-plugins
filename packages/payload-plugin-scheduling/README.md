# Scheduled publishing for Payload CMS

`@focus-reactive/payload-plugin-scheduling`

[publish scheduling demo](https://github.com/user-attachments/assets/42efbc3a-6e6f-42cd-a7ad-563b162f86af)

Set a future publish date on a draft in Payload CMS v3, and a cron publishes it with the rights of the user who scheduled it.
The plugin turns on Payload's built-in `schedulePublish` on the collections and globals you list.
It runs the jobs in their own queue and checks the scheduler's update right again when each job runs.
A cron call with nothing due does not start Payload or query the database, so a database that scales to zero, such as Neon, stays asleep.

Setting up with an AI agent? Give it [this prompt](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-scheduling/AI_SETUP.md).

## Features

- Adds the "Schedule Publish" date picker to the admin sidebar of every configured collection and global, through `versions.drafts.schedulePublish: true`.
- Keeps your other draft options, such as `autosave`, when it merges that setting into `versions.drafts`.
- Routes scheduled publish jobs to their own queue, `scheduled-publish` by default.
- Adds `GET /api/scheduled-publish/run` for your cron.
  The endpoint needs a Bearer secret and compares it in constant time.
  A session cookie is not enough, whatever the user's role.
- Ships a Next.js route file for that endpoint, which caches when the next schedule is due.
  A call with nothing due answers without starting Payload or opening a database connection.
- Creates a scheduled publish only for a user of the admin collection who may update the document, and checks that right again when the job runs.
- Lets only users who may update a document cancel its pending schedules.
- Reuses Payload's own `schedulePublish` task and adds no fields, so there is no database migration.

## Requirements

- Payload `^3.90.0`, and every `@payloadcms/*` package at 3.90 or later.
- Next.js `^15.1.0` or `^16.0.0`, because the run route uses `after()`.
- Node 22.22 or later.
- [`@focus-reactive/payload-plugin-guard`](../payload-plugin-guard/README.md), with the config wrapped in `withAccessPolicy`.

## Quick start

### 1. Install

```bash
pnpm add @focus-reactive/payload-plugin-scheduling @focus-reactive/payload-plugin-guard
```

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

`jobs.run` decides who may run Payload's own `/api/payload-jobs/run`.
Keep it to admins.
The plugin checks every scheduled publish against its scheduler, whichever way the queue runs.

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

### 4. Add the run route

Create a route file in the `(payload)` route group, next to Payload's `api/[...slug]/route.ts`.
Next.js prefers it over Payload's catch-all, so it answers `GET /api/scheduled-publish/run`.
With a custom `routes.api` or a Next.js `basePath`, put the file at the matching path, so it answers the URL your cron calls.

```ts
// app/(payload)/api/scheduled-publish/run/route.ts
import config from "@payload-config";
import { scheduledPublishRoute } from "@focus-reactive/payload-plugin-scheduling/next";

export const GET = scheduledPublishRoute({ config });
```

The route reads the secret, the queue and the cache lifetime from the plugin's options.
On each call it does the following.

1. It answers `404` when the plugin has no secret and `401` for a missing or wrong `Authorization: Bearer <secret>`, before Payload starts.
2. It reads the cached time of the next due schedule.
   When that time is cached and nothing is due yet, it answers `{ "ok": true }` without starting Payload, so the database is not touched.
3. When the time is not cached, it starts Payload, reads the next due time from the jobs and caches it.
   With nothing due yet, it answers `{ "ok": true }` without running the queue.
4. When a schedule is due, or reading the next due time failed or took over three seconds, it runs the due jobs of the queue and answers `{ "ok": true }`.

When a schedule is added or cancelled from the admin, a REST call or a server action, the plugin clears the cached time about five seconds after the response, with `after()`.
The wait lets a cron call that read the database just before the change finish, so the old time it cached is cleared too.
The function stays alive for those five seconds.
A schedule due within those five seconds can run one cron step later.
This needs a host that supports `waitUntil`, as Vercel and `next start` do.
It also needs a function `maxDuration` of at least the request time plus about five seconds.
On Vercel without Fluid compute the default is 10 seconds.
On a host without either, set a small `cacheLifetimeSeconds`, which bounds how late a changed schedule can be picked up.

Some schedules cannot clear the cache, for example one queued by a script outside a Next.js request or on a host without `waitUntil`.
The server then logs a warning with the reason.
The route picks the schedule up within the cache lifetime plus one cron step.
The cache lifetime is `cacheLifetimeSeconds`, one day by default.
When it ends, the route serves the cached time once more while it refreshes in the background.

Without the route file, the plugin's own endpoint answers the cron as before, and every call starts Payload and opens a database connection.

### 5. Set up a cron

Call `GET /api/scheduled-publish/run` at the step you accept as the delay of a publish.
A document goes live at the first cron call after its date.
With the route file an idle call costs no database time, so any step is cheap.
Set `schedulePublish: { timeIntervals: <minutes> }` to the same step, so editors can only pick times the cron reaches.

#### Vercel

[Vercel Schedules](https://vercel.com/docs/schedules) (Beta) can run the route as a private function.
It has no public URL and only Vercel's scheduler can call it, so it needs no secret.
In the route file, replace the `GET` handler:

```ts
// app/(payload)/api/scheduled-publish/run/route.ts
import config from "@payload-config";
import { runScheduledPublish } from "@focus-reactive/payload-plugin-scheduling/next";

export const POST = async () => {
  await runScheduledPublish({ config });
  return Response.json({ ok: true });
};
```

In `vercel.json`, the trigger makes the function private, and the schedule names its path in the build output:

```json
{
  "functions": {
    "app/(payload)/api/scheduled-publish/run/route.ts": {
      "experimentalTriggers": [{ "type": "schedule/v1beta" }]
    }
  },
  "schedules": {
    "scheduled-publish": {
      "function": "api/scheduled-publish/run",
      "schedule": "0 * * * *"
    }
  }
}
```

`runScheduledPublish` does steps 2 to 4 above and throws when running the queue fails.
It checks no secret, so without that trigger, or on another host, anyone can call this route.
If the project also runs outside Vercel, keep the `GET` handler for the cron there, and export `scheduledPublishRoute({ config })` as `POST` while `process.env.VERCEL_DEPLOYMENT_ID` is not set.

The plugin's `secret` option may then stay empty on Vercel; the server logs a warning that you can ignore.

To keep the secret on Vercel too, leave only the `GET` handler, remove the `functions` entry and replace `function` with `"path": "/api/scheduled-publish/run", "requestMethod": "GET"`.
Set `CRON_SECRET` in the project settings and pass it to the plugin's `secret` option; Vercel sends it as `Authorization: Bearer $CRON_SECRET`.

A schedule runs at most every 15 minutes on the Hobby plan and every minute on Pro.
Vercel starts each run up to 15 minutes late on Hobby and up to one minute late on Pro.
In preview deployments a new schedule stays off until you enable it.

#### External cron or curl

```bash
curl -X GET https://your-cms.com/api/scheduled-publish/run \
  -H "Authorization: Bearer YOUR_SECRET"
```

#### What a cron costs on a database that scales to zero

A database that suspends when idle, such as Neon, bills for every period it is awake.
Each wake-up keeps it running for about five minutes.
Without the route file every cron call starts Payload, which connects to the database before it checks the secret, so a call refused with `401` wakes it too.
An hourly cron then keeps a 1 CU Neon compute awake for about 64 hours a month, about $7 per site.
A cron every minute never lets it sleep, about $76 per site.
With the route file the database wakes only when a schedule is due, when the cached time expires once per cache lifetime, and when an editor works in the admin anyway.

#### Self-hosted Next.js

On Vercel the cached time lives in the [Data Cache](https://vercel.com/docs/runtime-cache/data-cache), which applies a cleared tag in every region within 300 ms.
`next start` keeps cached values on disk but keeps the record of what was cleared in memory.
After a restart, or on a second instance, the route can serve an old time for up to the cache lifetime plus one cron step.
Run several instances with a shared [`cacheHandler`](https://nextjs.org/docs/app/api-reference/config/next-config-js/incrementalCacheHandlerPath), or set `cacheLifetimeSeconds` to the delay you accept after a restart.

## How is it different from Payload's built-in scheduled publish?

The plugin does not publish anything itself.
Payload's built-in `schedulePublish` task publishes the document.
The plugin adds the setup and the access checks listed in [Features](#features) around that task.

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

The plugin leaves `jobs.runHooks` as your config sets it.
Keep it off on Payload 3.90.
With it on, Payload fails every job of the app after its handler has run, because the job's log entry does not pass validation.

## Options

| Option            | Type                              | Required | Default               | Description                                                              |
| ----------------- | --------------------------------- | -------- | --------------------- | ------------------------------------------------------------------------ |
| `access`          | `accessPolicy.plugins["scheduled-publish"]` | **Yes**  | none                  | The plugin's entry from your access policy                               |
| `secret`          | `string \| undefined`             | **Yes**  | none                  | Bearer token for the run endpoint; when empty the endpoint is not added  |
| `collections`     | `string[]`                        | No       | `[]`                  | Collection slugs to enable scheduled publishing on                       |
| `globals`         | `string[]`                        | No       | `[]`                  | Global slugs to enable scheduled publishing on                           |
| `queue`           | `string`                          | No       | `"scheduled-publish"` | Queue name for scheduled publish jobs                                    |
| `schedulePublish` | `SchedulePublish`                 | No       | `true`                | Options for the date picker, such as `timeIntervals` to match your cron  |
| `cacheLifetimeSeconds` | `number`                     | No       | `86400`               | How long the run route trusts its cached next due time, a positive whole number. A schedule queued outside a Next.js request is picked up within it plus one cron step. Each lifetime costs one database wake-up |

## Access

- `GET /api/scheduled-publish/run` needs `Authorization: Bearer <secret>`.
  The endpoint compares the secret in constant time.
  A session cookie is not enough, whatever the user's role.
  Without a secret the endpoint is not registered and the server logs a warning, and the route file answers `404`.
- The route file checks the secret before Payload starts, so a refused call does not reach the database.
- The plugin creates a scheduled publish only for a user of the admin collection who may update the document or global.
  It refuses a job without a user, or with a user of another auth collection.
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

## Versioning and drafts behaviour

- If the collection has no `versions` config, the plugin adds `{ drafts: { schedulePublish: true } }`.
- If `versions` is `true` or has `drafts: true`, the plugin replaces `drafts` with `{ schedulePublish: true }`.
- If `versions.drafts` is an object, the plugin merges `schedulePublish: true` into it and keeps other draft options such as `autosave`.

## AI agents over MCP

The plugin adds no tool for agents: Payload's collection tools cannot create or cancel a scheduled publish, which stays a step in the admin.
Grant the skill in the policy:

```ts
plugins: { "scheduled-publish": { mcp: {} } },
```

The `scheduled-publish` skill tells agents what they can do: prepare the document as a draft with the collection's update tool, say plainly that they cannot schedule, and send the user to the Schedule Publish control in the sidebar.
It forbids publishing now as a substitute.
The MCP server instructions tell agents to read it with `getSkill`, which has its own switch in **MCP > API Keys**.

## Migrating from 1.x

2.0 moves the plugin onto [`@focus-reactive/payload-plugin-guard`](../payload-plugin-guard/README.md).
[Upgrading to the guard](../../docs/upgrading-to-guard.md) explains the model all the plugins share, with a complete example.
You now write every access rule by hand in your project's `src/access.policy.ts`, and nothing is open by default.
An entry you leave out stops the boot, and a capability you do not grant is refused for everyone.

### What changes

- Payload and every `@payloadcms/*` package 3.90 or later, with the React and Next versions Payload 3.90 requires, Node 22.22 or later, and `@focus-reactive/payload-plugin-guard` installed next to the plugin.
- `access` is a required option.
  The plugin declares no capabilities, so `access` is the empty `scheduled-publish` entry of the policy.
- A scheduled publish runs with the rights of the user who scheduled it, checked when it is created and again when it runs.
  The plugin refuses jobs created by code without a `user`.
  Schedule from the admin, or queue the job with a user who may update the document.
- Cancelling a pending schedule needs the update right on its document.
- The plugin no longer turns on `jobs.runHooks`, which made every job of the app fail after it ran.
  Hooks your project added to the jobs collection now run when a job is queued or run only if you set `jobs.runHooks` yourself.
- `secret` may be empty.
  The run endpoint is then not registered, instead of answering every request with 401.

### Steps

1. Upgrade `payload` and every `@payloadcms/*` package to 3.90 or later, run the server on Node 22.22 or later, and install the guard:
   `pnpm add @focus-reactive/payload-plugin-guard @focus-reactive/payload-plugin-scheduling`.
2. Add the plugin's entries to `src/access.policy.ts`, with gates for your own roles.
   If the project has no policy file yet, write it first as the [guide](../../docs/upgrading-to-guard.md#steps) describes.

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

   - Who may schedule a publish is the `update` rule of the document's collection or global.
     There is no capability of its own.
   - `jobs.run` decides who may call Payload's own `/api/payload-jobs/run`.
     Keep it to admins.
3. Pass `access: accessPolicy.plugins["scheduled-publish"]` to `schedulePublicationPlugin`, and export the config wrapped: `export default withAccessPolicy(accessPolicy, buildConfig({ ... }))`.
4. Database: no migration, because the plugin adds no fields.
5. Re-test.
   `GET /api/scheduled-publish/run` without the Bearer secret answers 401, also with an admin's session cookie.
   Schedule a publish as an editor and check that it runs.
   Remove that editor's update right and check that the next due job fails and leaves the document as it was.

## Exports reference

| Import path                                      | Exports                                                        |
| ------------------------------------------------ | -------------------------------------------------------------- |
| `@focus-reactive/payload-plugin-scheduling`      | `schedulePublicationPlugin`, `SchedulePublicationPluginConfig` |
| `@focus-reactive/payload-plugin-scheduling/next` | `scheduledPublishRoute`, `runScheduledPublish`                 |

## FAQ

### How do I schedule a post to publish later in Payload CMS?

Add the plugin with the collection slug in `collections`, and call `GET /api/scheduled-publish/run` from a cron.
Editors then pick a date in the "Schedule Publish" date picker of a draft, and the next cron run after that date publishes it.

### How often should the cron call the run endpoint?

At the step you accept as the delay of a publish, because a document goes live at the first cron call after its date.
Set `timeIntervals` in `schedulePublish` to the same step so the date picker matches your cron.
See [5. Set up a cron](#5-set-up-a-cron).

### Does the cron keep my Neon database awake?

Not with the run route file.
A call with nothing due answers from a cache without starting Payload, so the database wakes only when a schedule is due.
See [What a cron costs on a database that scales to zero](#what-a-cron-costs-on-a-database-that-scales-to-zero).

### Can I run scheduled publishing on Vercel?

Yes.
Vercel Schedules can run it as a private function, which needs no secret and works on the Hobby plan every 15 minutes.
See [Vercel](#vercel).

### What happens if the editor who scheduled a publish loses access?

The job fails when it runs, and the document stays as it was.
The plugin checks the user's rights again before each run.
See [Access](#access).

### Why do all my jobs fail after they run on Payload 3.90?

Your config turns on `jobs.runHooks`, and on Payload 3.90 the job's log entry then fails validation after the handler has run.
Keep it off.
See [How it works](#how-it-works).

### Does the plugin need a database migration?

No.
It adds no fields and reuses Payload's own `schedulePublish` task.
See [Features](#features).

## Ideal CMS and more plugins

This plugin is maintained by [FocusReactive](https://focusreactive.com/) in the [payload-plugins repository](https://github.com/focusreactive/payload-plugins), together with other plugins for Payload CMS.
[Ideal CMS](https://focusreactive.com/ideal-cms/) is a Payload CMS starter that comes with most of these plugins set up.
Create a project with `npx create-ideal-cms my-app`.
