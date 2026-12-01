# Sources

*Loaded at step 1. Every source below is listed to the session owner, found or not, so they can see what will and will not be considered.*

## The checklist

| Source | Where to look | What it tells you |
|---|---|---|
| The codebase | `payload.config.ts`, every collection and global, the access functions, `admin.*` settings, custom components, the seed, `README.md`, any `CLAUDE.md` / `CONTEXT.md` / `DESIGN.md` / spec under `docs/` | the roles, what each role may read and edit, the statuses that make a pipeline, what the admin already customises |
| The client's external Slack channel and its canvases | the Slack tools of this session; the channel name from the repo's docs or the session owner | requests, complaints, how often a task comes up, the client's own words |
| The company knowledge graph | the `kg:ask` skill when it is installed | decisions, who owns which job, earlier requests about the admin |
| Call notes and transcripts | the meeting tools of this session (Granola, Meetings), or the knowledge graph | the editors' daily jobs in their own words |
| The sales deal folder and the RFP | the deal's folder in the sales repo, when the session owner gives its path | what was promised, the roles and workflows the client named |
| The old CMS and `.migration/artifacts` | `.migration/` in the repo, the old CMS's admin if reachable | the editors' current habits, the navigation they know, their vocabulary |
| Real edit activity | versions (`findVersions` on collections with `versions`), `updatedBy` / `createdBy` fields, audit-log events (the collection named by `config.custom.auditLog.slug` when `@focus-reactive/payload-plugin-audit-log` is installed) | which roles edit what, and how often, measured rather than said |
| The editor interview | [`interview.md`](interview.md) | the gaps no other source fills |

Read edit activity from a local or staging database only, never a production one, because the run must not load a live client's database.

## Marking each source

- **Found**: say where (a path, a channel name, a meeting title and date, a collection slug) and how much there is ("14 calls since 2026-09", "3,200 audit events").
- **Not found**: say what you tried ("no `.migration/` directory", "no Slack tool in this session", "audit-log not installed"). A source that needs a tool this session lacks is "not found", and the line names the tool, because the session owner may be able to connect it.
- **Added**: any further source the repo points at (a linked Figma file, a support inbox export) goes on the list with the same marks.

Also list one line on whether the app runs locally with seed data and can hold one test user per role (Payload's roles field, the seed script, the database the dev server uses), because step 4 stops without it.

## When the session owner answers

- An added source goes on the list and is read in step 2.
- A removed source is not read, and the memory file records it as removed with the reason given, so a later run does not add it back silently.

Done when the agreed list, with each source's mark, is under Sources in `docs/admin-experience.md`.
