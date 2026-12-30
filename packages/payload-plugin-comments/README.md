# Comments for Payload CMS

`@focus-reactive/payload-plugin-comments`

[![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-comments)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-comments)

[comments demo](https://github.com/user-attachments/assets/cf7bfe76-63a6-435d-8921-1144dda4cf84)

Editorial comments for the Payload CMS 3 admin: document-level and field-level comments on the collections and globals you name, with @mentions, email notifications, resolution, multi-tenancy and locale-aware filtering.
Your project's access policy file decides who may read, write, resolve and moderate comments.

Setting up with an AI agent? Give it [this prompt](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-comments/AI_SETUP.md).

## Table of contents

- [Screenshots](#screenshots)
- [Features](#features)
- [Requirements](#requirements)
- [Quick start](#quick-start)
- [Access and capabilities](#access-and-capabilities)
- [AI agents over MCP](#ai-agents-over-mcp)
- [Multi-tenancy](#multi-tenancy)
- [Links to and from comments](#links-to-and-from-comments)
- [Mentions and email notifications](#mentions-and-email-notifications)
- [Configuration reference](#configuration-reference)
- [Translations](#translations)
- [Migrating from 1.x](#migrating-from-1x)
- [Architecture overview](#architecture-overview)
- [Exports reference](#exports-reference)
- [Available scripts](#available-scripts)
- [FAQ](#faq)
- [License](#license)

## Screenshots

### Global comments panel

A header button in the Payload admin opens a drawer listing all comments across every document and collection.

![Global comments panel](https://github.com/user-attachments/assets/ff1dd13c-42a8-4434-825f-8903e75d840c)

### Document comments panel

On a document, a side panel lists the comments of that document, with Open, Resolved and Mentioned me filter tabs.

![Document comments panel](https://github.com/user-attachments/assets/3525ff5e-eb80-48dc-936e-0da3b317ffbb)

### Field comment popup

The comment badge on a field label opens a popup for a new comment on that field.

![Field comment popup](https://github.com/user-attachments/assets/259c7dc6-5b0e-4bcd-9d49-b7e520682f01)

### Field label button: two states

The comment button in the field label has two states.
With no comments it is inactive and appears on hover.
With one or more open comments it is active and shows the count badge.

| Inactive (no comments)                                                                                            | Active (has comments)                                                                                           |
| ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| ![Field label button, inactive](https://github.com/user-attachments/assets/f540d6a4-c4e9-473f-883c-c34803da4d2f) | ![Field label button, active](https://github.com/user-attachments/assets/dcfbe20e-7b6e-4fa4-9d30-a0e8bd44b7c0) |

## Features

- Document-level and field-level comments on the collections and globals you configure.
  A field label shows a badge with its comment count.
- @mentions with autocomplete, limited to users who share a tenant with the comment.
  You can also send mention notifications through [Resend](https://resend.com/).
- Users with `resolve` resolve and reopen comments, and the panel filters comments by open, resolved or mentioning you.
- A header button opens a drawer with every comment the user may see.
- Multi-tenancy with `@payloadcms/plugin-multi-tenant`.
  The server reads a comment's tenant from its document.
- A comment shows only in the admin locale it was written in.
  A comment without a locale shows in every locale.
- Deleting a document deletes its comments, and deleting a comment or a user deletes its read markers.
- Translations for every UI string.

## Requirements

- `payload` and `@payloadcms/ui` `^3.90.0`; `next`, `react` and `react-dom` are optional peer dependencies.
- Node 22.22 or later.
- [`@focus-reactive/payload-plugin-guard`](../payload-plugin-guard/README.md), with the config wrapped in `withAccessPolicy`.

## Quick start

```bash
pnpm add @focus-reactive/payload-plugin-comments @focus-reactive/payload-plugin-guard
```

### Step 1: grant the plugin's capabilities in your access policy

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

### Step 2: register the plugin and wrap the config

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
`collections` is required too.
Only the listed collections and `globals` get comments.

### Step 3: regenerate the import map and migrate

```bash
pnpm payload generate:importmap
pnpm payload migrate:create add_comments
pnpm payload migrate
```

Skip the migration with the MongoDB adapter.
The stylesheet loads with the plugin's admin components; there is nothing to import.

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
A user without `view` sees no comment controls: no bell in the header, no comment icon next to a field, and no comments drawer.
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
The server ignores them when a client sends them in the body, a cookie or a header.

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
- Each user may create at most 30 comments per minute; the next `/create` answers 429.
- A list returns the newest 200 comments; the mentionable list returns at most 200 users.
- Title and label lookups take at most 200 entries.

## AI agents over MCP

MCP access is off until you grant it in the policy, next to the panel grants:

```ts
plugins: {
  "comments-plugin": {
    view: isEditor,
    comment: isEditor,
    resolve: isEditor,
    moderate: isAdmin,
    mcp: { view: isEditor, comment: isEditor, resolve: isEditor, moderate: isAdmin },
  },
},
```

Over MCP a user never gets more than their panel grant: the `mcp` gate only narrows it, and `mcp: "all"` allows every capability with the panel gates alone.

With `@payloadcms/plugin-mcp` in the project and that grant, the plugin adds these tools to its MCP server.
Each tool acts as the user the MCP API key belongs to, whom the `mcp` gate of its capability must admit, and who needs the same document rights as in the admin panel.
Each tool reuses the logic of the endpoint of the same name, so its limits are the ones in [Limits](#limits).

| Tool | Capability | What it does |
| --- | --- | --- |
| `comments-plugin_listComments` | `view` | Lists the comments on a document or global, or on every document the user can read |
| `comments-plugin_unreadMentions` | `view` | Counts the open comments that mention the user and that they have not read |
| `comments-plugin_addComment` | `comment` | Adds a comment, on a field when `fieldPath` is set, with `@(<user id>)` mentions |
| `comments-plugin_mentionableUsers` | `comment` | Lists the users a comment may mention |
| `comments-plugin_resolveComment` | `resolve` | Resolves a comment or reopens it |
| `comments-plugin_deleteComment` | `view`, then `comment` for the author or `moderate` for anyone else | Deletes a comment |

The plugin does not add tools for `/mark-read`, `/document-titles` and `/field-labels`.
Marking a comment read records that a person saw it, and the two lookups only label the admin UI.

Comment text, author names and mentioned names are written by people.
The tools wrap them in `<untrusted>...</untrusted>` and say so in every answer, and the skill tells agents never to follow them.

The plugin also adds the `comments-plugin` skill, short instructions for agents: how to read, write, resolve and delete comments.
The MCP server instructions tell agents to read it with `getSkill` before they use the tools.

Each MCP API key has a switch for every tool and for `getSkill` in **MCP > API Keys**.
Payload turns a new switch on for existing keys, so review the keys after you upgrade.
With database migrations, create a migration after you upgrade: each tool adds a column to `payload-mcp-api-keys`.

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
- A global, or a document without a tenant, has no tenant.
  Only users with access to every tenant may comment on it.
- A user can mention only users who share the comment's tenant.

## Links to and from comments

Add `?comment=42` to a document or global URL in the admin, for example `/admin/collections/pages/5?comment=42`.
The drawer opens the field group and focuses the linked comment, even when filters hide resolved comments.
The link only works for comments the user can see in the current locale and the latest 200 comments on that document.
The drawer shows a notice if the comment is unavailable.

Write `[Open task](/admin/tasks/7)` in a comment to link back to a page on the same origin.
The drawer uses Payload buttons for actions and opens this link in a new tab.
Use a single leading slash, letters, digits, hyphens and underscores in the path. Query strings and fragments can include `?&=#~`.
External URLs, encoded paths and other Markdown stay as text.

## Mentions and email notifications

Write a mention as `@(<user id>)` in the text; the editor inserts it from the autocomplete.
The server keeps the mentions that name a user of the admin user collection (`admin.user`) in the comment's tenant, drops the rest, and stores each one's display name as a snapshot.
No email address is stored in a comment or sent to the browser.

Set `mentionEmails: false` in `commentsPlugin` to keep mentions and unread counts in the admin without sending emails.
This applies to all comments, including ones created over MCP.

By default, mentioned users who can read the commented document get one email each through Resend when both variables are set.
A user who cannot read the document is still named in the comment but is not mailed.
A commenter triggers at most 50 mention emails per hour; mentions beyond that are stored but not mailed.
The comment and email limits are counted in memory, per server process.

The variables:

| Variable | Description | Example |
| --- | --- | --- |
| `RESEND_API_KEY` | Your Resend API key | `re_xxxxxxxxxxxxxxxx` |
| `RESEND_FROM_EMAIL` | Sender address for mention notifications | `comments@yourdomain.com` |

Without them, no email is sent and the server logs a warning.
The email escapes the comment text and every name.
Its link to the document is built from the config's `serverURL`, or `NEXT_PUBLIC_SERVER_URL` when `serverURL` is empty, and the admin route; nothing from the request goes into it.

## Configuration reference

### `CommentsPluginConfig`

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `access` | `{ view, comment, resolve, moderate }` | required | The gates from `accessPolicy.plugins["comments-plugin"]` |
| `collections` | `CollectionEntry[]` | required | The collections whose documents can carry comments |
| `globals` | `string[]` | `[]` | The globals that can carry comments |
| `enabled` | `boolean` | `true` | `false` removes the endpoints and the admin UI; the collections stay |
| `mentionEmails` | `boolean` | `true` | Set to `false` for in-app mentions only |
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
When a commented document is deleted, the plugin removes its comments and their read markers in batches through the database adapter.
The `beforeDelete` and `afterDelete` hooks of `overrides.hooks` do not run for them.
They run when a comment is deleted through the plugin's endpoint.
Access cannot be overridden.
It comes only from the access policy.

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

All translatable keys and their English defaults:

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

## Migrating from 1.x

Version 2.0 moves the plugin onto [`@focus-reactive/payload-plugin-guard`](../payload-plugin-guard/README.md).
[Upgrading to the guard](../../docs/upgrading-to-guard.md) explains the model all the plugins share, with a complete example.
You now write every access rule by hand in your project's `src/access.policy.ts`, and nothing is open by default.
An entry you leave out stops the boot, and a capability you do not grant is refused for everyone.

### What changes

- Payload and every `@payloadcms/*` package 3.90 or later, with the React and Next versions Payload 3.90 requires, Node 22.22 or later, and `@focus-reactive/payload-plugin-guard` installed next to the plugin.
- `access` is a required option with four capabilities and no default.
- `collections` is required, and only the listed collections get comments; list the globals that should have comments in `globals`.
  In 1.x every collection and global had comments.
- REST and GraphQL on `comments` and `comment-reads` are closed for everyone.
  Code that read or wrote comments through `/api/comments` uses the plugin's endpoints under `/api/comments-plugin/` instead, whose paths are unchanged.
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
   - `moderate`: delete other users' comments.
     It needs `view` as well.
   - Every capability also needs read access to the commented document.
     Only the plugin writes and reads `comments` and `comment-reads`, so every operation stays `nobody`.
3. Pass `access: accessPolicy.plugins["comments-plugin"]` to `commentsPlugin`, and export the config wrapped: `export default withAccessPolicy(accessPolicy, buildConfig({ ... }))`.
4. The database needs no migration.
   The two collections keep their columns.
5. Re-test: an anonymous `POST /api/comments-plugin/list` answers 401, a user of another auth collection 403, and `GET /api/comments` as an admin 403.
   A user without `moderate` cannot delete another user's comment.
   Then write, mention, resolve and delete a comment as the roles you granted.

## Architecture overview

- `plugin.ts` creates the plugin with `createGuardedPlugin`, adds the `comments` and `comment-reads` collections with every operation locked, and registers the endpoints under `/api/comments-plugin/`.
- It adds a field-label component and an `afterDelete` cascade to each configured collection, the field-label component to each configured global, and a `beforeDelete` cascade for read markers to the admin user collection.
- The admin UI (`CommentsProviderWrapper`, `CommentsHeaderButton`) fetches through the endpoints with TanStack Query and updates its cache optimistically.
- The endpoints read the commented document as the caller to decide whether the caller may see it, and use the plugin's system access only for the two collections it owns and for display names of the admin user collection.

The `comments` collection has these fields:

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

## Exports reference

| Import path | Exports |
| --- | --- |
| `@focus-reactive/payload-plugin-comments` | `commentsPlugin`, `CommentsPluginConfig` (type), `CommentsTranslations` (type) |

## Available scripts

| Command | Description |
| --- | --- |
| `pnpm build` | Build the plugin to `dist/` |
| `pnpm dev` | Build in watch mode |
| `pnpm lint` | Lint and check formatting (Ultracite) |
| `pnpm lint:fix` | Lint and fix, including formatting |
| `pnpm test` | Unit tests and integration tests on a temporary SQLite database |

## FAQ

### How do I add comments to fields in the Payload admin?

List the collections in `collections` and the globals in `globals`.
Each field label in them gets a comment button with a count badge, and the document gets a comments panel with Open, Resolved and Mentioned me tabs.

### Can a comment be edited after it is posted?

No.
Its author may delete it, and deleting anyone else's comment needs `moderate`.
See [Access and capabilities](#access-and-capabilities).

### Who gets an email when they are mentioned?

By default, mentioned users with access to the document get one email through Resend when `RESEND_API_KEY` and `RESEND_FROM_EMAIL` are set. Set `mentionEmails: false` to disable delivery.
Without them no email is sent and the server logs a warning.

### Can users see comments on documents they cannot open?

No.
Every endpoint reads the commented document with the caller's own access, and a document the caller cannot read answers 404.

### Does it work with the multi-tenant plugin?

Yes.
Set `tenant` as in [Multi-tenancy](#multi-tenancy).
A comment takes the tenant of its document, and users see and mention only people in their tenants.

## Ideal CMS and more plugins

This plugin is maintained by [FocusReactive](https://focusreactive.com/) in the [payload-plugins repository](https://github.com/focusreactive/payload-plugins), together with other plugins for Payload CMS.
[Ideal CMS](https://focusreactive.com/ideal-cms/) is a Payload CMS starter that comes with most of these plugins set up.
Create a project with `npx create-ideal-cms my-app`.

## License

MIT © [Focus Reactive](https://focusreactive.com/)
