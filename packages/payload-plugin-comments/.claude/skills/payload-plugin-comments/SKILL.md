---
name: payload-plugin-comments
description: >
  Use this skill for anything involving the payload-plugin-comments Payload CMS plugin.
  Triggers include: installing payload-plugin-comments, configuring its options, asking
  what it does, troubleshooting errors, upgrading versions, writing collections or fields
  that use it, and answering questions about its API. If the user mentions
  "payload-plugin-comments", "comments plugin", "field-level comments", "document comments",
  or "@mention" in any Payload CMS context, always use this skill.
---

# payload-plugin-comments

> Adds field-level and document-level commenting to the Payload CMS admin UI for the collections and globals you name, with @mention notifications, comment resolution and multi-tenancy support.

**Source**: [github.com/focusreactive/payload-plugins](https://github.com/focusreactive/payload-plugins)
**npm**: `@focus-reactive/payload-plugin-comments`
**Requirements**: Payload `^3.90.0`, `@focus-reactive/payload-plugin-guard`, a config wrapped in `withAccessPolicy`.

The package README is the full reference; this skill is the short version.

---

## Quick Start

### 1. Install

```bash
pnpm add @focus-reactive/payload-plugin-comments @focus-reactive/payload-plugin-guard
```

### 2. Ask which roles get each capability

Never write a rule that admits every logged-in user, and never invent roles.
Ask the project owner which roles may:

- `view`: see comments and mark comments that mention them as read;
- `comment`: write comments, mention users, delete their own comments;
- `resolve`: resolve and reopen comments;
- `moderate`: delete other users' comments.

### 3. Add the policy entries

```ts
// src/access.policy.ts
collections: {
  comments: { create: nobody, read: nobody, update: nobody, delete: nobody },
  "comment-reads": { create: nobody, read: nobody, update: nobody, delete: nobody },
},
plugins: {
  "comments-plugin": { view: isReviewer, comment: isReviewer, resolve: isEditor, moderate: isAdmin },
},
```

Every operation on the two plugin collections must be `nobody`; the boot fails otherwise.

### 4. Register the plugin

```ts
// payload.config.ts
export default withAccessPolicy(
  accessPolicy,
  buildConfig({
    plugins: [
      commentsPlugin({
        collections: [{ slug: "pages", titleField: "title" }],
        globals: ["settings"],
        usernameFieldPath: "name",
        access: accessPolicy.plugins["comments-plugin"],
      }),
    ],
  })
);
```

### 5. Import map and migration

```bash
pnpm payload generate:importmap
pnpm payload migrate:create add_comments   # SQL adapters only
pnpm payload migrate
```

### 6. Optional: email notifications

```env
RESEND_API_KEY=re_xxxxxxxxxxxx
RESEND_FROM_EMAIL=comments@yourdomain.com
```

Without both, no email is sent and the server logs a warning.

---

## Configuration Reference

| Option              | Type                                   | Default  | Description                                                     |
| ------------------- | -------------------------------------- | -------- | --------------------------------------------------------------- |
| `access`            | `{ view, comment, resolve, moderate }` | required | `accessPolicy.plugins["comments-plugin"]`                       |
| `collections`       | `CollectionEntry[]`                    | required | The only collections whose documents get comments               |
| `globals`           | `string[]`                             | `[]`     | The only globals that get comments                              |
| `enabled`           | `boolean`                              | `true`   | `false` removes endpoints and UI; the collections stay          |
| `usernameFieldPath` | `string`                               | `"name"` | Dot path to the display name on the `admin.user` collection     |
| `tenant`            | `TenantPluginConfig`                   | none     | Multi-tenancy scoping                                           |
| `overrides`         | `{ admin?, hooks?, fields? }`          | none     | Merged admin, appended fields, hooks after the plugin's own     |
| `translations`      | `Translations`                         | none     | Per-locale UI string overrides                                  |

```ts
interface TenantPluginConfig {
  enabled?: boolean; // default false
  collectionSlug?: string; // default "tenants"
  documentTenantField?: string; // default "tenant"
  tenantsArrayField?: { arrayFieldName?: string; arrayTenantFieldName?: string }; // default tenants[].tenant
  userHasAccessToAllTenants?: (user) => boolean; // same function as the multi-tenant plugin
}
```

---

## What the Plugin Adds

1. `comments` and `comment-reads` collections, closed over REST and GraphQL for everyone; only the plugin's endpoints read and write them.
2. Endpoints under `/api/comments-plugin/`: `list`, `create`, `delete`, `resolve`, `mark-read`, `unread-mentions-count`, `mentionable-users`, `document-titles`, `field-labels` (all `POST`), and `GET capabilities`.
3. Field comment badges on the configured collections and globals, and a header button with a comments drawer.
4. Cascade deletes: a deleted document loses its comments; a deleted comment or user loses its read markers.

---

## Rules the server enforces

- The author, tenant, resolver and mention snapshots are set by the server; client values are ignored.
- A comment is created or listed only for a configured target the caller can read with their own access.
- Comments cannot be edited; the author deletes with `comment`, anyone else needs `moderate`.
- With multi-tenancy, a comment's tenant is its document's tenant and a user's tenants come from their record, never the tenant cookie; globals and tenantless documents are for all-tenant users only.
- Mentions: at most 20, only users of `admin.user` in the comment's tenant, one escaped email each, links built from the config's `serverURL`.
- No response or stored snapshot contains an email address.

---

## Pitfalls

- **`access` has no default**: the plugin refuses to start without it.
- **Unlisted collections get nothing**: in 1.x every collection had comments; now only `collections` and `globals` do.
- **`overrides.access` is gone**: access comes only from the policy file.
- **Import map must be regenerated** after adding the plugin, or the admin UI will not appear.
- **`usernameFieldPath` must match the `admin.user` collection**: users without a name show as "Unknown user".

## Further Reading

- Working examples: `./examples.md`
- Full reference and migration from 1.x: the package `README.md`
