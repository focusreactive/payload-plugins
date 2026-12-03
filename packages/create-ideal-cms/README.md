# create-ideal-cms

[![npm](https://img.shields.io/npm/v/create-ideal-cms)](https://www.npmjs.com/package/create-ideal-cms)

Scaffold a production-ready Payload CMS monorepo preconfigured with the `@focus-reactive` plugin suite.

## Usage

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
- Package manager (`bun` / `pnpm` / `npm` / skip)

`PAYLOAD_SECRET` and `CRON_SECRET` are generated for every project, each from its own 32 random bytes.
Draft preview needs no secret: it starts only for a signed-in admin user whom the access policy lets preview.
They are written only to `apps/cms/.env`, which is created readable by its owner only, and the CLI never prints them.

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
The versions are pinned to the exact versions released from the same revision as the template, so a fresh project always starts on the plugins that match its code, and stays independent afterwards.
If a version isn't on npm yet, the plugin's `latest` release is used instead.
Private workspace packages stay in the project as local workspace packages.
`@focus-reactive/payload-plugin-guard` follows the same rule: while it is private it ships as `packages/payload-plugin-guard` and `apps/cms` depends on it as `workspace:*`, and from the first template revision in which it is published the CLI drops its source and pins its npm release like any other plugin, with no change to the CLI.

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
It also scaffolds this repository itself and fails when the template and the CLI drift apart: a `workspace:` dependency on a package the scaffold drops, an import in `apps/cms` of a package it does not declare, a `.env` key the CLI writes that `apps/cms/.env.example` does not document, or a difference between the keys `.env.example` documents and the ones `apps/cms/src` reads.

### Global link (optional)

```bash
cd packages/create-ideal-cms
bun run build
bun link
# now from anywhere:
create-ideal-cms my-app --from-local /path/to/payload-plugins
```
