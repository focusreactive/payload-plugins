# payload-plugins - Agent Guide

## Stack

- bun workspaces (`apps/*`, `packages/*`) + Turborepo, TypeScript ESM.
- Type-check: tsgo (`@typescript/native-preview`) in `check-types` scripts.
- Lint + format: Ultracite 7 (oxlint + oxfmt), not ESLint or Prettier.
- Git hooks: Lefthook, installed by `prepare`.
  Pre-commit runs `ultracite fix` on staged files, pre-push runs `turbo run check-types` and `bun run check-security`.

## Layout

- `apps/*` are private Next.js + Payload apps that consume the plugins via `workspace:*` and are never released.
  `apps/dev` is the minimal plugin sandbox, `apps/cms` the full reference app.
- `packages/payload-plugin-*` are the `@focus-reactive/*` plugins.
  A package is released when its `package.json` is not `"private": true`.
- This file holds only what applies to the whole repo.
  Rules for one app or package live in that directory's own `CLAUDE.md`, which loads when you touch files there; put new package-specific rules there, not here.

## Rules for every plugin

- A package's `src/index.ts` exports only what a consumer outside the package must name.
  Before adding an export, write that consumer in a scratch file and type-check it: if it compiles without the name, do not export it.
  A test or fixture in this repo is not a consumer.
- Plugin admin UI must look native in Payload and the same across plugins; follow the `payload-plugin-ui` skill before building or changing it.
- When behaviour changes for a project that uses the plugin, update the package `README.md` in the same change.
- Plugin and app code follows the `plugin-security` skill (guard API, policy file, allowed exceptions); load it before changing access, endpoints, the Local API, hooks, outbound requests or rendering, and when reviewing a diff.

## How to work

Make it work, make it right, make it fast, in that order.

- **Work**: run what you built and walk the main scenario; passing types and tests is not proof.
- **Right**: the smallest direct implementation that gives the result, no duplicated logic or markup, files where the package already keeps them.
  No comments by default: names carry the meaning, and a comment stays only for a reason the code cannot show.
  No function that only calls another function with the same arguments.
- **Fast**: optimize only a measured problem.

Before you finish a code change, run the `work-right-fast` skill on it.

## Build

Every package builds with `tsup` (`tsup.config.ts`), and relative imports omit the extension (`import { x } from './foo'`).

- `payload-plugin-html-preview`, `payload-plugin-json-form-builder`, `payload-plugin-netlify-deploy`, `payload-plugin-presets`, `payload-plugin-stacked-editing`, `payload-plugin-translator`, `payload-plugin-visual-editing` and `payload-plugin-workflows` build file to file (`bundle: false`).
  Types come from a separate `tsc --emitDeclarationOnly` step, and `tsc-alias --resolve-full-paths` writes `.js` back into the specifiers of `dist`, both `.js` and `.d.ts`, so the package still loads in plain Node and types resolve under `nodenext`.
  Their `dev` script keeps `dist` (`--no-clean`) and runs `tsc-alias` after each rebuild, so the types and copied styles of the last full build stay in place.
- `payload-plugin-analytics`, `payload-plugin-comments` and `payload-plugin-seo` also build file to file, without `tsc-alias`: the specifiers in their `dist` have no extension, so a bundler resolves them and plain Node does not.
- `payload-plugin-ab`, `payload-plugin-audit-log`, `payload-plugin-guard`, `payload-plugin-scheduling` and `create-ideal-cms` bundle their entries. `create-ideal-cms` is a CLI and keeps `.js` in its relative imports.
- `payload-plugin-content-agent` builds file to file and keeps `.js` in its relative imports, so its `dist` needs no `tsc-alias`.
  The build also writes `src/buildInfo.ts` and `src/ui/generatedStyles.ts`, which are in git: commit them with the source change.

React Compiler runs at build time in every package that ships React components (all plugins except `payload-plugin-guard` and `payload-plugin-scheduling`, which have none, and `payload-plugin-content-agent`, which does not use it yet), through the esbuild plugin of the private `@repo/build-config` package (`packages/build-config`), set in each `tsup.config.ts`.

