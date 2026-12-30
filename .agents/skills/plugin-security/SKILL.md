---
name: plugin-security
description: Security rules for every plugin and app in this repo, built on `@focus-reactive/payload-plugin-guard` - principals, the access policy file, capabilities, guarded endpoints, caller versus system, owned collections, server fields, raw HTML, outbound requests, secrets, input caps, README examples, negative tests and allowed exceptions - plus the checklist for migrating a plugin onto the guard. Use when writing, changing or reviewing plugin or app code that touches access, endpoints, the Local API, hooks, admin UI rules, outbound requests or rendering, when migrating a plugin onto the guard, and when reviewing a diff for security.
---

# Plugin security

Every plugin in `packages/` and every app in `apps/` follows these rules.
The guard package (`packages/payload-plugin-guard`, see its README) gives one API for each rule; use it instead of writing the check by hand.
`bun run check-security` enforces the rules marked **[checked]**; the rest are for the author and the reviewer.

## How to use this skill

- Author: read the rules that match what you change, use the named API, and write the tests in rule 16.
- Reviewer: go through the rules one by one against the diff and answer each with "holds", "not touched" or a finding with file and line.
  A finding names the rule number.

## Rules

### 1. Principals: being logged in is never a gate

- Rule: decide on who is calling, never on `Boolean(req.user)`, `!!req.user`, `() => true` or a check that only the user exists.
- Why: the admin user collection holds low-role users and MCP agents, and a project can have other auth collections (customers), so "logged in" admits people the project never meant to.
- Use: `principalOf(req)` gives `anonymous`, `foreign` or `panel` with the channel (`session`, `api-key`, `mcp`); `panelUser` is a floor that is combined with a role gate, never a grant on its own.
- Never tell the public site from other callers by `req.payloadAPI === "local"` or by a missing user: the admin panel renders its pages and answers its server functions through the Local API, with the signed-in user or with none.
  The site's own reads go through `site(payload)` and the policy admits them with `siteRender`, in read rules only and limited to what every visitor may see.
- Reviewer: no new rule admits every user of a collection; `panelUser` appears only inside `and(...)` with a role gate, or on reads that every admin user may do; no rule reads `req.payloadAPI` or the absence of `req.user` to grant access.

### 2. One policy file is the only source of access

- Rule: access for every collection, global, field, job operation and plugin capability lives in the project's `src/access.policy.ts`; no collection, global or field in a plugin or a project defines `access` inline.
- Why: one file a reviewer can read decides who may do what; the boot refuses a config with a gap or a hand-written access function, so nothing is open by omission.
- Use: `defineAccessPolicy({...}) satisfies AccessPolicy<Config>`, applied with `withAccessPolicy(policy, buildConfig(...))`; set up the generated types as the guard README's "Recommended type setup" says; a project that alerts on refusals passes `{ onRefusal }` as the third argument, never a wrapper around plugin endpoints.
- Reviewer: a new collection, global or field with access comes with its policy entry; no `access:` key in plugin collection or field definitions; `"payload-default"` only on Payload-internal collections.

### 3. A plugin declares capabilities; the project grants them

- Rule: a plugin names each thing a user may do with it as a capability and takes `access: accessPolicy.plugins.<name>` as a required option with no default.
- Why: who may act is a project decision; a plugin default would grant it silently.
- Use: `createGuardedPlugin({ name, capabilities: [...], ... })`; the panel endpoint's `capability`; outside an endpoint (admin views, hooks, re-checking a stored grant) `holdsCapability(req, { plugin, capability })`, never a hand-written principal check plus a gate call.
- Reviewer: every state-changing action of the plugin is behind a capability; the capability is checked together with the caller's own Payload right on the target document (rule 5), never instead of it.

### 4. Endpoints come from `guard.endpoint`, at the root, with an explicit kind **[checked: raw-endpoint]**

