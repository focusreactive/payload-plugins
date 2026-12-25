---
name: payload-plugin-scheduling
description: >
  Use this skill for anything involving the payload-plugin-scheduling Payload CMS plugin.
  Triggers include: installing payload-plugin-scheduling, configuring its options, asking
  what it does, troubleshooting errors, upgrading versions, setting up cron jobs for it,
  and answering questions about its API. If the user mentions "payload-plugin-scheduling",
  "schedule publication", "scheduled publish", "scheduled publishing", or "schedule plugin"
  in any Payload CMS context, always use this skill.
---

# payload-plugin-scheduling

> Adds scheduled publication to Payload CMS v3. Set a future publish date on any draft document and it goes live automatically when a cron hits the run route, with the rights of the user who scheduled it. A cron call with nothing due answers from a cache without starting Payload, so a scale-to-zero database stays asleep.

**Source**: [github.com/focusreactive/payload-plugins](https://github.com/focusreactive/payload-plugins)
**npm**: `@focus-reactive/payload-plugin-scheduling`
**Payload versions**: 3.90 or later

---

## Quick Start

### 1. Installation

```bash
pnpm add @focus-reactive/payload-plugin-scheduling @focus-reactive/payload-plugin-guard
```

**Peer dependencies:** `payload ^3.90.0`, `next ^15.1.0 || ^16.0.0`.
The config must be wrapped in `withAccessPolicy` from `@focus-reactive/payload-plugin-guard`, and the access policy needs `plugins: { "scheduled-publish": {} }` and `"payload-jobs": "payload-default"`.

### 2. Register the plugin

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
        collections: ["pages", "posts"],
        globals: ["site-settings"], // optional
        secret: process.env.CRON_SECRET,
        access: accessPolicy.plugins["scheduled-publish"],
      }),
    ],
  })
);
```

### 3. Add the run route

```ts
// app/(payload)/api/scheduled-publish/run/route.ts
import config from "@payload-config";
import { scheduledPublishRoute } from "@focus-reactive/payload-plugin-scheduling/next";

export const GET = scheduledPublishRoute({ config });
```

It takes precedence over Payload's `api/[...slug]` catch-all. It checks the bearer secret before Payload starts (`404` without a configured secret, `401` for a wrong one), and answers `{ "ok": true }` from a cached "next due" time without starting Payload when nothing is due. On a cache miss Payload starts only to read and cache the next due time; the queue runs only when a schedule is due, or when that lookup failed or took over three seconds. Adding or cancelling a schedule in a Next.js request clears that cache about five seconds after the response (`after()` keeps the function alive meanwhile), so a schedule due within those seconds can run one cron step later. This needs a host with `waitUntil` support and a function `maxDuration` of at least the request time plus about five seconds (Vercel without Fluid compute defaults to 10 seconds); otherwise set a small `cacheLifetimeSeconds`. A schedule queued from a script outside a request is picked up within `cacheLifetimeSeconds` (one day by default) plus one cron step. With a custom `routes.api` or `basePath`, put the route file at the matching path.

Without this file the plugin's own endpoint answers the cron, and every call starts Payload and wakes the database.

### 4. Set up a cron

The cron step is the delay you accept for a publish. With the route file an idle call costs no database time, so any step is cheap. Match `schedulePublish.timeIntervals` to the step.

#### Vercel (`vercel.json`)

Vercel Schedules (Beta) can run the route as a private function: no public URL, no secret. Replace the `GET` handler of the route file:

```ts
// app/(payload)/api/scheduled-publish/run/route.ts
import config from "@payload-config";
import { runScheduledPublish } from "@focus-reactive/payload-plugin-scheduling/next";

export const POST = async () => {
  await runScheduledPublish({ config });
  return Response.json({ ok: true });
};
```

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

`function` is the path in the build output, not the source file. `runScheduledPublish` checks no secret: the `schedule/v1beta` trigger is what keeps the route closed, so on any other host use `scheduledPublishRoute`. Hobby runs a schedule at most every 15 minutes, Pro every minute. New schedules stay off in preview deployments until enabled.

To keep the secret on Vercel, leave only the `GET` handler, remove the `functions` entry and use `"path": "/api/scheduled-publish/run", "requestMethod": "GET"` instead of `function`; Vercel sends `CRON_SECRET` as `Authorization: Bearer $CRON_SECRET`.

#### External cron / curl

```bash
curl -X GET https://your-cms.com/api/scheduled-publish/run \
  -H "Authorization: Bearer YOUR_SECRET"
