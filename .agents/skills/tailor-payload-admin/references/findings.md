# Findings

*Loaded at step 2. The findings are what every later change points back to, so each item carries its evidence.*

## Shape

Write the findings into `docs/admin-experience.md` under Findings, in four parts.

### Roles

| Role | Payload role value | Who holds it (by role, never by name) | Collections and globals they use |
|---|---|---|---|

Take the role values from the code (the users collection's role field, the access functions), not from what people call themselves, because the kit's `roles(user)` and the access policy's gates read the stored value.
Count the users without a role and note what the code gives them today, because in the built admin a user without a role gets nothing meant for a role.

### Jobs

| ID | Role | Job, in the client's words | How often | Where it starts today | Clicks today | Evidence |
|---|---|---|---|---|---|---|
| J1 | | | daily / weekly / monthly / quarterly, with the evidence for it | the admin screen | from `/admin` after sign-in | source pointer |

- A job is something an editor comes to the admin to finish ("answer new quote requests"), not a screen ("the quotes list").
- "How often" comes from edit activity when it exists, and from what people said otherwise; say which.
- "Clicks today" is a first estimate from the config; step 4 measures it.

### Problems

| ID | Problem | Who it hurts (role, job ID) | Evidence |
|---|---|---|---|
| P1 | | | |

A problem names what goes wrong for the editor ("new quote requests sit among closed ones, so a request waits until someone scrolls"), never a missing feature ("no dashboard").

### Open questions

Every gap the sources did not fill, each with the interview question that would close it ([`interview.md`](interview.md)).

## Evidence

- Every row in Roles, Jobs and Problems has at least one source pointer: a file path with line, a call date, a channel and date, an audit-log query with its count.
- Paraphrase; never quote a client's message or a call verbatim, because the file is shared beyond the people who said it.
- An item with no evidence is an open question, not a finding.

## Patterns worth checking for

These are the problems stock Payload most often causes; check each against the evidence, and keep only those the evidence shows.

- A pipeline (a status field such as new → in progress → done) whose open items are reachable only by filtering a list: a work queue fits.
- Developer group names or config order in the sidebar ("Settings" first, "Global Components").
- A singleton (a global) that editors look for among collections.
- Roles that see collections they never use, or collections they cannot read.
- Approval or review work: when `@focus-reactive/payload-plugin-workflows` is installed, its dashboard widget (`workflows-plugin`) already shows what waits on each user.
- Content that goes stale (prices, facts, opening hours) with nobody reminded.
- Scheduled publishing nobody can see coming.
- A need for a custom workflow page (calendar, review board): record it as a finding, and the hand-over lists it as not built (SKILL.md, Rules, Scope).

Done when every role, job and problem has evidence or sits under Open questions, and the findings are in `docs/admin-experience.md`.
