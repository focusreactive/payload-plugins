# @focus-reactive/payload-plugin-comments

[![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-comments)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-comments)

A collaborative commenting plugin for [Payload CMS](https://payloadcms.com/) v3.
It adds document-level and field-level comments to the collections and globals you name, with @mentions, email notifications, resolution, multi-tenancy and locale-aware filtering.

The plugin is built on [`@focus-reactive/payload-plugin-guard`](../payload-plugin-guard/README.md).
Your project's access policy file decides who may read, write, resolve and moderate comments.

**Requirements:** Payload `^3.90.0`, `@focus-reactive/payload-plugin-guard`, and a config wrapped in `withAccessPolicy`.

## Table of Contents

- [AI Integration Prompt](#ai-integration-prompt)
- [UI Screenshots](#ui-screenshots)
- [Features](#features)
- [Installation](#installation)
- [Quick Start](#quick-start)
- [Access and capabilities](#access-and-capabilities)
- [Multi-tenancy](#multi-tenancy)
- [Mentions and email notifications](#mentions-and-email-notifications)
- [Configuration Reference](#configuration-reference)
- [Translations](#translations)
- [Migrating from 1.x](#migrating-from-1x)
- [Architecture Overview](#architecture-overview)
- [Exports Reference](#exports-reference)
- [Available Scripts](#available-scripts)
- [License](#license)

---

## AI Integration Prompt

> Copy and paste this prompt into your AI assistant (Cursor, Claude, etc.) to integrate the plugin into an existing Payload v3 project.

```
I want to add collaborative comments to my Payload CMS v3 project using
@focus-reactive/payload-plugin-comments. Follow these steps in order, and stop to ask me where a step says so.

## Rules you must follow

- Never write an access rule that admits every logged-in user: no `Boolean(req.user)`, no `() => true`,
  no `({ req }) => !!req.user`. A rule names a role, or it is `nobody`.
- Do not invent roles. Ask me which roles get each capability of the plugin.
- Write every policy entry by hand in `src/access.policy.ts`, and grant each capability and each
  collection right explicitly to the roles I name. Nothing is open by default.
- When the boot or a request fails, fix the cause or ask me. Never use `anyone`, a looser gate,
  `overrideAccess` or a removed or disabled check to make an error go away.
- Do not add `overrideAccess: true` anywhere, and do not add `access` to the `comments` or
  `comment-reads` collections: their policy entries are `nobody` for every operation.

## How it works

The plugin adds comments to the collections and globals listed in its options, and to no others.
It stores them in a `comments` collection and read markers in a `comment-reads` collection.
Only the plugin's own endpoints under `/api/comments-plugin/` read or write them; REST and GraphQL
on both collections are closed for everyone.
The server sets the author, the tenant, the resolver and the mention snapshots; a client cannot send them.
A user sees and comments on a document only when they can read that document.
It declares four capabilities that the project grants in its access policy:
- `view`: see comments, unread mention counts, and mark comments that mention them as read.
- `comment`: write comments, mention users, and delete their own comments.
- `resolve`: resolve and reopen comments.
- `moderate`: delete other users' comments.

## Step 1: install

pnpm add @focus-reactive/payload-plugin-comments @focus-reactive/payload-plugin-guard

Check that `payload` is 3.90 or later; if it is not, upgrade it first.

## Step 2: ask me about roles

Look at the auth collection named in `admin.user` and the roles it has.
Ask me, one question per capability:
"Which roles may see comments?", "Which roles may write comments?",
"Which roles may resolve comments?" and "Which roles may delete other users' comments?"
Wait for my answers. Write each answer as a gate in the policy file in step 3.
Also ask me which collections and globals should have comments, and which field is each collection's title.

## Step 3: the access policy file

Open `src/access.policy.ts`, or create it if the project has none, following the guard README
(`defineAccessPolicy`, `gate`, `filter`, `nobody`, checked with `satisfies AccessPolicy<Config>`).
If you create it, every collection and global of the config needs an entry: move each existing
`access` of the project into the file, and ask me for every rule you cannot read from the code.
Add these entries for this plugin:

collections: {
  comments: { create: nobody, read: nobody, update: nobody, delete: nobody },
  "comment-reads": { create: nobody, read: nobody, update: nobody, delete: nobody },
},
plugins: {
  "comments-plugin": {
    view: <the gate from my first answer>,
    comment: <the gate from my second answer>,
    resolve: <the gate from my third answer>,
    moderate: <the gate from my fourth answer>,
  },
},

## Step 4: register the plugin and wrap the config

// payload.config.ts
import { buildConfig } from 'payload'
import { withAccessPolicy } from '@focus-reactive/payload-plugin-guard'
import { commentsPlugin } from '@focus-reactive/payload-plugin-comments'
import { accessPolicy } from './access.policy'

export default withAccessPolicy(
  accessPolicy,
  buildConfig({
    // ...the existing config
    plugins: [
      commentsPlugin({
        collections: [{ slug: 'pages', titleField: 'title' }],
        globals: ['settings'],
        usernameFieldPath: 'name',
        access: accessPolicy.plugins['comments-plugin'],
      }),
    ],
  })
)

If the project uses @payloadcms/plugin-multi-tenant, add `tenant` as in the plugin README's
"Multi-tenancy" section, with `userHasAccessToAllTenants` set to the same function the
multi-tenant plugin uses.

Run `payload generate:importmap` and `payload generate:types`.
With a SQL adapter, run `payload migrate:create` and `payload migrate`.
Start the app.
A missing or wrong policy entry stops the boot with a list of what to fix.
Fix each item; never loosen a rule to make an error go away.

## Step 5: verify, and show me the output

With the app running, send each request and show me the status code.
Every one of them must be refused. If one succeeds, the policy is wrong: stop and tell me.

1. Anonymous comment, expect 401:
   curl -i -X POST http://localhost:3000/api/comments-plugin/create -H 'Content-Type: application/json' -d '{"collectionSlug":"pages","documentId":1,"text":"hi"}'
2. The same request with the session cookie of a user whose role may not write comments, expect 403.
3. Anonymous list, expect 401:
   curl -i -X POST http://localhost:3000/api/comments-plugin/list -H 'Content-Type: application/json' -d '{}'
4. A direct write to the comments collection with an admin's session cookie, expect 403:
   curl -i -X POST http://localhost:3000/api/comments -H 'Content-Type: application/json' -d '{"text":"hi"}'
5. A direct read of the comments collection with an admin's session cookie, expect 403:
   curl -i http://localhost:3000/api/comments
6. A direct write to the read markers with an admin's session cookie, expect 403:
   curl -i -X POST http://localhost:3000/api/comment-reads -H 'Content-Type: application/json' -d '{}'

Then, as a user who may write comments, open a configured document, post a comment that mentions
a colleague, and check that it appears.
```

---

## UI Screenshots

### Global Comments Panel

A header button in the Payload admin opens a drawer listing all comments across every document and collection.

![Global comments panel](https://github.com/user-attachments/assets/ff1dd13c-42a8-4434-825f-8903e75d840c)

### Document Comments Panel

When viewing a document, a side panel shows all comments scoped to that document with filter tabs (Open / Resolved / Mentioned me).

![Document comments panel](https://github.com/user-attachments/assets/3525ff5e-eb80-48dc-936e-0da3b317ffbb)

### Field Comment Popup

Clicking the comment badge on a field label opens a popup where you can write and post a new comment for that specific field.

![Field comment popup](https://github.com/user-attachments/assets/259c7dc6-5b0e-4bcd-9d49-b7e520682f01)

### Field Label Button: Two States

The comment button embedded in the field label has two visual states: no comments (inactive, appears on hover) and one or more open comments (active, showing the count badge).

| Inactive (no comments)                                                                                            | Active (has comments)                                                                                           |
| ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| ![Field label button, inactive](https://github.com/user-attachments/assets/f540d6a4-c4e9-473f-883c-c34803da4d2f) | ![Field label button, active](https://github.com/user-attachments/assets/dcfbe20e-7b6e-4fa4-9d30-a0e8bd44b7c0) |
|  |

---

## Features

- **Document-level comments** on the documents of the collections and globals you configure.
- **Field-level comments**: the field label shows a badge with the comment count.
- **@mentions** with autocomplete, limited to users who share a tenant with the comment.
- **Email notifications** to mentioned users through [Resend](https://resend.com/).
- **Resolution**: mark comments resolved or open, and filter by open, resolved or mentioned.
- **Global comments panel**: a header button opens a drawer with every comment the user may see.
- **Multi-tenancy** with `@payloadcms/plugin-multi-tenant`.
- **Locale-aware**: field-level comments belong to a locale; document-level comments show in every locale.
- **Cleanup**: deleting a document deletes its comments, and deleting a comment or a user deletes the read markers.
- **Translations** for every UI string.

---

## Installation

```bash
pnpm add @focus-reactive/payload-plugin-comments @focus-reactive/payload-plugin-guard
```

**Peer dependencies:** `payload ^3.90.0` and `@payloadcms/ui ^3.90.0`.
`next`, `react` and `react-dom` are optional.

---

## Quick Start

### Step 1: Grant the plugin's capabilities in your access policy

The plugin reads every right from your project's access policy file; see the [guard README](../payload-plugin-guard/README.md) for the whole file.
Add the entries for the two collections the plugin owns, and a gate for each capability:

```ts
// src/access.policy.ts
import { defineAccessPolicy, gate, nobody } from "@focus-reactive/payload-plugin-guard";
import type { PayloadRequest } from "payload";

const rolesOf = (req: PayloadRequest): string[] =>
  req.user?.collection === "users" ? (req.user.roles ?? []) : [];

const hasRole = (...roles: string[]) =>
  gate(({ req }) => rolesOf(req).some((role) => roles.includes(role)));

const pluginOwned = { create: nobody, read: nobody, update: nobody, delete: nobody };

export const accessPolicy = defineAccessPolicy({
  collections: {
    // ...your collections
    comments: pluginOwned,
    "comment-reads": pluginOwned,
  },
  globals: {
    // ...your globals
  },
  jobs: { run: hasRole("admin"), queue: hasRole("admin"), cancel: hasRole("admin") },
  plugins: {
    "comments-plugin": {
      view: hasRole("admin", "editor", "reviewer"),
      comment: hasRole("admin", "editor", "reviewer"),
      resolve: hasRole("admin", "editor"),
      moderate: hasRole("admin"),
    },
  },
});
```

Every operation of `comments` and `comment-reads` must be `nobody`; the boot fails otherwise.

### Step 2: Register the plugin and wrap the config

```ts
// payload.config.ts
import { buildConfig } from "payload";
import { withAccessPolicy } from "@focus-reactive/payload-plugin-guard";
import { commentsPlugin } from "@focus-reactive/payload-plugin-comments";
import { accessPolicy } from "./access.policy";

export default withAccessPolicy(
  accessPolicy,
  buildConfig({
    plugins: [
      commentsPlugin({
        collections: [
          { slug: "pages", titleField: "title" },
          { slug: "products", titleField: "name" },
        ],
        globals: ["settings"],
        usernameFieldPath: "name",
        access: accessPolicy.plugins["comments-plugin"],
      }),
    ],
  })
);
```

`access` is required and has no default.
The plugin refuses to start without it, and `withAccessPolicy` checks that it got exactly the gates in `accessPolicy.plugins["comments-plugin"]`.
`collections` is required too: only the listed collections and `globals` get comments.

### Step 3: Regenerate the import map and migrate

```bash
pnpm payload generate:importmap
pnpm payload migrate:create add_comments
pnpm payload migrate
```

Skip the migration with the MongoDB adapter.
The stylesheet loads with the plugin's admin components; there is nothing to import.

---

## Access and capabilities

| Capability | Lets a user | Also needs |
| --- | --- | --- |
| `view` | see comments and unread mention counts, and mark a comment that mentions them as read | read access to the commented document |
| `comment` | write comments, see the users they may mention, and delete their own comments | read access to the commented document |
| `resolve` | resolve and reopen comments | read access to the commented document |
| `moderate` | delete other users' comments | `view`, and read access to the commented document |

The capability says who may act at all.
The document rights come from the policy entries you already wrote for the commented collections and globals.
Every check runs on the server; the admin UI only hides what the capability lookup says the user cannot do.
A user without `view` sees no comment controls at all: no bell in the header, no comment icon next to a field, and no comments drawer.
A user with `view` but without `comment` sees the comments of a field but no icon to add one.

- Comments can be created and listed only for a document or global the plugin is configured for, and only when the caller can read it with their own access.
  An unconfigured slug gets 400, and a document the caller cannot read gets 404.
- A comment cannot be edited after it is posted.
  Its author may delete it with `comment`; anyone else needs `moderate`.
- Read markers belong to the user who read the comment; nobody can read or write another user's markers.
- Anonymous callers get 401; users of another auth collection, users the project's `access.admin` refuses, and users without the capability get 403.
- Error bodies are generic; details go to the server log, and refusals are logged at `warn` with the capability and the caller's kind.
- `GET /api/comments-plugin/capabilities` answers a logged-in admin user with `{ "view": boolean, "comment": boolean, "resolve": boolean, "moderate": boolean }` for that user.

### What the plugin owns

| Slug | Kind | Written by | Read by |
| --- | --- | --- | --- |
| `comments` | collection | the plugin's endpoints and cascade deletes only | the plugin's endpoints only |
| `comment-reads` | collection | the plugin's endpoints and cascade deletes only | the plugin's endpoints only |

The server sets `author`, `tenant`, `isResolved`, `resolvedBy`, `resolvedAt` and the `mentions` snapshots.
A client that sends them, in the body, a cookie or a header, has them ignored.

### Endpoints

All endpoints are `POST` with a JSON body, except the capability lookup.

| Path under `/api/comments-plugin` | Capability | Body |
| --- | --- | --- |
| `/list` | `view` | `{ collectionSlug, documentId }`, `{ globalSlug }`, or `{}` for every comment the user may see |
| `/unread-mentions-count` | `view` | the same target as `/list`, plus `locale` |
| `/document-titles` | `view` | `{ comments: [{ collectionSlug, documentId }] }` |
| `/field-labels` | `view` | `{ comments: [{ collectionSlug, documentId, globalSlug, fieldPath }] }` |
| `/mark-read` | `view` | `{ commentId }` |
| `/delete` | `view`, then `comment` for the author or `moderate` for anyone else | `{ id }` |
| `/mentionable-users` | `comment` | `{}` |
| `/create` | `comment` | `{ collectionSlug, documentId }` or `{ globalSlug }`, plus `text`, `fieldPath`, `locale` |
| `/resolve` | `resolve` | `{ id, resolved }` |
| `GET /capabilities` | a logged-in admin user | none |

### Limits

- `text`: 1 to 5000 characters, with at most 20 mentions.
- `fieldPath`: dot-separated names, at most 500 characters.
- `locale`: one of the config's locale codes.
- A list returns the newest 200 comments; the mentionable list returns at most 200 users.
- Title and label lookups take at most 200 entries.

---

## Multi-tenancy

```ts
commentsPlugin({
  collections: [{ slug: "pages", titleField: "title" }],
  access: accessPolicy.plugins["comments-plugin"],
  tenant: {
    enabled: true,
    collectionSlug: "tenants",
    documentTenantField: "tenant",
    tenantsArrayField: { arrayFieldName: "tenants", arrayTenantFieldName: "tenant" },
    userHasAccessToAllTenants: (user) => user.roles?.includes("super-admin") ?? false,
  },
});
```

- A comment's tenant is the tenant of the commented document, read on the server.
  The tenant cookie and the request body play no part.
- A user's tenants come from their own record (`tenants[].tenant` by default), or every tenant when `userHasAccessToAllTenants` returns true.
  Pass the same function you give `@payloadcms/plugin-multi-tenant`.
- A user sees and writes comments only in their tenants.
  A user without tenants sees none.
- A global, or a document without a tenant, has no tenant: only users with access to every tenant may comment on it.
- A user can mention only users who share the comment's tenant.

---

## Mentions and email notifications

Write a mention as `@(<user id>)` in the text; the editor inserts it from the autocomplete.
The server keeps the mentions that name a user of the admin user collection (`admin.user`) in the comment's tenant, drops the rest, and stores each one's display name as a snapshot.
No email address is stored in a comment or sent to the browser.

Mentioned users get one email each, through Resend, when both variables are set:

| Variable | Description | Example |
| --- | --- | --- |
| `RESEND_API_KEY` | Your Resend API key | `re_xxxxxxxxxxxxxxxx` |
| `RESEND_FROM_EMAIL` | Sender address for mention notifications | `comments@yourdomain.com` |

Without them, no email is sent and the server logs a warning.
The email escapes the comment text and every name.
Its link to the document is built from the config's `serverURL`, or `NEXT_PUBLIC_SERVER_URL` when `serverURL` is empty, and the admin route; nothing from the request goes into it.

---

## Configuration Reference

### `CommentsPluginConfig`

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `access` | `{ view, comment, resolve, moderate }` | required | The gates from `accessPolicy.plugins["comments-plugin"]` |
| `collections` | `CollectionEntry[]` | required | The collections whose documents can carry comments |
| `globals` | `string[]` | `[]` | The globals that can carry comments |
| `enabled` | `boolean` | `true` | `false` removes the endpoints and the admin UI; the collections stay |
| `tenant` | `TenantPluginConfig` | none | Multi-tenancy settings |
| `overrides` | `{ admin?, hooks?, fields? }` | none | Additions to the `comments` collection |
| `translations` | `Record<string, Partial<CommentsTranslations>>` | none | UI strings per locale |
| `usernameFieldPath` | `string` | `"name"` | Dot path to the display name on the admin user collection |

### `CollectionEntry`

```ts
interface CollectionEntry {
  slug: string;
  titleField?: string;
}
```

`titleField` names the field shown as the document's title in the panel.
Only that field is read, with the requesting user's access; documents without a `titleField`, or that the user cannot read, show their id.

### `usernameFieldPath`

The field on the admin user collection used as the display name in comments and the mention autocomplete.
It supports dot paths such as `profile.displayName`.
It is the only user field the endpoints return; the email is never used as a name.

### `TenantPluginConfig`

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `enabled` | `boolean` | `false` | Turn tenant scoping on |
| `collectionSlug` | `string` | `"tenants"` | Slug of the tenants collection |
| `documentTenantField` | `string` | `"tenant"` | Field on commented collections that holds the document's tenant |
| `tenantsArrayField` | `{ arrayFieldName?, arrayTenantFieldName? }` | `{ "tenants", "tenant" }` | Where the user record lists the user's tenants |
| `userHasAccessToAllTenants` | `(user) => boolean` | always `false` | Users for whom it returns true act in every tenant |

### `overrides`

```ts
commentsPlugin({
  // ...
  overrides: {
    admin: { group: "Review" },
    fields: [{ name: "priority", type: "select", options: ["low", "high"] }],
    hooks: { afterChange: [notifySlack] },
  },
});
```

`admin` is merged into the plugin's settings, `fields` are appended, and `hooks` run after the plugin's own.
When a commented document is deleted, its comments and their read markers are removed in batches through the database adapter, so the `beforeDelete` and `afterDelete` hooks of `overrides.hooks` do not run for them; they run when a comment is deleted through the plugin's endpoint.
Access cannot be overridden: it comes only from the access policy.

---

## Translations

Use `translations` to override any UI string for one or more locales.
Each key is a locale code; the value is a partial object of the `CommentsTranslations` shape.
Keys you omit fall back to the built-in English defaults.

```ts
commentsPlugin({
  translations: {
    fr: {
      label: "Commentaires",
      add: "Ajouter un commentaire",
      writeComment: "Écrire un commentaire",
      comment: "Commenter",
      cancel: "Annuler",
      resolve: "Résoudre",
      reopen: "Rouvrir",
      delete: "Supprimer",
      filterOpen: "Ouverts",
      filterResolved: "Résolus",
      filterMentioned: "Me mentionnent",
    },
  },
});
```

All translatable keys (with their English defaults):

| Key                   | Default (English)              |
| --------------------- | ------------------------------ |
| `label`               | `"Comments"`                   |
| `openComments_one`    | `"{{count}} open comment"`     |
| `openComments_other`  | `"{{count}} open comments"`    |
| `add`                 | `"Add comment"`                |
| `writeComment`        | `"Write a comment"`            |
| `comment`             | `"Comment"`                    |
| `cancel`              | `"Cancel"`                     |
| `posting`             | `"Posting…"`                   |
| `resolve`             | `"Resolve"`                    |
| `reopen`              | `"Reopen"`                     |
| `delete`              | `"Delete"`                     |
| `general`             | `"General"`                    |
| `close`               | `"Close"`                      |
| `syncingComments`     | `"Syncing comments"`           |
| `openCommentsAria`    | `"Open comments"`              |
| `failedToPost`        | `"Failed to post comment"`     |
| `failedToUpdate`      | `"Failed to update comment"`   |
| `failedToDelete`      | `"Failed to delete comment"`   |
| `failedToAdd`         | `"Failed to add comment"`      |
| `unknownAuthor`       | `"Unknown"`                    |
| `deletedUser`         | `"Deleted user"`               |
| `noOpenComments`      | `"No open comments"`           |
| `noResolvedComments`  | `"No resolved comments"`       |
| `noMentionedComments` | `"No comments mentioning you"` |
| `filterOpen`          | `"Open"`                       |
| `filterResolved`      | `"Resolved"`                   |
| `filterMentioned`     | `"Mentioned me"`               |
| `noMentionMatches`    | `"No matches"`                 |

The `CommentsTranslations` type is exported from the package so you can type your translation objects:

```ts
import type { CommentsTranslations } from "@focus-reactive/payload-plugin-comments";

const myTranslations: Record<string, Partial<CommentsTranslations>> = {
  fr: { label: "Commentaires" },
  de: { label: "Kommentare" },
};

commentsPlugin({ translations: myTranslations });
```

---

## Migrating from 1.x

2.0 moves the plugin onto [`@focus-reactive/payload-plugin-guard`](../payload-plugin-guard/README.md); [Upgrading to the guard](../../docs/upgrading-to-guard.md) explains the model all the plugins share, with a complete example.
Every access rule is now written by hand in your project's `src/access.policy.ts`, and nothing is open by default: an entry you leave out stops the boot, and a capability you do not grant is refused for everyone.

### What changes

- Payload and every `@payloadcms/*` package 3.90 or later, with the React and Next versions Payload 3.90 requires, Node 22.22 or later, and `@focus-reactive/payload-plugin-guard` installed next to the plugin.
- `access` is a required option with four capabilities and no default.
- `collections` is required, and only the listed collections get comments; list the globals that should have comments in `globals`.
  In 1.x every collection and global had comments.
- REST and GraphQL on `comments` and `comment-reads` are closed for everyone; code that read or wrote comments through `/api/comments` uses the plugin's endpoints under `/api/comments-plugin/` instead, whose paths are unchanged.
- `overrides.access` is gone, `overrides.fields` is an array of fields to append instead of a function, and `overrides.hooks` run after the plugin's hooks instead of replacing them.
- `enabled: false` turns off the endpoints and the admin UI but keeps the two collections, so their policy entries stay.
- Comments can no longer be edited, and deleting another user's comment needs `moderate`.
- When a commented document is deleted, its comments are removed through the database adapter, so the delete hooks of `overrides.hooks` do not run for them.
- With multi-tenancy, the tenant comes from the commented document and the user's tenants from the user record, never from the tenant cookie.
  Users without tenants, and comments on globals, are limited to users with `userHasAccessToAllTenants`; existing comments keep their stored tenant.
- Mentions are limited to 20 per comment and to users of the comment's tenant, the user lookup uses the collection in `admin.user` instead of `users`, and no email address is stored or returned.
- `@payloadcms/plugin-multi-tenant` is no longer a peer dependency.

### Steps

1. Upgrade `payload` and every `@payloadcms/*` package to 3.90 or later, run the server on Node 22.22 or later, and install the guard:
   `pnpm add @focus-reactive/payload-plugin-guard @focus-reactive/payload-plugin-comments`.
2. Add the plugin's entries to `src/access.policy.ts`, with gates for your own roles; if the project has no policy file yet, write it first as the [guide](../../docs/upgrading-to-guard.md#steps) describes.

   ```ts
   // src/access.policy.ts, inside defineAccessPolicy({ ... })
   collections: {
     comments: { create: nobody, read: nobody, update: nobody, delete: nobody },
     "comment-reads": { create: nobody, read: nobody, update: nobody, delete: nobody },
   },
   plugins: {
     "comments-plugin": {
       view: isReviewer,
       comment: isReviewer,
       resolve: isEditor,
       moderate: isAdmin,
     },
   },
   ```

   - `view`: see comments and unread mention counts, and mark a comment that mentions the user as read.
   - `comment`: write comments, see the users they may mention, and delete their own comments.
   - `resolve`: resolve and reopen comments.
   - `moderate`: delete other users' comments; it needs `view` as well.
   - Every capability also needs read access to the commented document; `comments` and `comment-reads` are written and read only through the plugin, so every operation stays `nobody`.
3. Pass `access: accessPolicy.plugins["comments-plugin"]` to `commentsPlugin`, and export the config wrapped: `export default withAccessPolicy(accessPolicy, buildConfig({ ... }))`.
4. Database: no migration; the two collections keep their columns.
5. Re-test: an anonymous `POST /api/comments-plugin/list` answers 401, a user of another auth collection 403, and `GET /api/comments` as an admin 403; a user without `moderate` cannot delete another user's comment; then write, mention, resolve and delete a comment as the roles you granted.

---

## Architecture Overview

- `plugin.ts` creates the plugin with `createGuardedPlugin`, adds the `comments` and `comment-reads` collections with every operation locked, and registers the endpoints under `/api/comments-plugin/`.
- It adds a field-label component and an `afterDelete` cascade to each configured collection, the field-label component to each configured global, and a `beforeDelete` cascade for read markers to the admin user collection.
- The admin UI (`CommentsProviderWrapper`, `CommentsHeaderButton`) fetches through the endpoints with TanStack Query and updates its cache optimistically.
- The endpoints read the commented document as the caller to decide whether the caller may see it, and use the plugin's system access only for the two collections it owns and for display names of the admin user collection.

**Comments collection schema:**

| Field | Type | Description |
| --- | --- | --- |
| `documentId` | number | ID of the commented document (null for globals) |
| `collectionSlug` | text | Slug of the collection (null for globals) |
| `globalSlug` | text | Slug of the global (null for collection documents) |
| `fieldPath` | text | Dot path of the field (null for document-level comments) |
| `locale` | text | Locale of the comment (null shows in every locale) |
| `text` | textarea | Comment body, with `@(userId)` mention tokens |
| `mentions` | array | Mentioned users with their display-name snapshots |
| `author` | relationship | The author, set by the server |
| `isResolved` | checkbox | Whether the comment is resolved |
| `resolvedBy` | relationship | Who resolved it, set by the server |
| `resolvedAt` | date | When it was resolved, set by the server |
| `tenant` | relationship | The commented document's tenant, when multi-tenancy is on |

---

## Exports Reference

| Import path | Exports |
| --- | --- |
| `@focus-reactive/payload-plugin-comments` | `commentsPlugin`, `CommentsPluginConfig` (type), `CommentsTranslations` (type) |

---

## Available Scripts

| Command | Description |
| --- | --- |
| `pnpm build` | Build the plugin to `dist/` |
| `pnpm dev` | Build in watch mode |
| `pnpm lint` | Lint and check formatting (Ultracite) |
| `pnpm lint:fix` | Lint and fix, including formatting |
| `pnpm test` | Unit tests and integration tests on a temporary SQLite database |

---

## License

MIT © [Focus Reactive](https://focusreactive.com/)