```

#### node-cron

```ts
import cron from "node-cron";

cron.schedule("*/5 * * * *", async () => {
  await fetch("http://localhost:3000/api/scheduled-publish/run", {
    headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` },
  });
});
```

---

## Configuration Reference

| Option        | Type       | Required | Default               | Description                                        |
| ------------- | ---------- | -------- | --------------------- | -------------------------------------------------- |
| `collections` | `string[]` | No       | `[]`                  | Collection slugs to enable scheduled publishing on |
| `globals`     | `string[]` | No       | `[]`                  | Global slugs to enable scheduled publishing on     |
| `queue`       | `string`   | No       | `"scheduled-publish"` | Queue name for isolating scheduled publish jobs    |
| `secret`      | `string \| undefined` | **Yes** | none        | Bearer token for the run endpoint; empty means the endpoint is not registered |
| `access`      | policy entry | **Yes** | none                | `accessPolicy.plugins["scheduled-publish"]`        |
| `schedulePublish` | `SchedulePublish` | No | `true`             | Date picker options; set `timeIntervals` to the cron step |
| `cacheLifetimeSeconds` | `number` | No | `86400`              | How long the run route trusts its cached next due time; a positive whole number |

---

## What the Plugin Adds

1. **`versions.drafts.schedulePublish: true`** - injected into every configured collection and global, enabling the "Schedule Publish" date picker in the admin sidebar.
2. **Job queue routing** - all `schedulePublish` jobs are routed to the `"scheduled-publish"` queue when Payload queues them; the plugin does not turn on `jobs.runHooks`, which fails every job on Payload 3.90.
3. **`GET /api/scheduled-publish/run` endpoint** - processes all due jobs in the queue. Requires `Authorization: Bearer <secret>`. The route file from `@focus-reactive/payload-plugin-scheduling/next` answers the same path and skips Payload and the database while nothing is due.
4. **Scheduler checks** - a job is accepted only for an admin user who may update the document, and runs only if that user still may use the admin and update it. Cancelling a pending schedule needs the same update right.

---

## Pitfalls

- **`secret` must be passed** - when it is empty the run endpoint is not registered and the server logs a warning. Only a private function that calls `runScheduledPublish` works without it. Store it in an environment variable, never in client-side code.
- **Jobs created by code need a `user`** - a `schedulePublish` job without a user who may update the document is refused.
- **No CSS, no import map step** - unlike some other plugins, this one adds no UI components that need stylesheet imports or import map regeneration.
- **No migration needed** - the plugin adds no new collections or tables; it only modifies collection/global config and registers a job queue + endpoint.
- **`collections`/`globals` slugs must match exactly** - the plugin logs a warning for unknown slugs at startup.
- **Cron frequency = scheduling precision** - if you call the endpoint every 5 minutes, documents can only go live on 5-minute boundaries. Vercel Schedules may start a run up to 15 minutes late on Hobby and one minute late on Pro.
- **No route file = a woken database on every call** - on a scale-to-zero database (Neon) an hourly cron costs about $7 and a per-minute cron about $76 per site a month without the route file, because each call starts Payload and connects before the secret is checked.
- **Self-hosted `next start`** - cache invalidation lives in memory, so after a restart or on another instance the route may serve an old next due time for up to `cacheLifetimeSeconds` plus one cron step; use a shared `cacheHandler` or a shorter lifetime.
- **Scripts that queue schedules, hosts without `waitUntil`** - where clearing cannot be deferred the cache is not cleared; the server logs a warning with the reason and the schedule is picked up within `cacheLifetimeSeconds` plus one cron step.
- **`queue` option** - change only if there is a naming conflict with other Payload job queues in your project.

---

## Further Reading

- Working examples → `./examples.md`
