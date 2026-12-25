# Ideal CMS — Open-Source Payload CMS Starter with Next.js 15

Production-ready, open-source headless CMS built on [Payload CMS 3](https://payloadcms.com/) and [Next.js 15](https://nextjs.org/) — bundling the [FocusReactive Payload plugins](https://github.com/focusreactive/payload-plugins) and a modular block-based page builder so you can ship marketing sites, blogs, and product platforms in a day.

**Features:**

- **Presets** — multiple pre-configured block configurations to build pages faster.
- **A/B Testing** — native experiments with dynamic % of traffic per variant, controlled inline.
- **Comments** — inline collaboration for content teams and developers, directly on the field.
- **Multi-Language + AI Translation** — one-click AI translations on top of Payload's localization plugin.
- **Scheduled Publishing on Serverless** — works on Vercel and other serverless platforms where Payload's native scheduling can't run.
- **Editorial Review** - pages and posts go through Drafting, Review and Approved, with publishing on hold during review, for editors and AI agents alike.
- **Locale-Scoped Search** — stemmed title and summary matches first, then pgvector semantic matches, in the visitor's active locale.
- **SSO** — OIDC support for Auth0, Keycloak, Okta, and any OIDC-compliant identity provider.
- **Modular Page Builder** — composable, localizable blocks with preset and A/B-experiment hooks.
- **AI Development Ready** — `CLAUDE.md` and `.cursor/rules` ship in-repo so Claude Code, Cursor, and other agents are productive on day one.

## Quick Start

1. Create a new repository from this template and clone it locally.
2. Provision a database — we recommend [Neon](https://console.neon.tech/app) for free, branchable Postgres.
3. Run [Claude Code](https://www.anthropic.com/claude-code) and paste [this setup prompt](./setup_payload_prompt.md) — the agent will configure environment variables, run migrations, and seed sample content.

Prefer manual setup? Jump to [Getting Started](#getting-started).

## About the Project

At [FocusReactive](https://focusreactive.com/) we build projects on different CMSs — Sanity, Storyblok, Strapi, and Payload. Each platform has its own unique features and limitations, and sometimes a project needs a feature one CMS has but another doesn't.

So we decided to build all of that into one open-source project — we call it **Ideal CMS**. The best features from every CMS we've worked with, available as Payload plugins. You can use the project with everything integrated, or install [individual plugins](https://github.com/focusreactive/payload-plugins) to get the features you need. This often helps our clients free up budget for things we believe should be included from day one.

Every plugin works independently in any Payload project. For new projects, we recommend starting from this repository — it combines all of the plugins with the basic setup you'll need to ship.

## Tech Stack

| Layer                | Technology                                                                                 |
| -------------------- | ------------------------------------------------------------------------------------------ |
| CMS                  | [Payload CMS 3](https://payloadcms.com/)                                                   |
| Framework            | [Next.js 15+](https://nextjs.org/) (App Router) + React 19                                 |
| Database             | PostgreSQL · MongoDB · Supabase                                                            |
| Styling              | [Tailwind CSS](https://tailwindcss.com/)                                                   |
| Rich Text            | Lexical Editor                                                                             |
| Internationalization | [next-intl](https://next-intl-docs.vercel.app/) + AI translations                          |
| Authentication       | JWT + OIDC/SSO (Auth0, Keycloak, Okta)                                                     |
| Storage              | Vercel Blob · S3 · Supabase Storage                                                        |
| Deployment           | Optimized for [Vercel](https://vercel.com/), Docker-ready                                  |
| AI Development       | Claude Code · Cursor · agent-ready (`CLAUDE.md`, `.cursor/rules`) |

## AI Development

Ideal CMS ships a curated set of [Claude Code skills](https://docs.claude.com/en/docs/claude-code/skills) under `.claude/skills/`. These auto-activate when you describe a task that matches their domain, so an AI agent (Claude Code, or any other tool that reads the same skill format) gets project-grounded guidance the moment you say "design a new collection" or "audit this page for performance."

Highlights:

- **`payload`** — design Payload schemas the right way: collections, fields, hooks, access control, validation, drafts/versioning, virtual fields, and Local API patterns. Triggers on anything touching `payload.config.ts`, collections, fields, or hooks.
- **`payload-block-extractor`** — when you add a new page block, this skill wires it into the semantic search pipeline (text extraction + indexing) so search stays accurate without manual plumbing.
- **`vercel-react-best-practices`** — Vercel Engineering's 45-rule playbook for React and Next.js performance. Use it to audit pages, refactor components, and tune data fetching.
- **`cache-components`** — proactive guidance for Next.js Cache Components and Partial Prerendering — `'use cache'`, `cacheLife`, `cacheTag`, `updateTag`.
- **`upload-local-image`** — fallback flow for staging local images into Payload's media library through Vercel Blob when the agent can't reach the local filesystem directly.
- **`nextjs-best-practices`**, **`tailwindcss-development`**, **`typescript`** — the everyday craft skills: App Router patterns, Tailwind v4 utilities, and TypeScript style.

Drop a new skill into `.claude/skills/<name>/SKILL.md` and it picks up on the next conversation — no rebuild, no config.

## Plugins

Ideal CMS bundles the [FocusReactive Payload plugins](https://github.com/focusreactive/payload-plugins) — every plugin works standalone in any Payload project, and together they cover the features we believe should be in the box from day one.

### Presets Plugin for Payload CMS

Multiple pre-configured block configurations you can use to build up your pages. It's like having multiple versions of default values — because content teams prefer editing over creating from scratch.

- Package: [`@focus-reactive/payload-plugin-presets`](https://github.com/focusreactive/payload-plugins)
- [![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-presets)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-presets)

### A/B Testing Plugin for Payload CMS

Native experiments with a dynamic percentage of traffic going to each content variant. Control everything from the same page you're working on — page variants, middleware, and analytics adapters included.

- Package: [`@focus-reactive/payload-plugin-ab`](https://github.com/focusreactive/payload-plugins)
- [![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-ab)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-ab)

### Comments Plugin for Payload CMS

A way to collaborate inside the CMS. Inline field comments, mentions, and annotations — helpful for both the content team and developers, letting everyone leave feedback directly inside the admin.

- Package: [`@focus-reactive/payload-plugin-comments`](https://github.com/focusreactive/payload-plugins)
- [![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-comments)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-comments)

### AI Translation Plugin for Payload CMS

Payload already has a localization plugin, so we built a plugin to do AI translations on top of it — fill in every localized field with one click.

- Package: [`@focus-reactive/payload-plugin-translator`](https://github.com/focusreactive/payload-plugins)
- [![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-translator)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-translator)

### Scheduled Publishing Plugin for Payload CMS

Payload CMS natively supports scheduled publishing, but not for serverless platforms like Vercel. Since that's where we deploy most of our projects, we built a plugin that makes it work.

- Package: [`@focus-reactive/payload-plugin-scheduling`](https://github.com/focusreactive/payload-plugins)
- [![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-scheduling)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-scheduling)

### Workflows Plugin for Payload CMS

Approval workflows defined in code.
Pages and blog posts run the Editorial review workflow (`src/lib/plugins/workflows/editorialReview.ts`): the author submits, a site manager or admin takes the review, then approves or requests changes with a reason, and publishing is on hold while the review is open.
Starting a review is optional, so a page without one publishes as before.
Every step is recorded in a history, and AI agents take the same steps through MCP, except the final approval, which is reserved for a person.

- Package: [`@focus-reactive/payload-plugin-workflows`](https://github.com/focusreactive/payload-plugins)
- [![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-workflows)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-workflows)

### Roadmap

Two more plugins we're actively working on — game changers, in our opinion:

- **Releases** — schedule the publication of multiple resources together in [Payload CMS](https://github.com/focusreactive/payload-plugins), so complex launches go out as a single coordinated release with no surprises.
- **Visual Editing** — a UI overlay over your content in preview mode, letting editors jump to the right field with one click instead of hunting through the admin.

Want to influence the roadmap? Open an issue on [`focusreactive/payload-plugins`](https://github.com/focusreactive/payload-plugins) — we read everything.

## Getting Started

### Prerequisites

- Node.js `^18.20.2` or `>=20.9.0`
- pnpm `^9` or `^10`
- A PostgreSQL instance ([Neon](https://neon.tech/) recommended for serverless deployments)

### 1. Install dependencies

```bash
pnpm install
```

### 2. Configure environment variables

Copy the example file and fill in your values:

```bash
cp .env.example .env
```

| Variable                         | Required   | Description                                                                                  |
| -------------------------------- | ---------- | -------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                   | Yes        | PostgreSQL connection string                                                                 |
| `PAYLOAD_SECRET`                 | Except on Neon | Secret key for encrypting Payload data                                                   |
| `NEXT_PUBLIC_SERVER_URL`         | Yes        | Origin of this environment; becomes Payload's `serverURL` and the first trusted CSRF origin |
| `CSRF_TRUSTED_ORIGINS`           | No         | More origins whose cookie requests Payload accepts, comma-separated                          |
| `CRON_SECRET`                    | Outside Vercel | Secret your cron sends to `/api/scheduled-publish/run`; on Vercel a private function publishes on schedule and needs none |
| `BLOB_READ_WRITE_TOKEN`          | Production | Vercel Blob storage token for media uploads                                                  |
| `OPENAI_API_KEY`                 | No         | Enables SEO meta generation, AI translations and semantic search embeddings                  |
| `OIDC_ISSUER`                    | No         | OIDC provider URL for SSO                                                                    |
| `OIDC_CLIENT_ID`                 | No         | OIDC client ID                                                                               |
| `OIDC_CLIENT_SECRET`             | No         | OIDC client secret                                                                           |
| `OIDC_ALLOWED_EMAIL_DOMAINS`     | For SSO    | Email domains that may sign in with SSO, comma-separated                                     |
| `OIDC_ALLOWED_EMAILS`            | For SSO    | Single emails that may sign in with SSO, comma-separated                                     |
| `OIDC_DEFAULT_ROLE`              | No         | Role of an account created on first SSO login: `user`, `author` or `editor` (default)       |
| `OIDC_REDIRECT_URI`              | No         | Callback URL (defaults to `SERVER_URL/api/auth/oidc/callback`)                               |
| `OIDC_USE_PKCE`                  | No         | PKCE is on by default; set `false` only for a provider that rejects it                       |
| `NEXT_PUBLIC_OIDC_PROVIDER_NAME` | No         | Label of the SSO login button; Google and Microsoft issuers get their own name and logo      |
| `MCP_UPLOAD_ALLOWED_HOSTS`       | No         | Hostnames the MCP `uploadImage` tool may download from; uploads by URL are off while empty  |
| `PAYLOAD_MCP_LOCAL_AUTH_BYPASS`  | No         | Development only: `true` lets MCP calls to localhost act as a local admin without a key      |

On Neon the app starts without `PAYLOAD_SECRET`: it derives the secret from the password that Neon generated for the database.
When that password or the secret changes, everyone is signed out and API keys must be created again.
Environments that share a database need the same secret, or an API key made in one does not work in the other.
A Neon preview branch keeps the password of the production branch unless that branch is protected, so previews get the production secret too.
Set `PAYLOAD_SECRET` for Production when people who deploy previews must not reach the production admin.

Each environment needs its own `NEXT_PUBLIC_SERVER_URL`, a preview deployment included: the admin sends its API requests there, and Payload refuses cookie requests from other origins.
On Vercel the deployment's own URLs are trusted for CSRF without listing them.

SSO stays off until the allow-list is set.
The login screen always shows Google and Microsoft buttons; a provider that is not configured answers with a "not connected" message.
It accepts only identities whose email the provider reports as verified and that match the allow-list, on every login.
It never creates an admin: promote accounts in the admin.
Each login carries a state, a nonce and, unless switched off, a PKCE challenge, and the ID token must return the nonce.
An account is matched by the provider's subject (`sub`).
The first SSO login of an account that has no subject yet links it by email and stores the subject; after that the email at the provider no longer matters, and a different subject with the same email is refused.
Run `bun run payload migrate` to add the subject column before deploying.

### 3. Run database migrations

```bash
pnpm payload migrate
```

### 4. Start the dev server

```bash
pnpm dev
```

### 5. Open the admin

Visit [`http://localhost:3333/admin`](http://localhost:3333/admin) and create your first admin user. The frontend uses locale-prefixed routes — `/en/...`, `/es/...`.

## Roles and access

Every rule lives in one file, [`src/access.policy.ts`](./src/access.policy.ts), enforced by `@focus-reactive/payload-plugin-guard`.
The app does not boot when a collection, global, field rule or plugin capability is missing from it.

- `admin` manages everything, including users, roles, raw HTML blocks, jobs, A/B variants and the audit log export.
- `user` (site manager) also manages header, footer, site settings, testimonials, redirects and bulk translation, but not users.
- `author` creates, edits, publishes and deletes pages and global sections.
- `editor` works on the blog: posts, categories, authors and media, and can preview, comment and translate.

Every role sees and takes part in editorial reviews of the documents it may edit; only `admin` and `user` review, and an author never reviews their own work.
Only `admin` and `user` stop a review.

The first account, created on the create-first-user screen, is an admin; every other new account starts as `editor`.
Only an admin can create accounts or change a role, and an admin cannot delete their own account.
Anonymous visitors read only published content, and only through the site: the REST and GraphQL APIs refuse them, except for media, whose files are public anyway.
Draft mode starts only for a signed-in user whom the visual-editing `preview` capability admits (every role by default), at `/next/preview?path=/<path>`.
Route handlers and server actions of the app go through the guard's `route()` and `action()`, with their gate from the policy file, so a new one is authenticated, size-capped and logged like a plugin endpoint.

## License

MIT — free for personal and commercial use.