- Rule: a plugin registers endpoints only with `guard.endpoint({ kind, ... })`; never an endpoint object literal in `endpoints`, and never on a collection or a global.
- Why: a collection-level endpoint can replace Payload's own update or delete route, and a hand-made endpoint skips the principal, channel, capability, content-type, body-size and output checks; the boot census refuses endpoints the guard did not make.
- Use: `kind: "panel"` (capability, `channels` default `["session"]`), `kind: "machine"` (bearer secret, empty secret leaves it unregistered), `kind: "public"` (anyone, no `caller` or `system`); paths are `/<plugin name>/...`; `input` parses and caps the body, and comes before `handler` so the handler gets its type (after it the handler gets `unknown`); `GuardError(status, message)` chooses a public error.
- Project code: a Next route handler is `route({ config, method, kind, ... })` and a `"use server"` action is `action({ config, headers, name, kind, input, ... })`, with the same kinds (a `panel` kind takes a `gate` from the policy file); their handlers get `caller` and `system(reason, slugs)`, in every kind including `public`, and never `payload`.
- Reviewer: each endpoint has the narrowest kind; `public` endpoints return nothing that needs a login; a `machine` secret comes from config, not code.

### 5. `caller` by default, `system` only when the caller's rights cannot do the job **[checked: local-api, payload-db]**

- Rule: read and write as the requesting user with `caller`; use `system(reason)` only for the plugin's own bookkeeping that no user may do directly, and never to return data the caller could not read; never call the Local API on `payload` without `overrideAccess: false`, and never use `payload.db`.
- Why: `caller` applies the policy and hides refused documents as missing; `system` turns access off, so a mistake there is a data leak.
- Use: `caller.find/findByID/findByIDOrNull/create/update/duplicate/delete/count/findGlobal/findGlobalOrNull/updateGlobal/findVersions/findVersionByID/restoreVersion/findGlobalVersions/can` (the `OrNull` reads answer `null` for a missing or refused document, so nobody catches `Forbidden` or `NotFound` by hand); `system(reason)` with the same reads and writes, limited to the plugin's `owns` and `manages` slugs plus reads of its `reads` slugs, results branded until `project(result, fn)`; `system(reason).updatePublishedWithoutDraft(...)` for the one write the Local API cannot express; in hooks, `guard.hook(fn)` gives both; in a job, a plain hook or a helper with only `req`, `guard.system(req, reason)`.
- A slug the plugin only reads (the admin user collection, `payload-jobs`) goes in `reads`, never in `manages` and never into a standalone `system(req, reason, [slug])`.
- Row writes (`insertRow`, `updateRowIf`, `deleteRows`) work only on the plugin's own `system`, on a collection it owns and locks for that operation.
- Reviewer: every `system` call has a reason that says what it does and why the caller's rights are not enough; no `project()` returns more than the caller may see; a document the caller asked for by id was read with `caller` first or checked with `caller.can`.

### 6. Slugs and field names come only from server config

- Rule: a collection or global slug from a request goes through `guard.slug`; a field name never comes from a request.
- Why: a slug or path from input lets a caller point the plugin at a collection or field it was never configured for.
- Use: `guard.slug(input)` (400 for anything not in `manages`); field names from the plugin's options or config.
- Reviewer: no `req.body`, query or route parameter reaches `collection:`, `slug:`, `select`, `where` keys or a field path without that check.

### 7. Plugin-owned data is created by the guard and locked where only the plugin writes

- Rule: a plugin creates its own collections and globals with `guard.collection` and `guard.global`, lists them in `owns`, and locks the operations only the plugin performs.
- Why: an owned collection without a lock is writable over REST and GraphQL by whoever the project's policy admits.
- Use: `guard.collection({ slug, locked: ["create", "update", "delete"], ... })`; the policy must say `nobody` for locked operations and decides who reads.
- Reviewer: no owned collection or global outside `owns`; every operation a user should never do directly is locked; consumer `overrides` cannot set access or endpoints.

### 8. Values the client must not set are server fields or stamps

