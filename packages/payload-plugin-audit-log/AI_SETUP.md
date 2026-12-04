# AI integration prompt for @focus-reactive/payload-plugin-audit-log

Paste this prompt into your AI coding agent, such as Claude Code, Cursor or Codex, to add the plugin to an existing Payload project.

```
I want to add an audit log to my Payload CMS v3 project using
@focus-reactive/payload-plugin-audit-log. Follow these steps in order, and stop to ask me where a step says so.

## Rules you must follow

- Never write an access rule that admits every logged-in user: no `Boolean(req.user)`, no `() => true`,
  no `({ req }) => !!req.user`. A rule names a role, or it is `nobody`.
- Do not invent roles. Ask me which roles may read the log and which may export it.
- Write every policy entry by hand in `src/access.policy.ts`, and grant each capability and each
  collection right explicitly to the roles I name. Nothing is open by default.
- When the boot or a request fails, fix the cause or ask me. Never use `anyone`, a looser gate,
  `overrideAccess` or a removed or disabled check to make an error go away.
- Do not add `overrideAccess: true` anywhere, and do not add `access` to the plugin's collection.

## How it works

The plugin adds an append-only collection "audit-events" (admin group "Settings") that records document
and global changes (create, update, autosave, delete, publish, unpublish, version restore), sign-ins,
sign-outs, failed sign-ins and password resets. Each event stores the actor (user, API key, MCP agent,
system, anonymous), the target, the paths of changed fields, IP and User-Agent. Nobody can create, edit or
delete events over REST, GraphQL, the admin panel or the Local API; only the plugin writes them.
Who may read events is the `read` rule of "audit-events" in the project's access policy.
The plugin declares one capability that the project grants in the same policy:
- `export`: download the events the caller may read as CSV or NDJSON (GET /api/audit-log/export).

## Step 1: install

pnpm add @focus-reactive/payload-plugin-audit-log @focus-reactive/payload-plugin-guard

Check that `payload` and `@payloadcms/ui` are 3.90 or later; if they are not, upgrade them first.
React 19 is required. Postgres, SQLite and MongoDB are supported.

## Step 2: ask me about roles

Look at the auth collection named in `admin.user` and the roles it has. Ask me:
"Which roles may read the audit log?" and "Which roles may export it?"
Wait for my answers. Write each answer as a gate or filter in the policy file in step 3.
A role that may export must also be able to read: an export holds only the events its caller may read.

## Step 3: the access policy file

Open `src/access.policy.ts`, or create it if the project has none, following the guard README
(`defineAccessPolicy`, `gate`, `filter`, `nobody`, checked with `satisfies AccessPolicy<Config>`).
If you create it, every collection and global of the config needs an entry: move each existing
`access` of the project into the file, and ask me for every rule you cannot read from the code.
Add these entries for this plugin:

collections: {
  'audit-events': { create: nobody, read: <the rule from my first answer>, update: nobody, delete: nobody },
},
plugins: {
  'audit-log': { export: <the gate from my second answer> },
},

Only if I want old events deleted (retention, step 4): Payload then adds its jobs collection and a
global for scheduled jobs, so also add
  collections: { 'payload-jobs': 'payload-default' }
  globals: { 'payload-jobs-stats': { read: nobody, update: nobody } }

## Step 4: register the plugin and wrap the config

// payload.config.ts
import { buildConfig } from 'payload'
import { withAccessPolicy } from '@focus-reactive/payload-plugin-guard'
import { auditLogPlugin } from '@focus-reactive/payload-plugin-audit-log'
import { accessPolicy } from './access.policy'

export default withAccessPolicy(
  accessPolicy,
  buildConfig({
    // ...the existing config
    plugins: [
      // after any plugin that creates collections or globals
      auditLogPlugin({
        access: accessPolicy.plugins['audit-log'],
        retention: { days: 365 }, // optional, default: keep forever
      }),
    ],
  })
)

With @payloadcms/plugin-mcp (order: 10), give the audit plugin a higher order so MCP keys and agents
are audited: Object.assign(auditLogPlugin({ ... }), { order: 11 })

Run `payload generate:importmap`, then start the app.
A missing or wrong policy entry stops the boot with a list of what to fix.
Fix each item; never loosen a rule to make an error go away.
Postgres / SQLite with migrations: run `payload migrate:create add_audit_log && payload migrate`.
With retention, make sure jobs run (jobs.autoRun, or a cron calling payload.jobs.run()).

Scripts and agents: wrap Local API calls to name the actor, otherwise they are logged as "system":
  import { withAuditActor } from '@focus-reactive/payload-plugin-audit-log'
  await withAuditActor({ type: 'system', label: 'nightly import' }, () => payload.update({ ... }))

## Step 5: verify, and show me the output

With the app running, send each request and show me the status code.
Every one of them must be refused. If one succeeds, the policy is wrong: stop and tell me.

1. Anonymous export, expect 401:
   curl -i 'http://localhost:3000/api/audit-log/export?format=csv'
2. The same request with the session cookie of a user whose role may not export, expect 403.
3. Anonymous read of the log, expect 403:
   curl -i http://localhost:3000/api/audit-events
4. A read of the log with the session cookie of a user whose role may not read it, expect 403.
5. A write to the log with an admin's session cookie, expect 403:
   curl -i -X POST http://localhost:3000/api/audit-events -H 'Content-Type: application/json' -d '{}'

Then edit and publish a document, sign in with a wrong password, open Settings → Audit log as a user who
may read it, and press Export CSV as a user who may export. Custom events (for example SSO logins): see
logAuditEvent in the plugin README.
```