- `include` names the client files of the package, `exclude` the files among them that the compiler must leave alone: server components, and a component whose memo depends on a value it does not read.
- `target` is `"19"`, or `"18"` with the `react-compiler-runtime` dependency when the React peer range allows 18 (`payload-plugin-translator`, `payload-plugin-visual-editing`).
- A package whose compiled components no longer memoize by hand runs the compiler in its tests too (`reactCompilerForVite` in `vitest.config.ts`).
- The compiler leaves a component it cannot compile as it is, so such a component keeps its `useMemo` / `useCallback`.
- The compiler assumes render is pure. A component or hook that reads something React does not track while it renders (`getData()` / `getFields()` of the Payload form) would keep the first value, so that one function opts out with the `"use no memo"` directive and keeps its manual memoization. The clock is not read in render at all: a relative-time label takes the time from the package's `useCurrentMinute` hook, which re-renders it every minute.
- The compiler infers dependencies from what a function reads. A `useMemo` whose dependency only resets the value, without being read in the body, loses that reset once compiled, so write the reset in a form that reads the dependency.

## Commands

```bash
bun install
bun run build                                 # all workspaces
bunx turbo run build --filter='./packages/*'  # publishable packages only
bunx turbo run dev --filter=dev               # sandbox app on :4040 (plain `bun run dev` starts every app and watcher)
bun run check-types
bun run lint                                  # `bun run lint:fix` to fix
bun run test
bun run check-security                        # static security checker, also in pre-push
bun run check-audit                           # `bun audit` of the lockfile, exceptions with a reason and expiry in scripts/audit-ignore.json, also in CI
bunx multi-semantic-release --dry-run --ignore-private-packages  # preview a release
```

## Dependencies

`bunfig.toml` sets `linker = "hoisted"`.
The plugins take `next` and `payload` as peer deps, and the isolated linker installs duplicate copies that TypeScript treats as unrelated types, which breaks `check-types` across plugin boundaries.
Root `package.json` `overrides` pin `payload`, `@payloadcms/*`, `next`, `react`, `react-dom` and `@types/react*` to one version each.
Bump them together there, never in a single workspace.

Dependabot opens npm PRs only for security advisories, and weekly PRs for GitHub Actions.
Bump the other npm dependencies by hand about once a month, in one PR with every check passing.

## Releases

On every push to `main`, `.github/workflows/release.yml` runs `multi-semantic-release --ignore-private-packages`.
Each package is released on its own, from the commits since its last tag that touched files inside its directory.
The file location picks the package, not the commit scope.

The bump comes from the commit type (`.releaserc.json`): `fix`, `docs`, `refactor` give a patch, `feat` a minor, and `chore` releases nothing.
A major needs a `BREAKING CHANGE:` footer in the commit body.
The analyzer uses the angular preset, which does not parse `feat!:`, so a `feat!:` commit without that footer releases nothing.

- Never bump `version` in `package.json` by hand: semantic-release owns it.
- npm publishing authenticates only through npm Trusted Publishing (OIDC); there is no npm token for publishing.
- `repository.url` must be exactly `https://github.com/focusreactive/payload-plugins` (no hyphen, no `.git`), or semantic-release fails with git error 128.

## Adding a plugin

Follow the `payload-plugins-add-package` skill.
The invariant: the first version is published by hand, and the npm trusted publisher and the version tag must exist before `"private": false` reaches `main`, or the Release workflow fails for every package.

## Agent config (`.agents` / `.claude`)

- Skills and subagents live only in `.agents/skills/<name>/` and `.agents/agents/<name>.md`.
- `.claude/skills/` and `.claude/agents/` hold only relative symlinks into `.agents/` (e.g. `../../.agents/skills/<name>`), so they resolve on every machine and in git worktrees.
  Never commit a real file there.
- Keep one agent config at the repo root; do not create per-package `.claude` or `.agents` dirs.
  Per-package `CLAUDE.md` / `AGENTS.md` instruction files are fine.
