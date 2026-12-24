# multi-tenancy-demo

A minimal Payload + Next.js app that demonstrates the official [`@payloadcms/plugin-multi-tenant`](https://payloadcms.com/docs/plugins/multi-tenant) in isolation: tenant scoping, the admin tenant selector, tenant-scoped user access, and a small themed frontend preview.
The two demo tenants are **OpenAI** and **Anthropic**, each with its own brand colors.

## What it shows

- A **`tenants`** collection, where each document is one isolated tenant.
- A tenant-scoped **`pages`** collection with a per-tenant `slug`.
  The plugin injects a `tenant` field (made visible here via `debug: true`) and filters the admin list view by the selected tenant.
- **Per-tenant access:** the plugin adds a `tenants` array to `users`.
  The seeded admin sees every tenant, so the selector can switch, while each editor sees only the tenants listed on their account.
- **Tenant isolation in the URL:** pages open at `/<tenant>/<slug>`.
  The same slug (`home`, `products`) exists under both tenants and resolves to different content.
  A slug that only exists for one tenant (`/openai/research`, `/anthropic/safety`) returns a **404** under the other, because the query is scoped to the active tenant.
- **Per-tenant theming:** a hardcoded minimalistic header and footer plus a hero, styled with each tenant's brand palette and logo (OpenAI is blue to violet on white, Anthropic is coral on cream).
  See `src/lib/themes.ts` and the brand SVGs in `public/`.
- **Live Preview** (`@payloadcms/live-preview-react`): editing a page in the admin opens a side-by-side preview of `/<tenant>/<slug>`, and saving refreshes the frontend route via `RefreshRouteOnSave`.
- **Visual editing** (`@focus-reactive/payload-plugin-visual-editing`): in the Live Preview panel, flip the floating toggle to **Hover** or **Always** and editable text gets a click-to-edit badge that deep-links back into the admin field.
  It is only active for draft content inside the preview iframe.

## Access

Every access rule lives in `src/access.policy.ts`, which `@focus-reactive/payload-plugin-guard` applies to the whole config through `withAccessPolicy`.
Collections carry no inline `access`; change a rule in the policy file.

Users have a `roles` field:

- `admin` sees and edits every tenant, manages users and tenants, and runs jobs.
- `editor` signs in to the admin and creates, reads, edits, previews and deletes pages of the tenants listed on their own account, drafts included.
  An editor reads and updates only their own user record and cannot change their own roles or tenants.
  A page cannot be created in, or moved to, a tenant the editor does not belong to.
- A user with no role cannot sign in to the admin and reads like an anonymous visitor.
- Anonymous visitors read the tenant list and published pages only.

`/next/preview` turns on draft mode only for a signed-in admin user, and the frontend reads drafts with that user's access.

The plugin's `GET /api/tenants/populate-tenant-options` endpoint is removed, because the guard refuses collection-level endpoints.
The admin tenant selector still gets its options when the admin renders; only its client-side refresh is gone.

## Run it

```bash
# from the repo root
bun install

# from this app
cd apps/multi-tenancy-demo
cp .env.example .env          # set PAYLOAD_SECRET to any value
bun run seed                  # creates 2 tenants, their pages, and 3 users
bun run dev                   # http://localhost:4041
```

The seed creates the first admin directly and does everything else as that admin, through the access policy.
A database seeded before the `roles` field existed has an admin without a role; delete the `.db` file named in `DATABASE_URL` and seed again.

## Test it

```bash
bun run test
```

The integration test boots the real config on a temporary SQLite file and checks, through real API requests, that anonymous callers and users without a role are refused, and that an editor of one tenant cannot read or write another tenant's pages.

## Users (seeded)

| Role   | Email                | Password    | Tenants            |
| ------ | -------------------- | ----------- | ------------------ |
| Admin  | `admin@admin.com`    | `admin`     | OpenAI + Anthropic |
| Editor | `user@openai.com`    | `openai`    | OpenAI             |
| Editor | `user@anthropic.com` | `anthropic` | Anthropic          |

Admin credentials are overridable via `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`.

## Switching tenants

1. Open the admin panel at `http://localhost:4041/admin`.
2. Log in as `admin@admin.com`.
   The **tenant selector** at the top of the nav lists both tenants.
   Pick one, and the **Pages** list shows only that tenant's pages.
   Log in as an editor instead and you are locked to their tenant.
3. Visit the frontend at `http://localhost:4041/`, open a tenant to see its themed pages, click a page to open it, and try the **Tenant isolation** links to watch a foreign slug 404.

## Live Preview and visual editing

1. In the admin, open any **Pages** document and open the **Live Preview** side panel.
   It loads `/<tenant>/<slug>` through `/next/preview`, so the frontend renders in Next.js draft mode.
2. Edit a field and **Save**, and the preview refreshes to show the change.
3. Flip the floating visual-editing toggle (bottom of the preview) to **Hover** or **Always**.
   Editable text shows an outline and an **Edit** badge, and clicking it focuses that field back in the admin form.
4. Pages have drafts enabled, so the public frontend shows the **published** version and the preview shows your draft version.

## Notes

- SQLite-backed (`@payloadcms/db-sqlite`) for a zero-setup local demo.
- Private (`"private": true`), so it is excluded from the release pipeline.
- The `content` field is a `textarea` (auto-overlayable).
  If you switch it to `richText`, wrap the renderer with `withVisualEditingPath` per the plugin's README so the Edit badge attaches.
