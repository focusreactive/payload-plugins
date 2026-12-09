# Ideal CMS: create a Payload CMS project

`create-ideal-cms`

[![npm](https://img.shields.io/npm/v/create-ideal-cms)](https://www.npmjs.com/package/create-ideal-cms)

`create-ideal-cms` is a CLI that scaffolds a Payload CMS monorepo on Next.js, Turborepo, bun workspaces and Postgres, with the `@focus-reactive` plugins already configured.
The project is a copy of the reference app in [`focusreactive/payload-plugins`](https://github.com/focusreactive/payload-plugins), with its access policy and the plugin versions released together with that template.

## Features

- Copies `apps/cms`, a Payload and Next.js app, together with the Turborepo and bun workspace setup of the source monorepo.
- Replaces every published plugin package with its npm release, pinned to the exact version released from the same revision as the template.
- Keeps `apps/cms/src/access.policy.ts` and the `withAccessPolicy` wrapping of the Payload config, so the project starts with the reference app's access policy.
- Generates `PAYLOAD_SECRET` and `CRON_SECRET` from 32 random bytes each, and writes them only to `apps/cms/.env`, readable by its owner only.
  The CLI never prints them.
- Applies your brand color as a `--color-primary` overlay in `packages/tailwind-config/base.css`.
- Uses the template from the release tag of the CLI version you run, from any branch, tag or sha with `--ref`, or from a local checkout with `--from-local`.
  The ref is resolved to a full commit sha through the GitHub API and the template is downloaded by that sha, so the code you receive is the commit that was resolved.
  The scaffold stops with an error when the ref does not resolve, or when a plugin version of the template is not on npm, instead of falling back to another version.
- Quotes values in `apps/cms/.env` so that dotenv reads them back unchanged.

## Requirements

- Node 18.20.0 or later to run the CLI.
- A Postgres connection string (`DATABASE_URL`).

## Quick start

```bash
npx create-ideal-cms my-app
# or
npm create ideal-cms my-app
```

You'll be prompted for:

- Project name, also used as the target directory
- Primary brand color (hex)
- Postgres connection string (`DATABASE_URL`)
- Public server URL (`NEXT_PUBLIC_SERVER_URL`)
- Optional: OpenAI key, Vercel Blob token, OIDC SSO credentials with the email domains allowed to sign in. SSO stays off without them.
- Whether to run an initial database migration after install, which needs `DATABASE_URL` to be reachable
- Whether to initialize a git repository
- Package manager: `bun`, `pnpm`, `npm` or skip

Draft preview needs no secret.
It starts only for a signed-in admin user whom the access policy lets preview.

## What you get

The output mirrors the [`focusreactive/payload-plugins`](https://github.com/focusreactive/payload-plugins) monorepo, minus the published package sources, the demo apps and the plugin dev sandbox:

```
my-app/
├── apps/
│   └── cms/                  # Payload + Next.js app
├── packages/
│   ├── payload-plugin-guard/ # access policy runtime, until it is published
│   ├── security-check/       # `check-security` static checker
│   ├── tailwind-config/
│   └── typescript-config/
├── .github/workflows/
│   └── cleanup-neon-preview-branch.yml # deletes the Neon preview branch when a PR closes
├── turbo.json
├── package.json              # bun workspaces
└── …
```

Every package of the source monorepo that is published to npm, which means it is not `"private": true`, is removed, and `apps/cms` depends on its npm release instead.
The versions are pinned to the exact versions released from the same revision as the template.
A fresh project always starts on the plugins that match its code, and stays independent afterwards.
If a version isn't on npm yet, the scaffold stops with an error.
Private workspace packages stay in the project as local workspace packages.

The source monorepo's other GitHub workflows are release machinery and are not copied.
`cleanup-neon-preview-branch.yml` is: the Neon and Vercel integration creates a `preview/<branch>` database branch for every preview deployment and removes it only when Vercel removes that deployment, which can take months.
The workflow deletes that branch when the pull request closes.
It needs the repository secrets `NEON_PROJECT_ID` and `NEON_API_KEY`, which the integration does not set in GitHub; without them the job skips instead of failing.

`@focus-reactive/payload-plugin-guard` follows the same rule.
While it is private it ships as `packages/payload-plugin-guard` and `apps/cms` depends on it as `workspace:*`.
From the first template revision in which it is published, the CLI drops its source and pins its npm release like any other plugin, with no change to the CLI.

## Flags

```
npx create-ideal-cms [name] [--ref <git-ref>] [--from-local <path>]
```

- `--ref`: GitHub branch, tag or sha of the source monorepo to template from.
  Defaults to `create-ideal-cms@<version>`, the release tag of the CLI version you run, so the template is the revision that CLI was released with.
  Pass `--ref main` to template from the tip of `main` instead.
- `--from-local`: use a local checkout of `focusreactive/payload-plugins` instead of fetching from GitHub.
  The path is resolved against the current working directory.
  See [Local development](#local-development).

## Customization

The CLI applies a brand color by appending a `--color-primary` overlay to `packages/tailwind-config/base.css`.
To go further:

- Change the full token palette in `packages/tailwind-config/base.css`.
- Update collections, globals, and blocks under `apps/cms/src/`, and give each new collection or global an entry in `apps/cms/src/access.policy.ts`.
- Add or remove plugins in `apps/cms/src/lib/plugins/index.ts`.

## Local development

The CLI lives at `packages/create-ideal-cms/` inside the source monorepo.
To test changes without publishing, scaffold from a local checkout:

```bash
# From inside the monorepo:
cd packages/create-ideal-cms
bun run test:local            # builds, cds to a fresh temp dir, runs --from-local ../..

# Or scaffold into a directory you choose:
cd /tmp
node /path/to/payload-plugins/packages/create-ideal-cms/dist/index.js my-app \
  --from-local /path/to/payload-plugins
```

`--from-local` copies the local repo instead of fetching the GitHub tarball, and skips `node_modules`, `.next`, `.turbo`, `dist` and `.git`.
Unpublished changes to `apps/cms` or the workspace packages appear in the scaffold output.

`bun run test` covers the pruning, the GitHub download and the secret generation.
The download test runs against a local HTTP server, with no network access.
It also scaffolds this repository itself and fails when the template and the CLI drift apart:

- a `workspace:` dependency on a package the scaffold drops;
- an import in `apps/cms` of a package it does not declare;
- a `.env` key the CLI writes that `apps/cms/.env.example` does not document;
- a difference between the keys `.env.example` documents and the ones `apps/cms/src` reads.

### Global link (optional)

```bash
cd packages/create-ideal-cms
bun run build
bun link
# now from anywhere:
create-ideal-cms my-app --from-local /path/to/payload-plugins
```

## FAQ

### How do I create a new Payload CMS project with the FocusReactive plugins?

Run `npx create-ideal-cms my-app` and answer the prompts.
The CLI copies the reference app, pins the plugin versions released with it, writes `apps/cms/.env` and can install dependencies and run the first migration.

### Which database does the project use?

Postgres.
The CLI asks for a Postgres connection string as `DATABASE_URL`.
See [Quick start](#quick-start).

### Can I scaffold from the latest `main` instead of a release?

Yes, pass `--ref main`.
Without `--ref`, the CLI uses the release tag of the version you run.
See [Flags](#flags).

### Does the project stay linked to the template after it is created?

No.
Plugins are npm dependencies pinned to exact versions, and the rest of the code is a copy you own and change.

### Do I need an OpenAI key, Vercel Blob or SSO to start?

No.
All three are optional prompts, and SSO stays off until you set its OIDC credentials.

## Ideal CMS and more plugins

Ideal CMS and its plugins are maintained by [FocusReactive](https://focusreactive.com/) in the [payload-plugins repository](https://github.com/focusreactive/payload-plugins).
Read more about Ideal CMS at [focusreactive.com/ideal-cms](https://focusreactive.com/ideal-cms/).
