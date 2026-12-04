# Ideal CMS: create a Payload CMS project

`create-ideal-cms`

[![npm](https://img.shields.io/npm/v/create-ideal-cms)](https://www.npmjs.com/package/create-ideal-cms)

`create-ideal-cms` is a CLI that scaffolds a Payload CMS monorepo (Next.js, Turborepo, bun workspaces, Postgres) with the `@focus-reactive` plugins already configured.
The project is a copy of the reference app in [`focusreactive/payload-plugins`](https://github.com/focusreactive/payload-plugins), with its access policy, pinned to the plugin versions released with that template.

## Features

- Copies `apps/cms`, a Payload and Next.js app, together with the Turborepo and bun workspace setup of the source monorepo.
- Replaces every published plugin package with its npm release, pinned to the exact version released from the same revision as the template.
- Keeps `apps/cms/src/access.policy.ts` and the `withAccessPolicy` wrapping of the Payload config, so the project starts with the reference app's access policy.
- Generates `PAYLOAD_SECRET` and `CRON_SECRET` from 32 random bytes each, and writes them only to `apps/cms/.env`, readable by its owner only.
- Applies your brand color as a `--color-primary` overlay in `packages/tailwind-config/base.css`.
- Templates from the release tag of the CLI version you run, or from any branch, tag or sha with `--ref`, or from a local checkout with `--from-local`.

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

- Project name (also used as the target directory)
- Primary brand color (hex)
- Postgres connection string (`DATABASE_URL`)
- Public server URL (`NEXT_PUBLIC_SERVER_URL`)
- Optional: OpenAI key, Vercel Blob token, OIDC SSO credentials with the email domains allowed to sign in (SSO stays off without them)
- Whether to run an initial database migration after install (it needs `DATABASE_URL` to be reachable)
- Whether to initialize a git repository
- Package manager (`bun` / `pnpm` / `npm` / skip)

`PAYLOAD_SECRET` and `CRON_SECRET` are generated for every project, each from its own 32 random bytes.
Draft preview needs no secret: it starts only for a signed-in admin user whom the access policy lets preview.
The secrets are written only to `apps/cms/.env`, which is created readable by its owner only, and the CLI never prints them.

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
├── turbo.json
├── package.json              # bun workspaces
└── …
```

Every package of the source monorepo that is published to npm (it is not `"private": true`) is removed, and `apps/cms` depends on its npm release instead.
The versions are pinned to the exact versions released from the same revision as the template.
A fresh project always starts on the plugins that match its code, and stays independent afterwards.
If a version isn't on npm yet, the plugin's `latest` release is used instead.
Private workspace packages stay in the project as local workspace packages.

`@focus-reactive/payload-plugin-guard` follows the same rule.
While it is private it ships as `packages/payload-plugin-guard` and `apps/cms` depends on it as `workspace:*`.
From the first template revision in which it is published, the CLI drops its source and pins its npm release like any other plugin, with no change to the CLI.

`apps/cms/src/access.policy.ts` and the `withAccessPolicy` wrapping in its Payload config are kept as they are in the template, so the project starts with the same access policy as the reference app.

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

- Tweak the full token palette in `packages/tailwind-config/base.css`.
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

`--from-local` copies the local repo (skipping `node_modules`, `.next`, `.turbo`, `dist`, `.git`) instead of fetching the GitHub tarball, so unpublished changes to `apps/cms` or the workspace packages flow straight into the scaffold output.

`bun run test` covers the pruning, the GitHub download (against a local HTTP server, with no network access) and the secret generation.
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
The CLI asks for a Postgres connection string and writes it as `DATABASE_URL`.

### Can I scaffold from the latest `main` instead of a release?

Yes.
Pass `--ref main`, or any other branch, tag or sha.
Without `--ref`, the CLI uses the release tag of its own version.

### Does the project stay linked to the template after it is created?

No.
Plugins are npm dependencies pinned to exact versions, and the rest of the code is a copy you own and change.

### Do I need an OpenAI key, Vercel Blob or SSO to start?

No.
All three are optional prompts, and SSO stays off until you set its OIDC credentials.
