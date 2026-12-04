# Memory: `docs/admin-experience.md`

*Read before step 1 on every run; written at the end of every step. It lives in the client repo and is committed with the work, so a later run starts from what this one learned.*

## Rules

- Read the whole file before step 1. Carry its findings forward, re-check them against new evidence, and mark each as confirmed, changed or dropped.
- Paraphrase every piece of evidence and give its source pointer ("call 2026-11-12", "#client-x thread 2026-10-03", "`src/collections/Quotes.ts:43`", "audit-log, 2026-11, 412 updates"), never a verbatim quote, because the file is read by people who were not in that call or thread.
- Name people by role ("the sales manager", "an author"), never by name or email.
- Never delete a rejected proposal, because a later run must not propose it again; a later approval moves it to Decisions with the date and the finding that changed the answer.
- Record per role the widgets on by default and the ones left Available, as the session owner picked them in the settings modal, because `dashboard.layouts`, each editor's own show and hide, and the next run start from that split.
- Add, never rewrite, under Runs: one entry per run.

## Template

```markdown
# Admin experience

What the admin is shaped around, and why. Maintained by the `tailor-payload-admin` skill.

## Sources

| Source | Status | Where | Notes |
|---|---|---|---|
| Codebase | found | `payload.config.ts` | |
| Client Slack channel | not found | no Slack tool in session | |

Removed by the session owner: <source> - <reason>, <date>.

## Findings

### Roles
<table from findings.md>

### Jobs
<table from findings.md>

### Problems
<table from findings.md>

### Open questions
- <question> (ask: <interview question>)

## Prototype

<link or local path>, <date>. Visual direction: <one line>. Tokens and fonts from: <source in the site's code>.

## Dashboards

Widget catalog: `docs/admin-widgets.md`. Demo data: `docs/admin-demo-data.json` (or "none").

| Role | On by default, in order | Available |
|---|---|---|

## Decisions

| Date | Decision | Finding | Alternative not taken |
|---|---|---|---|

## Rejected

| Date | Proposal | Why it was rejected |
|---|---|---|

## Clicks per job

| Job | Role | Before | After |
|---|---|---|---|

## Runs

- <date>: steps run, what was built, what was not built and why.
```

Done when the file holds every section above that the run reached, and nothing in it names a person or quotes a source.
