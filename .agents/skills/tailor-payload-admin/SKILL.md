---
name: tailor-payload-admin
description: Tailor a client's Payload admin to how their editors work - sidebar, dashboard and branding built with `@focus-reactive/payload-plugin-admin-kit` - from the evidence about those editors, through findings and a throwaway prototype the session owner approves. Use when asked to tailor, shape, customise or improve a Payload admin for a client, to build a client dashboard or reorder the admin sidebar, at presale on a migrated demo, or on a live client project. Triggers on "tailor the payload admin", "make the admin fit the client", "build the editors a dashboard".
---

# Tailor a Payload admin

The result is an admin that is unique to one client and better than stock Payload: every daily editor job starts from the dashboard or the sidebar in one click, each role sees only what it uses, and the sidebar speaks the client's words.
The run has four steps, and each of the first three ends in a stop where the session owner approves or corrects what the step produced.

## Rules for the whole run

- The one hard requirement is a Payload app in the current repo (a `payload.config.ts` that imports `buildConfig` from `payload`). If there is none, stop and say so, because every step reads that config.
- Never ask which stage the project is in (presale, development, support), because the stages differ only in which evidence exists, and step 1 finds that out.
- Read `docs/admin-experience.md` first, if it exists, and follow [`references/memory.md`](references/memory.md) for every write to it, because it holds earlier findings and the proposals the client already rejected.
- Never propose a change the memory file lists as rejected, unless a new finding contradicts the reason it was rejected, and then name that finding.
- At each **Stop**, end the turn with what the step produced and the question the step names, and do not start the next step until the session owner answers.
- Scope: the sidebar, the dashboard and branding are built in this run. List views (columns, presets, filters) and edit views (tabs, grouping, help text) are proposed only in the prototype and built only after the session owner approves them there. A custom workflow page (a content calendar, a review screen, a drag-and-drop board) is out: name the need in the findings, put it under "Not built" in the hand-over, and do not build it.
- Native frame, distinctive content: lists, edit forms, buttons, inputs and the sidebar's structure stay Payload's own, because editors know them and they upgrade cleanly to Payload v4. The dashboard and screens built from widgets may carry their own visuals (charts, imagery, brand type), and each such element traces back to a finding and uses Payload's theme variables and spacing in light and dark.
- Everything editor-facing follows [`references/admin-rules.md`](references/admin-rules.md): client vocabulary, sidebar order, no developer words.
- Evidence is paraphrased with a pointer to its source ("call 2026-11-12", "#client-x thread"), never quoted, and people are named by role, never by name, because the memory file and the prototype are shared with people outside the call.
- Never write to a production database or a deployed admin, because test users and seed data belong in a local database only.

## Step 1: Sources

Load [`references/sources.md`](references/sources.md). List every source it names, mark each as found (with where) or not found (with what you tried), and add any further source the repo points at.
Also report whether the app runs locally with seed data and can hold one test user per role, because step 4 depends on it.

**Stop.** Ask: "These are the sources I will read. Add or remove any?"
Done when the session owner has answered and the agreed list is in `docs/admin-experience.md` under Sources.

## Step 2: Findings

Read every agreed source. Load [`references/findings.md`](references/findings.md) and write the findings in its shape: editors and roles, their recurring jobs with how often each happens, their problems, and the evidence behind every item.
Where the evidence leaves a role's jobs unknown, fill the gap with [`references/interview.md`](references/interview.md): send the questions to the session owner, or record the gap as an open question.

**Stop.** Ask: "Are these the right editors, jobs and problems? Correct anything wrong or missing."
This is the most important stop, because every later step builds on the findings.
Done when the session owner has confirmed or corrected the findings and the confirmed version is in `docs/admin-experience.md`.

## Step 3: Prototype

Load [`references/prototype.md`](references/prototype.md) and build a throwaway HTML page that shows the current admin and the proposal side by side, filled with the client's real collection names and document titles, with a visual direction at the top and a reason tied to a finding on every change.
Publish it as a private page when the session has a page-publishing tool, and otherwise write it to a local path; say which one happened.

**Stop.** Ask: "Which direction do I build? Pick between the alternatives where I showed two, and say what to change."
Done when the session owner has approved a direction, and the prototype link, the decisions and every rejected proposal with its reason are in `docs/admin-experience.md`.

## Step 4: Implementation and the agent check

Before any edit, confirm that the app runs with seed data and one signed-in test user per role. If it cannot, stop after step 3 and say why: name the missing piece (no database, no seed, a role with no test user, a boot error with its first line), because building blind ships an admin nobody has checked.

Then:

1. Take the "before" click counts for every job and role with [`references/agent-check.md`](references/agent-check.md), on the admin as it is now.
2. Build the approved direction with [`references/implementation.md`](references/implementation.md). Done when the dev server boots with no import-map error, every role signs in, and the project's type check or `next build` passes.
3. Run the whole agent check in [`references/agent-check.md`](references/agent-check.md), fix what it finds, and run it again. Done when the check's report has no open defect, or each open one is listed in the hand-over with why it stays.
4. Hand over to the session owner: the click table before and after per role, the screenshots, the fresh-eyes review, what was not built and why, and for a live client the "What's new in your admin" note.

Done when the hand-over is sent and `docs/admin-experience.md` records what was built.
