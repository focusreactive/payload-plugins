# Audit log for Payload CMS

`@focus-reactive/payload-plugin-audit-log`

[audit log demo](https://github.com/user-attachments/assets/3f02ec0e-cfbd-4a9f-8bc5-94e291e9f63b)

An append-only audit log for Payload CMS 3.
It records who changed which document or global and when, sign-ins and failed sign-ins, and changes made with API keys or by AI agents over MCP.
You can export it as CSV or NDJSON.
A change records the paths of the fields that changed, not their values.
[What an event stores](#what-an-event-stores) lists everything else it keeps.

Setting up with an AI agent? Give it [this prompt](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-audit-log/AI_SETUP.md).

![Audit log list with action and actor pills and export buttons](https://raw.githubusercontent.com/focusreactive/payload-plugins/main/packages/payload-plugin-audit-log/docs/list.png)

| Filter by actor, action or target | Changed field paths, IP and User-Agent |
| --- | --- |
| ![Audit log filtered by actor](https://raw.githubusercontent.com/focusreactive/payload-plugins/main/packages/payload-plugin-audit-log/docs/filter.png) | ![Changes, IP and User-Agent of one event](https://raw.githubusercontent.com/focusreactive/payload-plugins/main/packages/payload-plugin-audit-log/docs/event.png) |

## Features

- **Document and global changes.** Create, update, autosave, trash, delete, publish, unpublish and version restore each write an event with the changed field paths.
- **Auth events.** The plugin records sign-ins, sign-outs, failed sign-ins and password resets.
  A failed sign-in stores a keyed hash of the typed identifier, never the text.
- **Actors.** Each event names a user, an API key, an MCP agent, the system or an anonymous caller, and the channel: `admin`, `rest`, `graphql`, `mcp` or `local`.
- **Append-only.** Nobody can create, edit or delete events over REST, GraphQL, the admin panel or the Local API.
  Only the plugin writes them.
- **Export.** CSV and NDJSON from the admin list or `GET /api/audit-log/export`, limited to the events the caller may read.
- **Retention.** `retention.days` registers a daily job that deletes older events.
- **Custom events.** `logAuditEvent` writes your own events, such as an SSO login, and `withAuditActor` names the actor of scripts.

## Requirements

- `payload` and `@payloadcms/ui` 3.90+, `react` 19, Node 22.22 or later.
- [`@focus-reactive/payload-plugin-guard`](../payload-plugin-guard/README.md), with the config wrapped in `withAccessPolicy`.
- Databases: Postgres, SQLite, MongoDB.

## Quick start

```bash
pnpm add @focus-reactive/payload-plugin-audit-log @focus-reactive/payload-plugin-guard
```

```ts
// src/access.policy.ts
import { defineAccessPolicy, gate, nobody } from "@focus-reactive/payload-plugin-guard";

const isAdmin = gate(({ req }) => req.user?.collection === "users" && req.user.roles?.includes("admin"));

export const accessPolicy = defineAccessPolicy({
  collections: {
    // ...an entry for every collection of the project
    "audit-events": { create: nobody, read: isAdmin, update: nobody, delete: nobody },
  },
  plugins: {
    "audit-log": { export: isAdmin },
  },
});
```

```ts
// payload.config.ts
import { withAccessPolicy } from "@focus-reactive/payload-plugin-guard";
import { auditLogPlugin } from "@focus-reactive/payload-plugin-audit-log";
import { buildConfig } from "payload";
import { accessPolicy } from "./access.policy";

export default withAccessPolicy(
  accessPolicy,
  buildConfig({
    plugins: [auditLogPlugin({ access: accessPolicy.plugins["audit-log"], retention: { days: 365 } })],
  })
);
```

- On Postgres / SQLite run `payload migrate:create` and `payload migrate` after installing and after upgrades that change select options.
- Run `payload generate:importmap` for the export buttons.
- Place the plugin after plugins that add collections or globals.
  It audits the API keys of `@payloadcms/plugin-mcp` wherever it is placed.
- With `retention`, Payload adds its jobs collection and the `payload-jobs-stats` global, so the policy also needs `"payload-jobs": "payload-default"` and `globals: { "payload-jobs-stats": { read: nobody, update: nobody } }`.

## Events

| Action | When |
| --- | --- |
| `doc.create` | A document is created or duplicated |
| `doc.update` | A document is changed, autosaved, moved to trash or restored from trash |
| `doc.delete` | A document is deleted permanently |
| `doc.publish` / `doc.unpublish` | A document's status changes to / from `published` |
| `doc.restore` | A version is restored |
| `global.update` / `global.publish` / `global.unpublish` | A global is changed, autosaved, published or unpublished |
| `auth.login` / `auth.logout` | Login or logout through Payload |
| `auth.login_failed` | Failed REST or GraphQL login (`metadata.reason`: `invalid_credentials` or `locked`) |
| `auth.password_reset_requested` / `auth.password_reset` | Forgot-password and reset-password |
| `audit.export` / `audit.retention_purge` | The log was exported or purged |

- Only Payload operations and hooks are recorded.
  Raw `payload.db` calls and SQL get no events; seeds and migrations get none of their own.
  Local API calls without a user are recorded with the `system` actor.
- Role changes and API key changes are plain `doc.update` / `doc.create` / `doc.delete` events of the user or key collection.
- An autosave is a `doc.update` or `global.update` event with `metadata.autosave: true`.
  Filter on it to hide autosaves from a review.
- `changes` lists changed field paths.
  Array and block rows are matched by id: an edited row gives `items.2.title`, an added row `items.2`, a removed or reordered row `items`.
  JSON and rich text fields are reported by their own path.
- When the changed paths cannot be worked out, the event is still recorded, with `changes: ["…"]`, and the cause is logged.
- `target.locale` is a locale code from the project's `localization` config, or `all` for an operation on all locales.
  A request that names any other locale is recorded without one.
- Event fields: `occurredAt`, `action`, `status`, `actor`, `onBehalfOf`, `agent`, `via`, `target` (`kind`, `slug`, `docId`, `label`, `locale`), `changes`, `overrideAccess`, `requestId`, `ip`, `userAgent`, `metadata`.
- `via` is `admin` for a REST request of a user of the admin user collection signed in with the admin panel's session cookie.
  It is `rest` for any other REST request, such as one with an API key, a token in the `Authorization` header, a user of another auth collection or no user.
  It is `graphql`, `mcp` or `local` for the other channels.
  It never depends on a header that a caller can set without signing in, such as `Referer`.

### Failed logins

- The identifier that was typed (email or username) is never stored, because people type passwords into it by mistake.
  `metadata.identifierHash` is a keyed hash of it, so you can group repeated attempts against one account without keeping the text.
  The hash is HMAC-SHA256 with the Payload secret, of the trimmed and lowercased identifier.
  The actor is `anonymous`, without a label.
- At most 30 failed logins a minute are recorded per server process.
  20 of the 30 go to the first attempts that arrive.
  The other 10 are kept for identifiers that failed at least 3 times in the same minute.
  So while a flood of different identifiers fills the first 20, attempts on one account are recorded from its third attempt in that minute, up to 10 a minute for all such accounts together.
  One or two attempts a minute on an account are not recorded during such a flood, only counted.
  Payload's own lockout (`maxLoginAttempts` in the collection's `auth` config) is what limits repeated attempts on one account.
  The first one recorded after a pause carries `metadata.notRecordedBefore` with the number that were left out.
- GraphQL login mutations are recorded whether they are sent under their own name or an alias, with the identifier inline or as a variable.

## What an event stores

The plugin stores the paths of changed fields, not their values.
It stores these values:

- `target.label`: the document's `useAsTitle` field at the time of the event.
- `actor.label` and `onBehalfOf.label`: the user's email, name or username, or the label passed to `withAuditActor` / `logAuditEvent`.
- `ip` and `userAgent` from the request headers, unless `recordIpAndUserAgent: false`.
- `metadata` of `audit.export`: the format, the field names used in the export's filter without their values, and the row limit.
- `metadata` of `auth.login_failed`: the reason and the identifier hash described above.
- `metadata` you pass to `logAuditEvent`, as given.

## Actors

- `user`: a signed-in user.
- `api_key`: a request authenticated with a Payload API key.
- `agent`: an MCP request, or code that sets the actor to `agent`.
- `system`: a Local API call without a user.
- `anonymous`: a request without a user.

`withAuditActor` labels every Local API call inside the callback.
`req.context.auditActor` (`CTX_ACTOR`) sets the actor for one request.

```ts
import { withAuditActor } from "@focus-reactive/payload-plugin-audit-log";

await withAuditActor({ type: "system", label: "initial content" }, async () => {
  await payload.create({ collection: "pages", data: { title: "Home" } });
});
```

`logAuditEvent(payload, { action, target, status?, changes?, overrideAccess?, metadata?, actorOverride?, req?, headers? })` writes a custom event, such as an SSO login.
It does nothing when the plugin is not installed or disabled.

## Client IP

By default `ip` is the first entry of `x-forwarded-for`, or `x-real-ip` when that header is missing.
A proxy that appends to `x-forwarded-for` instead of replacing it keeps whatever the client sent as the first entry, so the stored `ip` is then chosen by the client.

Set `clientIp` to the shape of your deployment:

```ts
auditLogPlugin({
  access,
  clientIp: { trustedProxies: 1 },
});
```

- `trustedProxies`: the number of proxies in front of the server that each append the address they saw to the header.
  The plugin takes the entry that many places from the right, so entries added by the client are ignored.
  Without it the first entry is used.
- `header`: a header that only your edge sets, for example `cf-connecting-ip`.
  `trustedProxies` applies to it as well, and `x-real-ip` is not consulted when `header` is set.

Pick the values for your own proxy chain; the plugin cannot tell how many proxies there are.

## Options

| Option | Default | Meaning |
| --- | --- | --- |
| `access` | required | `{ export }`: the gate from your access policy, `accessPolicy.plugins["audit-log"]` |
| `enabled` | `true` | `false` adds nothing to the config |
| `slug` | `"audit-events"` | Slug of the log collection |
| `adminGroup` | `"Settings"` | Admin nav group of the log: a string, a `{ [locale]: label }` record, or `false` to leave it out of the nav |
| `excludeCollections` | `[]` | Collections not to log; the log itself is always excluded |
| `excludeGlobals` | `[]` | Globals not to log |
| `retention` | not set | `{ days, queue?, cron? }`: delete events older than `days` (1-36500) |
| `recordIpAndUserAgent` | `true` | Store `ip` and `userAgent` from request headers |
| `clientIp` | `{}` | `{ header?, trustedProxies? }`: which header carries the client address and how many proxies in front of the server append to it, see [Client IP](#client-ip) |
| `maxChangedPaths` | `200` | Maximum entries in `changes`; a longer list ends with `…` |

Invalid `retention.days` or `maxChangedPaths` throws when the config is built.

## Access and capabilities

| What | Decided by |
| --- | --- |
| Reading events (admin list, REST, GraphQL, Local API with `overrideAccess: false`) | the `read` rule of `audit-events` in your policy |
| Exporting | the `export` capability, and then the same `read` rule for each event |
| Creating, updating, deleting events | nobody: the plugin locks these operations, and the guard refuses a policy that grants them |

The plugin owns `audit-events`.
It writes events, and the retention job deletes old ones through the guard.
Nothing else can write or delete them, even with `overrideAccess`.
There is no default read rule.
The policy entry is required, and the guard refuses to boot without it.

## Export

- `GET /api/audit-log/export?format=csv|ndjson`, with the REST `where` filter and `search` (at most 200 characters).
- It answers signed-in users of the admin user collection, through a session or an API key, who hold the `export` capability.
  Anonymous callers get 401; users of another auth collection and users without the capability get 403.
- The file holds only the events the caller may read under the policy's `read` rule.
- **Export CSV** and **Export NDJSON** buttons in the admin list view keep the current filter and search.
  The admin shows them only to users who may export, as reported by `GET /api/audit-log/capabilities`.
- An export holds at most 100,000 rows per request.
  Each export writes an `audit.export` event.
- A collection of your own with the slug `audit-log` would hide the endpoints, so the guard refuses such a config at boot.

## AI agents over MCP

MCP access is off until you grant it in the policy, next to the panel grants:

```ts
plugins: {
  "audit-log": { export: isAdmin, mcp: { export: isAdmin } },
},
```

Over MCP a user never gets more than their panel grant: the `mcp` gate only narrows it, and `mcp: "all"` allows every capability with the panel gates alone.

With `@payloadcms/plugin-mcp` in the project and that grant, the plugin adds two things to its MCP server:

- The `audit-log_queryEvents` tool, capability `export`.
  It lists events newest first, through the same read path as the export, so the `read` rule of the log applies to each event.
  Arguments, all optional: `from` and `to` (ISO dates; the range is at most 31 days and defaults to the last 7), `collection` (the target slug), `userId` (the actor's id), `action` (one of the actions in [Events](#events)), `limit` (1 to 100, default 50) and `cursor` (the `nextCursor` of the previous answer).
  It answers `{ untrustedText, from, to, nextCursor, events }`; `nextCursor` is present when more events match.
  Each event has `id`, `occurredAt`, `action`, `status`, `via`, `actor`, `target` and up to 50 `changes`; it never returns IP addresses, user agents or metadata.
  Labels (`actor.label`, `onBehalfOf.label`, `target.label`) are wrapped in `<untrusted>` tags, because people using the CMS wrote them.
  So is a document id (`actor.docId`, `target.docId`) that is not a number, an ObjectId or a UUID: such an id was typed by somebody.
  The id itself is the text between the tags, except that a tag written inside an id is removed.
  Each query writes an `audit.export` event with `metadata.format: "mcp"`.
- The `audit-log` skill, short instructions for agents.
  The MCP server instructions tell agents to read it with `getSkill` before they use the tool.

Each MCP API key has a switch for `audit-log_queryEvents` and for `getSkill` in **MCP > API Keys**.
Payload turns a new switch on for existing keys, so review the keys after you upgrade.
With database migrations, create a migration after you upgrade: each tool adds a column to `payload-mcp-api-keys`.

The audit plugin must run before `@payloadcms/plugin-mcp` to add the tool, which is the default.
It still audits the MCP API keys, through the MCP plugin's `overrideApiKeyCollection`.
With an `order` above 10 the plugin logs a warning and adds no tool.

## Retention

`retention.days` registers a job that runs daily at 03:00 on queue `default`.
Set `retention.cron` or `retention.queue` to change them.
The job needs a jobs runner: `jobs.autoRun`, or an external call to `payload.jobs.handleSchedules()` and `payload.jobs.run()`.
Without retention, events are kept forever.

## Performance

- Reads (`find`, `findByID`, `findGlobal`, REST GET) are unaffected.
- On Postgres a write takes 0.6-2 ms longer; bulk updates about 1.25 ms per document.
- Two saves read the stored document once more (about 4.5 ms):
  - a publish by id over a draft in an autosave collection;
  - a save by id that is neither a draft save nor a publish while the latest version is a draft.
- Each event takes 0.5-0.6 KB including indexes.
  Autosave adds one event per autosave.
  The admin list count and search box scan the table, so set `retention.days`.

## Limitations

- Writes outside Payload operations, such as raw SQL, `payload.db` or direct database access, are not audited, by design.
- Writing an event never blocks the user's operation: if the write fails, the operation succeeds without an event and the cause is in the server log.
- There is no hash chain, so anyone with database access can change rows.
- Without a transaction, a failed save keeps what it already wrote.
  A change may have no event, or an event may remain for a failed save.
- On MongoDB, the plugin writes events after commit.
  If the process stops in between, the change has no event.
- Agents outside MCP are recorded as agents only if they set the actor.
- Fields cleared by the database (`ON DELETE SET NULL`) are not recorded.
- Failed logins through the Local API are not recorded.
- The failed-login limit counts per server process, so several instances record up to 30 a minute each.
  The repeated-attempt share only tracks the first 10000 identifiers of a minute.
- `ip` and `userAgent` come from client headers; set `clientIp` to match your proxy chain, or `ip` can be written by the client, see [Client IP](#client-ip).
- `job` in `via` is never detected; label task handlers to get it.
- A successful REST login of a user of the admin user collection is `via: "admin"` whichever client sent it, because a login carries no session yet.

## FAQ

### How do I see who changed a document in Payload CMS?

Open Settings, then Audit log, and filter by target, actor or action.
Each `doc.update` event names the actor, the time, the changed field paths, the IP and the User-Agent.

### Does the audit log store old and new field values?

No.
It stores the paths of the changed fields and a few other values.
See [What an event stores](#what-an-event-stores).

### Does it record failed login attempts?

Yes, as `auth.login_failed` with the reason.
It stores a keyed hash of the typed identifier, never the text.
See [Failed logins](#failed-logins).

### Can an admin edit or delete audit events?

Not through Payload, even with `overrideAccess`.
Anyone with direct database access can still change rows, because there is no hash chain.
See [Access and capabilities](#access-and-capabilities) and [Limitations](#limitations).

### Are changes made by AI agents through MCP logged?

Yes, with the actor `agent` and `via: "mcp"`.
The MCP API keys are audited too, and agents can read the log through the [query tool](#ai-agents-over-mcp).
See [Quick start](#quick-start).

### How long are events kept?

Forever, unless you set `retention.days`.
A daily job then deletes older events.
See [Retention](#retention).

## Ideal CMS and more plugins

This plugin is maintained by [FocusReactive](https://focusreactive.com/) in the [payload-plugins repository](https://github.com/focusreactive/payload-plugins), together with other plugins for Payload CMS.
[Ideal CMS](https://focusreactive.com/ideal-cms/) is a Payload CMS starter that comes with most of these plugins set up.
Create a project with `npx create-ideal-cms my-app`.

## License

MIT