- Rule: a field that records who or what did something (author, tenant, status set by the plugin) cannot be written by the client.
- Why: a client-written author or tenant is a forgery.
- Use: `guard.serverField(field)` (only `system` writes it), `guard.stamp(fieldName, ({ req }) => value)`, tenant from the user record, never from the body.
- Reviewer: no such field accepts a value from the request.

### 9. Gates and filters are not interchangeable

- Rule: `create`, field access, `admin`, jobs and capabilities take gates (yes or no); `read`, `update`, `delete`, `readVersions`, `unlock` and global access may take filters (a `where`).
- Why: Payload reads any truthy result as allow on `create` and field access, so a `where` there allows everything.
- Use: `gate(...)`, `filter(...)`, `and`, `or`, `not`, `forVersions`, `nobody`, `anyone`; the types refuse a filter where a gate is needed.
- Reviewer: no cast that turns a filter into a gate; `anyone` only on reads meant to be public, with the reason visible.

### 10. A rule shown in the UI has a server check and a direct-request test

- Rule: when the admin UI hides, disables or limits something, the server refuses the same thing for a direct REST, GraphQL and Local API request.
- Why: the UI is a convenience; anyone can send the request without it.
- Use: the capability lookup `GET /api/<plugin>/capabilities` to drive the UI; capability gates and field hooks with `guard.hook` to enforce it.
- Reviewer: each new UI rule has the matching server check and a test that sends the request directly.

### 11. No raw HTML sinks **[checked: raw-html]**

- Rule: no `dangerouslySetInnerHTML`, `innerHTML` or `outerHTML` writes, or `insertAdjacentHTML` with stored or third-party content.
- Why: script in content on the admin origin acts with the editor's session.
- Use: render text as text; `escapeHtml(text)`; for previews of user HTML, a response with `sandboxHeaders()` in a sandboxed iframe.
- Reviewer: every allowed sink renders only escaped or sanitized content, and the allow reason says which.

### 12. Outbound requests only through `safeFetch` **[checked: server-fetch]**

- Rule: server code fetches a URL that is not a constant only with `safeFetch(url, { allowedHosts })`.
- Why: a URL built from content or config can be pointed at internal addresses (server-side request forgery) or follow a redirect there.
- Use: `safeFetch` (host allow-list from config, http and https only, private and loopback addresses refused, the connection pinned to the checked addresses, no redirects, `timeoutMs` default 10 seconds, Node only); a host the project runs on its own network goes in `privateHosts: { hosts, reason }`, never behind a raw `fetch`.
- Reviewer: allowed hosts and `privateHosts` come from config, never from the request; an allowed raw `fetch` says why `safeFetch` cannot be used (for example edge middleware) and what fixes the host.

### 13. No secrets in client props, admin config or responses

- Rule: API keys, tokens, secrets and private config never reach client components, `admin.custom`, client config or a response body.
- Why: everything sent to the admin is readable by every admin user and by anyone who gets the bundle.
- Use: keep secrets in server options and endpoint handlers; send the client only booleans or public ids it needs; `publicUser(user, nameField)` instead of a user document.
- Reviewer: no new prop, `custom` key or response field carries a secret or an email that the reader should not see.

### 14. Every input is capped

- Rule: bodies, arrays, strings and page sizes from input have an upper bound.
- Why: an unbounded list or string is a cheap denial of service and a way to blow up paid API calls.
- Use: `maxBodyBytes` (64 KiB default) on `guard.endpoint`, length and count checks in the `input` parser, a `limit` on every `find`.
- Reviewer: no loop, query or outbound call whose size the caller controls without a cap.

### 15. README examples are safe by default

- Rule: README and AI integration prompt (`AI_SETUP.md`) examples use the safe setup; an example that weakens access is labelled as such.
- Why: projects copy examples verbatim.
- Use: role gates from the policy file, `accessPolicy.plugins.<name>`, never `Boolean(req.user)`, `() => true` or `overrideAccess: true` in examples; the prompt tells the assistant to ask which roles get each capability.
- Reviewer: every changed code block in a README would pass these rules.

