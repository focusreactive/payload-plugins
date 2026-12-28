# Payload CMS plugins

Open-source plugins for Payload CMS.
They cover visual editing and live preview for Next.js and static sites, a simpler page-building UI, an audit log and editorial workflows that include AI agents working through MCP, A/B testing, analytics, SEO, presets, comments, AI translation and scheduled publishing.
Add one to an existing project, or start from Ideal CMS, the full starter in [`apps/cms`](./apps/cms), set up with Payload 3, Next.js 16 and Postgres.

## About the Ideal CMS project

Headless CMS SaaS gets expensive fast - you pay per seat, per language, per request, and hit limits as you grow. Ideal CMS is a self-hosted alternative: Payload as the foundation, extended with the plugins in this repo, plus the boilerplate every project needs - a block-based page builder, locale-scoped semantic search, SSO, deployment config. No license, no vendor lock-in. Use one plugin standalone, or the whole starter - same code either way.

## Quick Start

Scaffold the **Ideal CMS** starter into a standalone repo:

```bash
npx create-ideal-cms new-cms-project
```

Interactive prompts collect a project name, brand color, Postgres URL, and optional OpenAI / Vercel Blob tokens. The scaffolder copies [`apps/cms`](./apps/cms), installs dependencies, and initializes git.

To add an individual plugin to an existing Payload project, see the install command under each plugin below. To try the plugins locally first, see [Run Demo Locally](#run-demo-locally).

## Packages Overview

| Package                                                                             | Version                                                                                                                                                   | Description                                                                       |
| ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| [`@focus-reactive/payload-plugin-ab`](./packages/payload-plugin-ab)                 | [![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-ab)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-ab)                 | A/B testing plugin — page variants, middleware, analytics adapters                |
| [`@focus-reactive/payload-plugin-analytics`](./packages/payload-plugin-analytics)   | [![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-analytics)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-analytics)   | Analytics plugin — GA4 dashboard in the admin, client tracking, optional A/B tab  |
| [`@focus-reactive/payload-plugin-seo`](./packages/payload-plugin-seo)               | [![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-seo)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-seo)               | SEO plugin — live Yoast analysis in the editor, SERP preview, zero DB fields      |
| [`@focus-reactive/payload-plugin-presets`](./packages/payload-plugin-presets)       | [![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-presets)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-presets)       | Presets plugin — save and apply reusable block configurations                     |
| [`@focus-reactive/payload-plugin-comments`](./packages/payload-plugin-comments)     | [![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-comments)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-comments)     | Comments plugin — inline field comments, mentions, annotations, and collaboration |
| [`@focus-reactive/payload-plugin-translator`](./packages/payload-plugin-translator) | [![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-translator)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-translator) | AI translation plugin — one-click translations on top of Payload's localization   |
| [`@focus-reactive/payload-plugin-scheduling`](./packages/payload-plugin-scheduling) | [![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-scheduling)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-scheduling) | Schedule publication plugin — schedule documents to publish at a future date      |
| [`@focus-reactive/payload-plugin-html-preview`](./packages/payload-plugin-html-preview) | [![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-html-preview)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-html-preview) | HTML preview plugin — live preview and click-to-edit for static and template-rendered sites |
| [`@focus-reactive/payload-plugin-netlify-deploy`](./packages/payload-plugin-netlify-deploy) | [![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-netlify-deploy)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-netlify-deploy) | Netlify deploy plugin — build, preview and publish Netlify sites from the admin, with the live build log |
| [`@focus-reactive/payload-plugin-visual-editing`](./packages/payload-plugin-visual-editing) | [![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-visual-editing)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-visual-editing) | Visual editing plugin — click-to-edit overlays on your Next.js frontend that deep-link into the admin field |
| [`@focus-reactive/payload-plugin-stacked-editing`](./packages/payload-plugin-stacked-editing) | [![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-stacked-editing)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-stacked-editing) | Stacked editing plugin - nested blocks and arrays open in layered panels with breadcrumbs, built on Payload drawers |
| [`@focus-reactive/payload-plugin-audit-log`](./packages/payload-plugin-audit-log) | [![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-audit-log)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-audit-log) | Audit log plugin — read-only log of who changed what and when, sign-ins, API keys and AI agents, CSV / NDJSON export |
| [`@focus-reactive/payload-plugin-workflows`](./packages/payload-plugin-workflows) | [![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-workflows)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-workflows) | Workflows plugin — editorial stages, actions, guards and effects defined in code, run by editors and agents alike |
| [`@focus-reactive/payload-plugin-content-agent`](./packages/payload-plugin-content-agent) | [![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-content-agent)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-content-agent) | Content agent plugin — an AI chat in the admin that finds, writes, edits and translates content |


## A/B Testing Plugin for Payload CMS

[a/b variations demo](https://github.com/user-attachments/assets/a22b2abe-bd4f-4350-a0cc-e2628977d8fd)

Native experiments with a dynamic percentage of traffic going to each content variant. Control everything from the same page you're working on — page variants, middleware, and analytics adapters included.

```bash
npm install @focus-reactive/payload-plugin-ab
yarn add @focus-reactive/payload-plugin-ab
pnpm add @focus-reactive/payload-plugin-ab
bun add @focus-reactive/payload-plugin-ab
```

- Package: [`@focus-reactive/payload-plugin-ab`](./packages/payload-plugin-ab)
- [![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-ab)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-ab)

## Analytics Plugin for Payload CMS

[analytics demo](https://github.com/user-attachments/assets/32096982-16db-4dd8-8468-ff3e08ba49de)

A full GA4-backed analytics dashboard right inside the Payload admin — KPIs, traffic, top pages/sources/events, devices, geography, sessions, journeys, and lead-action conversions. GA4 stays the source of truth (nothing touches your database), and a tiny client tracking layer fires page views and conversion events for you. Includes an optional A/B analytics tab that pairs with the A/B testing plugin.

```bash
npm install @focus-reactive/payload-plugin-analytics
yarn add @focus-reactive/payload-plugin-analytics
pnpm add @focus-reactive/payload-plugin-analytics
bun add @focus-reactive/payload-plugin-analytics
```

- Package: [`@focus-reactive/payload-plugin-analytics`](./packages/payload-plugin-analytics)
- [![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-analytics)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-analytics)

## SEO Plugin for Payload CMS

[seo analysis demo](https://github.com/user-attachments/assets/5e919329-f2cf-4ffa-8221-e21e11fad3c7)

Real-time SEO analysis right inside the document editor, powered by Yoast. A button in the editor toolbar opens a drawer that reads your unsaved form values and runs the full Yoast engine in the browser — keyphrase optimization, on-page checks, readability, inclusive language, content vitals, and a live Google SERP preview. Nothing touches your database: zero new fields, collections, or globals.

```bash
npm install @focus-reactive/payload-plugin-seo
yarn add @focus-reactive/payload-plugin-seo
pnpm add @focus-reactive/payload-plugin-seo
bun add @focus-reactive/payload-plugin-seo
```

- Package: [`@focus-reactive/payload-plugin-seo`](./packages/payload-plugin-seo)
- [![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-seo)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-seo)

## Presets Plugin for Payload CMS

[presets demo](https://github.com/user-attachments/assets/949530c8-8382-482f-af3e-77ee6490cc18)

Multiple pre-configured block configurations you can use to build up your pages. It's like having multiple versions of default values — because content teams prefer editing over creating from scratch.

```bash
npm install @focus-reactive/payload-plugin-presets
yarn add @focus-reactive/payload-plugin-presets
pnpm add @focus-reactive/payload-plugin-presets
bun add @focus-reactive/payload-plugin-presets
```

- Package: [`@focus-reactive/payload-plugin-presets`](./packages/payload-plugin-presets)
- [![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-presets)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-presets)

## Comments Plugin for Payload CMS

[comments demo](https://github.com/user-attachments/assets/cf7bfe76-63a6-435d-8921-1144dda4cf84)

A way to collaborate inside the CMS. Inline field comments, mentions, annotations — helpful for both the content team and developers, letting everyone leave feedback directly inside the admin.

```bash
npm install @focus-reactive/payload-plugin-comments
yarn add @focus-reactive/payload-plugin-comments
pnpm add @focus-reactive/payload-plugin-comments
bun add @focus-reactive/payload-plugin-comments
```

- Package: [`@focus-reactive/payload-plugin-comments`](./packages/payload-plugin-comments)
- [![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-comments)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-comments)

## AI Translation Plugin for Payload CMS

[ai translation demo](https://github.com/user-attachments/assets/bb25cd10-7574-4ba6-9f3c-20844090bf0f)

Payload already has a localization plugin, so we built a plugin to do AI translations on top of it — fill in every localized field with one click. Pluggable providers (OpenAI included), bulk translation from list view, and full Lexical rich-text support.

```bash
npm install @focus-reactive/payload-plugin-translator
yarn add @focus-reactive/payload-plugin-translator
pnpm add @focus-reactive/payload-plugin-translator
bun add @focus-reactive/payload-plugin-translator
```

- Package: [`@focus-reactive/payload-plugin-translator`](./packages/payload-plugin-translator)
- [![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-translator)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-translator)

## AI Content Agent for Payload CMS

![An editor asks the agent to shorten a meta description and reviews the change](https://raw.githubusercontent.com/focusreactive/payload-plugins/main/packages/payload-plugin-content-agent/docs/assets/demo.gif)

A chat panel in the Payload admin. Editors ask in plain language to find, write, edit and translate content. The agent reads your schema, works with the rights of the editor, and saves its changes as drafts that the editor reviews.

```bash
npm install @focus-reactive/payload-plugin-content-agent
yarn add @focus-reactive/payload-plugin-content-agent
pnpm add @focus-reactive/payload-plugin-content-agent
bun add @focus-reactive/payload-plugin-content-agent
```

- Package: [`@focus-reactive/payload-plugin-content-agent`](./packages/payload-plugin-content-agent)
- [![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-content-agent)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-content-agent)

## Scheduled Publishing Plugin for Payload CMS

[publish scheduling demo](https://github.com/user-attachments/assets/42efbc3a-6e6f-42cd-a7ad-563b162f86af)

Payload CMS natively supports scheduled publishing, but not for serverless platforms like Vercel. Since that's where we deploy most of our projects, we built a plugin that makes it work.

```bash
npm install @focus-reactive/payload-plugin-scheduling
yarn add @focus-reactive/payload-plugin-scheduling
pnpm add @focus-reactive/payload-plugin-scheduling
bun add @focus-reactive/payload-plugin-scheduling
```

- Package: [`@focus-reactive/payload-plugin-scheduling`](./packages/payload-plugin-scheduling)
- [![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-scheduling)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-scheduling)

## HTML Preview Plugin for Payload CMS

Live preview and click-to-edit for frontends that are not a React app — static site generators, template engines, anything that renders HTML. The CMS asks the site to render the document with its own templates, unsaved edits included, and shows it in the admin; a click on a block opens it in the form, tabs and collapsed rows included, and a focused field highlights its block.

```bash
npm install @focus-reactive/payload-plugin-html-preview
yarn add @focus-reactive/payload-plugin-html-preview
pnpm add @focus-reactive/payload-plugin-html-preview
bun add @focus-reactive/payload-plugin-html-preview
```

- Package: [`@focus-reactive/payload-plugin-html-preview`](./packages/payload-plugin-html-preview)
- [![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-html-preview)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-html-preview)

## Netlify Deploy Plugin for Payload CMS

A frontend on Netlify only changes when it is rebuilt. This plugin puts that step in the Payload admin: a Publish button beside Save that builds the site, streams the Netlify build log into a drawer, locks while a build runs and shows why one failed — for one site, or a CMS that feeds dozens.

```bash
npm install @focus-reactive/payload-plugin-netlify-deploy
yarn add @focus-reactive/payload-plugin-netlify-deploy
pnpm add @focus-reactive/payload-plugin-netlify-deploy
bun add @focus-reactive/payload-plugin-netlify-deploy
```

- Package: [`@focus-reactive/payload-plugin-netlify-deploy`](./packages/payload-plugin-netlify-deploy)
- [![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-netlify-deploy)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-netlify-deploy)

## Visual Editing Plugin for Payload CMS

[visual editing demo](https://github.com/user-attachments/assets/f2ba7c85-572a-4de4-8c9a-5cd86561dc91)

Click-to-edit for React/Next.js frontends. Draft content read through the Local API carries invisible field-path markers (Vercel stega); a frontend overlay turns them into Edit badges, and a click opens the exact document and field in the admin — tabs, collapsibles and array rows expanded, the input scrolled into view and focused. Works in Live Preview and in a separate tab. Optional instant preview shows text typed in the admin before it is saved, and editing on the page lets editors change text, rich text and images right in the preview. The package README has an AI prompt that wires it into an existing project.

```bash
npm install @focus-reactive/payload-plugin-visual-editing
yarn add @focus-reactive/payload-plugin-visual-editing
pnpm add @focus-reactive/payload-plugin-visual-editing
bun add @focus-reactive/payload-plugin-visual-editing
```

- Package: [`@focus-reactive/payload-plugin-visual-editing`](./packages/payload-plugin-visual-editing)
- [![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-visual-editing)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-visual-editing)

## Stacked Editing Plugin for Payload CMS

[stacked editing demo](https://github.com/user-attachments/assets/17bc6f54-fabc-46b0-881a-1fa95bf9d42b)

Nested content without endless accordions. Clicking an array or blocks row opens it in a panel layered on top of the previous one, with breadcrumbs to jump between levels, at any depth. Payload's own fields, validation, permissions and drawers stay as they are; only where a row's fields are shown changes.

```bash
npm install @focus-reactive/payload-plugin-stacked-editing
yarn add @focus-reactive/payload-plugin-stacked-editing
pnpm add @focus-reactive/payload-plugin-stacked-editing
bun add @focus-reactive/payload-plugin-stacked-editing
```

- Package: [`@focus-reactive/payload-plugin-stacked-editing`](./packages/payload-plugin-stacked-editing)
- [![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-stacked-editing)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-stacked-editing)

## Audit Log Plugin for Payload CMS

[audit log demo](https://github.com/user-attachments/assets/3f02ec0e-cfbd-4a9f-8bc5-94e291e9f63b)

Who changed what and when. Every create, update, delete, publish and version restore of documents and globals, plus sign-ins, failed sign-ins and password resets, lands in a read-only collection with the actor (user, API key, MCP agent, script), the paths of the changed fields — never their values — IP and User-Agent. Events are written in the same transaction as the change, the site's reads are not affected, and the admin list exports the current filter to CSV or NDJSON.

```bash
npm install @focus-reactive/payload-plugin-audit-log
yarn add @focus-reactive/payload-plugin-audit-log
pnpm add @focus-reactive/payload-plugin-audit-log
bun add @focus-reactive/payload-plugin-audit-log
```

- Package: [`@focus-reactive/payload-plugin-audit-log`](./packages/payload-plugin-audit-log)
- [![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-audit-log)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-audit-log)

## Workflows Plugin for Payload CMS

[workflows demo](https://github.com/user-attachments/assets/94a56216-e1c4-466b-b096-2608d50be38e)

![Workflow drawer](https://raw.githubusercontent.com/focusreactive/payload-plugins/main/packages/payload-plugin-workflows/docs/drawer.png)

The editorial process as code, next to the content: stages, actions, transitions and guards in TypeScript. An indicator next to Save and Publish opens a drawer with whose turn it is, the actions they may take and the history, and a dashboard widget shows what waits on each editor. Guards hold publishing until review is done, for the admin and every API, and AI agents move workflows through MCP or AI SDK tools with the same permissions as the user behind them.

![The author starts Editorial review and submits the page; the reviewer takes the review, Publish is refused while it is on hold, the reviewer approves and Publish goes through](https://raw.githubusercontent.com/focusreactive/payload-plugins/main/packages/payload-plugin-workflows/docs/flow.gif)

```bash
npm install @focus-reactive/payload-plugin-workflows
yarn add @focus-reactive/payload-plugin-workflows
pnpm add @focus-reactive/payload-plugin-workflows
bun add @focus-reactive/payload-plugin-workflows
```

- Package: [`@focus-reactive/payload-plugin-workflows`](./packages/payload-plugin-workflows)
- [![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-workflows)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-workflows)

## Run Demo Locally

This repo ships two ready-to-run Payload apps:

- [`apps/dev`](./apps/dev) — minimal sandbox with every plugin wired up, backed by SQLite. Use this to try the plugins or hack on them.
- [`apps/cms`](./apps/cms) — full **Ideal CMS** starter on Postgres (block-based page builder, SSO, semantic search, AI translations). See [`apps/cms/README.md`](./apps/cms/README.md) for setup, or scaffold a standalone copy with `npx create-ideal-cms`.

The steps below cover the `apps/dev` sandbox.

### Prerequisites

- [Bun](https://bun.sh/) installed
- Node.js `^18.20.2` or `>=20.9.0`

### Steps

1. **Clone the repository**

   ```bash
   git clone https://github.com/focusreactive/payload-plugins.git
   cd payload-plugins
   ```

2. **Install dependencies**

   ```bash
   bun install
   ```

3. **Configure environment variables**

   Create `apps/dev/.env` with the required values:

   ```bash
   cat > apps/dev/.env <<EOF
   DATABASE_URL=file:./dev.db
   PAYLOAD_SECRET=replace-me-with-any-random-string
   EOF
   ```

4. **Start the dev server**

   ```bash
   bun run dev
   ```

5. **Open the admin panel**

   Visit [http://localhost:4040/admin](http://localhost:4040/admin) and create your first admin user. Every plugin in this repo will be loaded and ready to try.

## Contributing

Let's grow the Payload CMS ecosystem together. Issues, discussions, and PRs are all welcome.

## About

Built and maintained by [FocusReactive](https://focusreactive.com/), a headless CMS and eCommerce engineering agency. We build on Payload for clients and ship what we needed on those projects back here - see [Ideal CMS](https://focusreactive.com/ideal-cms/) for the full picture, or [talk to us](https://focusreactive.com/#contacts) about a Payload build or migration.

## Maintainers

Maintained by [FocusReactive](https://github.com/focusreactive). [@ChiefCreator](https://github.com/ChiefCreator) and [@SearheiParkhamchuk](https://github.com/SearheiParkhamchuk) are the main maintainers; [@dogfrogfog](https://github.com/dogfrogfog) is a secondary maintainer. See [CODEOWNERS](.github/CODEOWNERS) for reviewers on pull requests.

## License

[MIT](./LICENSE)
