# The project record

`docs/admin-experience.md` lives in the client's repo and is committed with the work. It lets the next person, or the next run, continue from what is already known. Update it at the end of every step.

- When you start again on a project, check whether the old findings still hold, and mark the ones that have changed.
- Keep everything that was turned down. If it's approved later, move it to Decisions with the date and what changed.
- Add a new entry under Runs each time, and leave the earlier ones as they are.

Use this template:

```markdown
# Admin experience

What this admin is built around, and why. Kept up to date with the `tailor-payload-admin` skill.

## Sources

| Source | Found? | Where | Notes |
|---|---|---|---|

Skipped at the lead's request: <source>, <reason>, <date>.

## Findings

### Roles

### Jobs

### Problems

### Open questions

## Prototype

<link or path>, <date>. Direction: <one line>. Colours and fonts from: <file>.

## Dashboards

All widgets: `docs/admin-widgets.md`. Sample data: `docs/admin-demo-data.json`, or none.

| Role | On from the start, in order | Available to switch on |
|---|---|---|

## Decisions

| Date | Decision | Finding | What we didn't choose |
|---|---|---|---|

## Turned down

| Date | Suggestion | Reason |
|---|---|---|

## Clicks per job

| Job | Role | Before | After |
|---|---|---|---|

## Runs

- <date>: what was done, what was built, what wasn't and why.
```