### 16. Every endpoint and owned collection has negative tests

- Rule: tests prove the refusals, not only the happy path.
- Why: a guard that is not tested to refuse has not been shown to refuse.
- Use: integration tests on sqlite that boot the plugin with a policy (see `packages/payload-plugin-ab/tests`): for each endpoint, anonymous (401), a user of another auth collection (403), a panel user without the capability (403), a panel user with the capability but without the document right, a wrong channel, a body that is not JSON (415), oversized or invalid input (413, 400); for each owned collection or global, REST writes refused for an admin on locked operations and reads refused anonymously unless the policy makes them public.
- Reviewer: a new endpoint, capability or owned collection comes with these tests.

### 17. Allowed exceptions are explicit and visible

- Rule: an occurrence of a checked rule stays only with `// security-allow <rule>: <reason>` in a comment on the lines right above it (`{/* ... */}` in JSX, never JSX text that only looks like a comment), where the reason says why it is safe in at least ten characters.
- Why: the exception and its reason are in the diff and in the checker's output, so a reviewer sees every one.
- Use: rules `local-api`, `payload-db`, `use-server`, `raw-html`, `server-fetch`, `raw-endpoint`; `bun run check-security` lists every allowed occurrence with its reason.
  A route handler or server action of project code goes through the guard's `route()` or `action()` instead of an allowed occurrence: a `"use server"` file whose every exported value is an `action()` call is not reported.
- Reviewer: each new `security-allow` has a reason that is true and specific (what fixes the host, what sanitizes the HTML, why access off is needed); "legacy", "needed" or "TODO" is not a reason.

### 18. A hook that enforces or copies a value does it on every way to write a document

- Rule: a value that a plugin locks, derives or copies to other documents stays correct whichever way the document is written, not only on a plain save.
- Why: Payload runs the same hooks for every write but gives them different arguments and a request shared with other documents, so a hook that is right for one `PATCH` can be skipped, or can damage data, on another write.
- Ways to write, each one with several documents, a second locale and access off in mind: create, update, bulk update, duplicate, restore of a version, draft save, publish, unpublish, trash and restore from it, delete, and a write that a project hook makes inside the plugin's own write.
- Use:
  - Decide from what is stored: `originalDoc`, `previousDoc`, or a `system` read by id.
    `doc` in `afterChange` and `afterDelete` is the response, without the fields that `?select=` left out or that the caller may not read.
  - A bulk update runs its documents at the same time on one `req`.
    On Postgres two writes of one document in the same transaction then fail or lock each other, so write to other documents from `afterOperation`, one after another.
    Mark the plugin's own writes with the `context` option of the `system` call, which that call keeps to itself, and name the document in the mark; never set a flag on `req.context`.
    A note one hook leaves for a later hook of the same save carries the document id in its key.
  - `req.context.isRestoringVersion` stays set after a restore, and a partial update made then clears every field it leaves out; pass `false` in the `context` of the call.
  - The published document and its latest draft are two copies that can differ in every field, also in the one that links them to another document: look for each copy by its own values and never let a draft value reach the published one.
  - A read of a missing or refused document rolls back the transaction of the request; use `findByIDOrNull`, never a `findByID` in a `try`.
  - One document that fails must not leave the others half done: without transactions finish the rest and report the failure, with one stop at once.
  - What the Local API returns went through `afterRead` hooks, so write back only the fields that change, never their neighbours.
  - A condition that must hold between two documents, such as the same tenant, is checked when either of them changes, and again before a value is copied.
  - Accept an id from input only as a string or a number and refuse any other shape: MongoDB casts `["<id>"]` and SQLite casts `true` to an id, after the check has seen no link.
  - A link that makes a document take values from another one is also a write to those fields: check the caller's right to change each of them.
  - A value that every save reads, changes and writes back, such as a global, is locked before everything it is computed from is read (`system.lockUntilCommit`), and nothing else is written after the lock.
    A queue in the process moves on before the commit, so saves lose each other's change or wait for each other for good.
  - An `update` of another document starts from what it read before it waited for that document, so call `system.lockDocument` first, or the change of someone who saves it at the same moment is written over.
  - A check that reads other documents or other locales uses `system.findStored`, because the project's `afterRead` hooks, `condition` and `validate` can fail on values nobody sends, and an error inside a Payload operation rolls back the save.
  - A bulk delete can hold a page and the documents linked to it, so remove the linked ones from `afterOperation`, and only once the page is really gone.
  - A write in one locale validates the required fields of that locale, so a copy into every locale skips the ones where the document is not translated.
