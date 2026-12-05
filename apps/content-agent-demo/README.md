# Content Agent Demo

Local Payload CMS app for demonstrating [`payload-content-agent`](https://github.com/focusreactive/payload-content-agent), a schema-aware AI content agent that lives in the Payload admin panel.

Private, local-only.
Not deployed, not published, and shares no code with `apps/cms`.

## What it demonstrates

| Capability | Where to see it |
|---|---|
| Schema introspection (zero config) | Ask the agent what collections exist |
| Block editing | Add or reorder Hero / Content / FAQ / CTA blocks on a page |
| Array-row editing | Add an FAQ item |
| Surgical rich-text editing | Rewrite a paragraph of a post |
| Translation | Translate a page into Spanish (`es`) |
| Bulk find/replace | Replace a URL across all 30 seeded posts |
| Draft-only writes + human review | Every agent write lands as a draft; approve it in the review panel |
| Persistent memory | Ask something, start a new conversation, refer back to it |

## Prerequisites

- Local Postgres 17 with `pgvector`
- GitHub read access to the private `focusreactive/payload-content-agent` repo (the dependency is a pinned git ref)
- An `OPENAI_API_KEY`; one key covers chat, subagents, background memory tasks and embeddings

## Setup

```bash
brew install pgvector
createdb content_agent_demo
psql -d content_agent_demo -c 'CREATE EXTENSION IF NOT EXISTS vector;'

cp .env.example .env    # then fill in PAYLOAD_SECRET, MCP_API_KEY and OPENAI_API_KEY

bun install             # from the repo root
bun run payload migrate
bun run seed
bun run dev
```

Generate `PAYLOAD_SECRET` and `MCP_API_KEY` with `openssl rand -hex 32` each; the seed refuses to run without `MCP_API_KEY`.

Admin: http://localhost:4042/admin, `admin@admin.com` / `admin` (override with `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`).
Editor: `editor@editor.com` / `editor`.
Frontend: http://localhost:4042/en

### Environment variables

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | Payload's Postgres connection, and the agent's memory store (its own `content_agent` schema) |
| `PAYLOAD_SECRET` | Payload's signing secret. Load-bearing, see Gotchas |
| `MCP_API_KEY` | The key the agent sends to `/api/mcp` as `Authorization: Bearer <key>`. Must match the key written by `src/seed.ts` |
| `OPENAI_API_KEY` | Chat, subagents, background memory tasks and embeddings |
| `NEXT_PUBLIC_SERVER_URL` | Base URL used by live-preview URLs and the refresh listener |

## Access

Every access rule lives in `src/access.policy.ts`, which `@focus-reactive/payload-plugin-guard` applies to the whole config through `withAccessPolicy`.
Collections and the global carry no inline `access`; change a rule in the policy file.

Users have a `roles` field:

- `admin` does everything: deletes content, manages users and MCP API keys, runs jobs, and uses the content agent.
- `editor` signs in to the admin, creates and edits posts, pages, authors, categories, media and site settings, drafts included, and previews drafts.
  An editor cannot delete content, cannot use the content agent, cannot see MCP API keys, and cannot change their own roles.
- A user with no role cannot sign in to the admin and reads like an anonymous visitor.
- Anonymous visitors read published posts, pages and site settings, plus media, authors and categories.

Only admins may use the content agent, because its MCP transport writes with the shared MCP API key's grants, whoever is chatting.
The agent's own routes under `/api/content-agent/*` and the MCP route `/api/mcp` are listed in the policy's `allowedEndpoints`.

`/next/preview` turns on draft mode only for a signed-in admin user, and the frontend reads drafts with that user's access, so draft mode alone shows nothing new.

The `user_roles` migration gives every user that exists when it runs the `admin` role, because before it every user had full access.
After upgrading an existing database, run `bun run payload migrate` and demote users in the admin as needed.

## Test it

```bash
bun run test
```

The integration test creates a temporary database on the local Postgres server at `127.0.0.1:5432` (override with `TEST_POSTGRES_SERVER_URL`, which must point at a local host), runs the migrations, and drops the database afterwards.
It checks through real API requests that anonymous callers and users without a role see only published content and are refused writes, MCP API keys and the content agent, that an editor cannot delete content or grant itself a role, and that `/api/mcp` refuses an unknown key.
It needs no OpenAI key and sends no requests to OpenAI.

## Gotchas

- **The agent dependency uses `www.github.com`, deliberately.**
  bun 1.3.14 rewrites canonical `github:owner/repo` and `git+https://github.com/...` specs to the unauthenticated `api.github.com/.../tarball/...` endpoint, which 404s on private repos, and it ignores `GITHUB_TOKEN`, `GH_TOKEN` and `BUN_CONFIG_TOKEN`.
  The non-canonical `www.github.com` host forces bun down the `git clone` path, which uses your local git credential helper.
  Do not "fix" it back to `github:`; install will break.
  The SHA is still pinned.
- **`PAYLOAD_SECRET` is load-bearing.**
  The MCP plugin stores only `HMAC-SHA256(PAYLOAD_SECRET, key)` as `apiKeyIndex`, so changing the secret invalidates the seeded MCP key.
  Re-run `bun run seed`.
- **New collections are not auto-granted.**
  Adding a collection requires enabling it in `mcpPlugin({ collections })` **and** granting it on the API key (add it to `keyData` in `src/seed.ts` and re-seed), and giving it an entry in `src/access.policy.ts`, or the app refuses to boot.
  Without the grant the agent sees the collection in the schema but has no `create` tool for it.
  A server restart is required either way, because the agent caches the MCP tool list per process.
- **`experimentalTools` is deliberately not enabled.**
  In development it exposes `createCollection`/`updateCollection`/`deleteCollection`/`updateConfig`, which write and delete real `.ts` source files.
  The agent exposes every registered MCP tool unwrapped, so these must stay off.
- **`delete` grants are on.**
  `delete*` MCP tools reach the agent with no draft-forcing, no destructive-update gate, and no changeset recording.
  Re-run `bun run seed` to restore content.
- **Without pgvector** the agent still runs with temporal memory, LTM and present-state; only semantic recall is disabled.
  Installing the extension later self-heals on the next boot.
- **Agent version is pinned** to `#6562e94fbbdf`.
  Bump the SHA in `package.json` to pick up agent fixes.
- **Migrations are explicit** (`push: false`).
  Edit config, then `bun run generate:types`, then `bun run payload migrate:create`, then `bun run payload migrate`.
