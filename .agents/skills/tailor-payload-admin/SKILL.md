---
name: tailor-payload-admin
description: Shape a client's Payload admin around the work their editors do - branding, sidebar, search and a dashboard for each role, built with `@focus-reactive/payload-plugin-admin-kit`. Use when asked to tailor, customise or improve a Payload admin for a client, build a dashboard for editors, or reorder the admin sidebar.
---

# Tailor a Payload admin

By the end, the client has an admin that is clearly theirs. It carries their brand, uses their words, and shows each role only what that role needs. Every regular job starts one click away, from the dashboard or the sidebar.

## Why we do this

Payload's standard admin has to suit any project, so it's organised around collections and fields. Editors think in jobs: answer a request, publish a story, update a price. In the standard admin they search through lists, learn developers' words, and miss work that nobody pointed out to them.

The admin is also the part of a project the client's team uses every day. If it looks and works like everyone else's, it feels unfinished, however good the website is.

So when these instructions don't cover a choice, pick what saves an editor time or makes a screen easier to understand. A plain list of what's waiting is better than an impressive chart nobody acts on. If the standard admin already does a job well, leave it alone.

## How it works

There are four steps. The first three each end with a question to the **project lead**, the person you're working with in this session. Wait for the answer before you go on.

## Before you start

You need a Payload project: a `payload.config.ts` in the current repo. If there isn't one, say so and stop.

Read `docs/admin-experience.md` if it exists. It's the project's record of earlier runs: what was learned, decided and turned down. [memory.md](references/memory.md) explains how to keep it.

The admin kit documents itself, so look there for what it can do and how to configure it:

- **Installed:** `node_modules/@focus-reactive/payload-plugin-admin-kit/README.md`, with the option types in `dist/types.d.ts`.
- **Not installed yet:** the [package folder on GitHub](https://github.com/focusreactive/payload-plugins/tree/main/packages/payload-plugin-admin-kit). Download the README and read it in full, since a summary drops the details you'll need.

## Rules for the whole run

- **Build what the evidence supports.** For every change, you can name the editor's job or problem it helps with.
- **Don't suggest something the client already turned down.** If you've learned something that changes the picture, say what it is.
- **Stay within the scope.** Build the branding, sidebar, search, Create menu and dashboards. Restyle one list and one edit form. Anything else in lists and forms, such as tabs, columns or help text, goes into the prototype as a proposal and is built only if the lead approves it. If editors need a whole new screen, such as a content calendar or a review board, write that down as a finding and leave it out.
- **Lists and forms stay Payload's own.** Restyle them with the kit's theme and list components. Editors already know how they work, and custom versions break on upgrades.
- **Write for editors.** Follow [admin-rules.md](references/admin-rules.md) for every word they will see.
- **Protect people's privacy.** The record and the prototype get shared. Put what people said in your own words, note where it came from ("call 2026-11-12"), and refer to people by role.
- **Work on a local database.** Never write to production or to a deployed admin.

## Step 1: Find the sources

Go through [sources.md](references/sources.md). List what you found, what you didn't, and what you tried.

Report these too, because they affect the later steps:

- whether the app runs locally with sample data, and whether you can sign in as each role;
- how the project's Payload version and access rules compare with what the kit's README requires, since catching up can be real work;
- how many records each collection holds, and how many are from the last 90 days.

**Ask:** "These are the sources I'll read. Is anything missing, or should I skip any?"

Save the agreed list in `docs/admin-experience.md`.

## Step 2: Learn how the editors work

Read every agreed source, then write down the roles, their jobs and their problems as [findings.md](references/findings.md) describes. Where the sources don't say, use the interview questions at the end of that file.

**Ask:** "Are these the right people, jobs and problems? What's wrong or missing?"

Take your time with this one, because everything after it depends on the answer. Save the confirmed findings.

## Step 3: Design it

First decide what goes on each dashboard, using [widgets.md](references/widgets.md). Then build a clickable HTML prototype, using [prototype.md](references/prototype.md).

**Ask:** "Is this the direction to build? Tell me which widgets each role should start with, which option you prefer where I show two, and what to change."

Save the approved direction, the widgets for each role, and everything that was turned down, with the reasons.

## Step 4: Build and check it

Check first that the app runs locally with sample data, one test user per role and one user without a role. If the database doesn't allow a user without a role, note that and skip those checks. If Payload is too old for the kit, ask the lead before you upgrade it, because that affects the whole project. If something else is missing and you can't fix it, stop and say what.

1. Count today's clicks for every job, as [agent-check.md](references/agent-check.md) describes. You can't do this after the build.
2. Build the approved design with [implementation.md](references/implementation.md).
3. Run the full check in agent-check.md. Fix what you find and check again. List anything you couldn't fix, with the reason.
4. Hand it over: the clicks before and after, the screenshots, what you didn't build and why, and any problem still open. If editors already use this admin, include the note for them.

Finish by recording in `docs/admin-experience.md` what was built.