- Reviewer: write down what must stay true, take the ways to write one by one, and look for a request that breaks it; a test or a README sentence that says it holds is a claim, not proof.
  A new hook of this kind comes with tests, with and without transactions, for bulk update, a project hook that deletes the document or saves two linked ones side by side, `?select=`, restore, and a draft that differs from the published version.
  Run them on Postgres too, with two saves of different documents at the same moment: SQLite hides locks.

## The checker and its baseline

- `bun run check-security` runs in pre-push and fails on any checked occurrence that is neither allowed nor in the baseline.
- `packages/security-check/baseline/<workspace>.json` lists the violations that existed before a package was migrated; a package without a file is strict.
- When you fix baseline entries, run `bun run check-security --update-baseline`, which only removes entries that are gone.
- Never add entries: `--write-baseline` exists to create the first baseline, and a diff that grows a baseline file is a finding.

## Migrating a plugin onto the guard

Distilled from `packages/payload-plugin-ab`.

1. Read the plugin and list every endpoint, hook, Local API call, owned collection or global, admin component that shows or hides something, outbound request and HTML sink.
2. Name the capabilities: one per thing a user may do, in the plugin's own words (`createVariant`, `splitTraffic`).
3. Wrap the factory with `createGuardedPlugin({ name, capabilities, owns, manages, reads, setup })`; the name is lowercase with dashes and becomes the endpoint prefix.
   If the factory took a type argument, keep it by annotating the exported constant with a generic signature over `GuardedPluginOptions` (guard README, "Generic options").
4. Move every endpoint to `guard.endpoint` at a root path, with a kind, an `input` parser and caps; delete collection-level endpoints.
   Write handlers in their own files typed with `PanelHandlerArgs`, `MachineHandlerArgs` or `PublicHandlerArgs`.
5. Create owned collections and globals with `guard.collection` and `guard.global`, lock what only the plugin writes, and drop their `access`.
6. Replace `req.payload.*` and `payload.db.*` with `caller` or `system(reason)`; wrap hooks with `guard.hook`, typed in other files with `HookArgs<PayloadHookType>`.
7. Check capabilities on the server in endpoints and hooks, together with the caller's document rights (`caller.can`, `caller.findByID`).
8. Fix what the checker and this skill find; give each real exception a `security-allow` reason; run `bun run check-security --update-baseline` until the package has no baseline file.
9. Add the policy entries and capabilities to `apps/dev/src/access.policy.ts`, and the tests from rule 16.
10. Documentation, in the same change:
    - README options: `access` as a required option, each capability with what it lets a user do and which document rights it also needs.
    - README policy entries: the entries for every owned collection and global and for the capabilities, as a copyable block.
    - README migration section for the major version: what breaks, the policy file, `withAccessPolicy`, renamed endpoints and options.
    - AI integration prompt in `AI_SETUP.md`: install the guard, ask the user which roles get each capability, write the policy entries, wrap the config with `withAccessPolicy`, run the refusal requests; never `Boolean(req.user)` or `() => true`.
11. Commit the breaking change with a `BREAKING CHANGE:` footer; `feat!:` alone releases nothing with this repo's release configuration.
