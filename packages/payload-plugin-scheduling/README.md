# Scheduled publishing for Payload CMS

`@focus-reactive/payload-plugin-scheduling`

Set a future publish date on a draft in Payload CMS v3, and a cron publishes it with the rights of the user who scheduled it.
The plugin turns on Payload's built-in `schedulePublish` on the collections and globals you list, runs the jobs in their own queue, and checks the scheduler's update right again when each job runs.

Setting up with an AI agent? Give it [this prompt](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-scheduling/AI_SETUP.md).

## Features

- Adds the "Schedule Publish" date picker to the admin sidebar of every configured collection and global, through `versions.drafts.schedulePublish: true`.
- Keeps your other draft options, such as `autosave`, when it merges that setting into `versions.drafts`.
- Routes scheduled publish jobs to their own queue, `scheduled-publish` by default.
- Adds `GET /api/scheduled-publish/run` for your cron, protected by a Bearer secret that is compared in constant time.
  A session cookie is not enough, whatever the user's role.
- Creates a scheduled publish only for a user of the admin collection who may update the document, and checks that right again when the job runs.
- Lets only users who may update a document cancel its pending schedules.
- Reuses Payload's own `schedulePublish` task and adds no fields, so there is no database migration.

## Requirements

- Payload `^3.90.0`, and every `@payloadcms/*` package at 3.90 or later.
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

The plugin sets `versions.drafts.schedulePublish: true` on every configured collection and global, which shows the "Schedule Publish" date picker in the admin sidebar.

### 4. Set up a cron

Call `GET /api/scheduled-publish/run` at least as often as your finest scheduling granularity.
The endpoint runs all due jobs in the queue and returns `{ "ok": true }`.

#### Vercel

```json
{
  "crons": [
    {
      "path": "/api/scheduled-publish/run",
      "schedule": "* * * * *"
    }
  ]
}
```

Vercel sends `CRON_SECRET` as `Authorization: Bearer $CRON_SECRET` when it triggers a cron.
Set `CRON_SECRET` in the Vercel project settings and pass it to the plugin's `secret` option.

#### External cron or curl

```bash
curl -X GET https://your-cms.com/api/scheduled-publish/run \
  -H "Authorization: Bearer YOUR_SECRET"
```

## How is it different from Payload's built-in scheduled publish?

The plugin uses Payload's built-in `schedulePublish` task and does not publish anything itself.
It adds the setup and the access checks around that task:

- One option turns the date picker on for a list of collections and globals, and merges into the drafts config each one already has.
- Scheduled publish jobs go to a separate queue, so the cron runs only them.
- The cron endpoint needs a Bearer secret, and a session cookie does not open it.
- A job runs with the rights of the user who scheduled it.
  If that user was deleted, lost admin access or lost the update right, the job fails and the document stays as it was.
- Cancelling a pending schedule needs the update right on its document.

## How it works

```
Editor sets "Schedule Publish" date in Payload Admin
              ↓
Payload creates a schedulePublish job that names the editor
              ↓
The plugin checks the editor may update the document, and routes the job to the "scheduled-publish" queue
              ↓
Cron calls GET /api/scheduled-publish/run with the secret
              ↓
For each due job, the plugin checks again that the editor may use the admin and update the document
              ↓
Payload publishes the document as the editor
```

The plugin hooks into Payload's own `schedulePublish` task; it does not implement its own publish logic.
It leaves `jobs.runHooks` as your config sets it.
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

## Access

- `GET /api/scheduled-publish/run` needs `Authorization: Bearer <secret>`; the secret is compared in constant time.
  A session cookie is not enough, whatever the user's role.
  Without a secret the endpoint is not registered and the server logs a warning.
- A scheduled publish is created only for a user of the admin collection who may update the document or global.
  A job without a user, or with a user of another auth collection, is refused.
- When the job runs, the plugin loads that user again and checks that they may still use the admin and still may update the document.
  If the user was deleted, lost admin access or lost the update right, the job fails and the document stays as it was.
- Cancelling a pending scheduled publish needs the update right on its document.
- Creating jobs over REST stays closed, as Payload's default jobs access has it.

The endpoint answers:

| Status | When                                  |
| ------ | ------------------------------------- |
| `200`  | `{ "ok": true }`, due jobs were run   |
| `401`  | missing or wrong secret               |
| `500`  | the jobs runner threw                 |

## Versioning and drafts behaviour

- If the collection has no `versions` config, the plugin adds `{ drafts: { schedulePublish: true } }`.
- If `versions` is `true` or has `drafts: true`, the plugin replaces `drafts` with `{ schedulePublish: true }`.
- If `versions.drafts` is an object, the plugin merges `schedulePublish: true` into it and keeps other draft options such as `autosave`.

## Migrating from 1.x

2.0 moves the plugin onto [`@focus-reactive/payload-plugin-guard`](../payload-plugin-guard/README.md); [Upgrading to the guard](../../docs/upgrading-to-guard.md) explains the model all the plugins share, with a complete example.
Every access rule is now written by hand in your project's `src/access.policy.ts`, and nothing is open by default.
An entry you leave out stops the boot, and a capability you do not grant is refused for everyone.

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

## Exports reference

| Import path                                 | Exports                                                        |
| ------------------------------------------- | -------------------------------------------------------------- |
| `@focus-reactive/payload-plugin-scheduling` | `schedulePublicationPlugin`, `SchedulePublicationPluginConfig` |

## FAQ

### How do I schedule a post to publish later in Payload CMS?

Add the plugin with the collection slug in `collections`, and call `GET /api/scheduled-publish/run` from a cron.
Editors then pick a date in the "Schedule Publish" date picker of a draft, and the next cron run after that date publishes it.

### How often should the cron call the run endpoint?

At least as often as your finest scheduling granularity, for example every minute with `* * * * *`.
Set `schedulePublish.timeIntervals` so the date picker offers the same steps as your cron.

### Can I run scheduled publishing on Vercel?

Yes.
Add a `crons` entry for `/api/scheduled-publish/run` to `vercel.json`, set `CRON_SECRET` in the Vercel project settings and pass it to `secret`.
Vercel sends it as `Authorization: Bearer $CRON_SECRET`.

### What happens if the editor who scheduled a publish loses access?

The job fails when it runs, and the document stays as it was.
The plugin loads the user again before each run and checks that they may still use the admin and update the document.

### Why do all my jobs fail after they run on Payload 3.90?

`jobs.runHooks` is on.
On Payload 3.90 the job's log entry then fails validation after the handler has run, so keep `jobs.runHooks` off; the plugin no longer turns it on.

### Does the plugin need a database migration?

No.
It adds no fields and reuses Payload's own `schedulePublish` task and jobs collection.
