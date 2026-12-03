# @focus-reactive/payload-plugin-scheduling

Scheduled publication plugin for [Payload CMS](https://payloadcms.com/) v3.
Set a future publish date on any draft document and it goes live automatically, with no manual publishing.

The plugin enables Payload's built-in `schedulePublish` drafts feature on selected collections and globals, routes the resulting jobs through an isolated queue, and exposes a Bearer-token-protected endpoint that your cron calls to run the queue.
A scheduled publish runs with the rights of the user who scheduled it, checked again when it runs.

The plugin is built on [`@focus-reactive/payload-plugin-guard`](../payload-plugin-guard/README.md).

**Requirements:** Payload `^3.90.0`, `@focus-reactive/payload-plugin-guard`, and a config wrapped in `withAccessPolicy`.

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
Add a cron that calls `GET /api/scheduled-publish/run` with `Authorization: Bearer <CRON_SECRET>`
(on Vercel, a `crons` entry in `vercel.json`; Vercel sends `CRON_SECRET` itself).
Start the app. A missing or wrong policy entry stops the boot with a list of what to fix.
Fix each item; never loosen a rule to make an error go away.

## Step 5: verify, and show me the output

With the app running, send each request and show me the status code.
Every one of them must be refused. If one succeeds, the setup is wrong: stop and tell me.

1. No secret, expect 401:
   curl -i http://localhost:3000/api/scheduled-publish/run
2. A wrong secret, expect 401:
   curl -i http://localhost:3000/api/scheduled-publish/run -H 'Authorization: Bearer wrong'
3. An admin session without the secret, expect 401:
   curl -i http://localhost:3000/api/scheduled-publish/run -H 'Cookie: <admin cookie>'
4. Creating a job over REST as an admin, expect 403:
   curl -i -X POST http://localhost:3000/api/payload-jobs -H 'Content-Type: application/json' -H 'Cookie: <admin cookie>' -d '{}'

Then, as a user who may update a page, schedule a publish one minute ahead, call the endpoint with the
secret after that minute, and check that the page is published.
```

---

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
Keep it off on Payload 3.90: with it on, Payload fails every job of the app after its handler has run, because the job's log entry does not pass validation.

---

## Setup

### 1. Install

```bash
pnpm add @focus-reactive/payload-plugin-scheduling @focus-reactive/payload-plugin-guard
```

**Peer dependencies:** `payload ^3.90.0`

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

### 4. Set up a cron

The endpoint `GET /api/scheduled-publish/run` must be called at least as often as your finest scheduling granularity.
It runs all due jobs in the queue and returns `{ "ok": true }`.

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

#### External cron / curl

```bash
curl -X GET https://your-cms.com/api/scheduled-publish/run \
  -H "Authorization: Bearer YOUR_SECRET"
```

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

---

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

| Import path                                 | Exports                                                        |
| ------------------------------------------- | -------------------------------------------------------------- |
| `@focus-reactive/payload-plugin-scheduling` | `schedulePublicationPlugin`, `SchedulePublicationPluginConfig` |
