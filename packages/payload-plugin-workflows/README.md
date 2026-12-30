# Editorial workflows for Payload CMS

`@focus-reactive/payload-plugin-workflows`

[![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-workflows)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-workflows)

[workflows demo](https://github.com/user-attachments/assets/94a56216-e1c4-466b-b096-2608d50be38e)

This plugin adds approval workflows to Payload CMS 3.
You define review stages in TypeScript next to your collections, and the plugin holds publishing until a reviewer approves.
Editors and AI agents take the same steps with the same permissions, and every step is recorded in an append-only history.

Setting up with an AI agent? Give it [this prompt](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-workflows/AI_SETUP.md).

![Workflow drawer on a page in review: the reviewer's turn, publishing on hold, Approve and Request changes, and a history with a step taken by an AI agent](https://raw.githubusercontent.com/focusreactive/payload-plugins/main/packages/payload-plugin-workflows/docs/drawer.png)

![The author starts Editorial review and submits the page; the reviewer takes the review, Publish is refused while it is on hold, the reviewer approves and Publish goes through](https://raw.githubusercontent.com/focusreactive/payload-plugins/main/packages/payload-plugin-workflows/docs/flow.gif)

| Workflow button in the admin header, next to notifications | Dashboard widget: waiting on you, and a board per workflow |
| --- | --- |
| ![Page edit screen with the workflow button in the admin header, its badge saying it is your turn](https://raw.githubusercontent.com/focusreactive/payload-plugins/main/packages/payload-plugin-workflows/docs/indicator.png) | ![Admin dashboard with the Workflows widget listing documents waiting on the user and a board of open documents by stage](https://raw.githubusercontent.com/focusreactive/payload-plugins/main/packages/payload-plugin-workflows/docs/dashboard.png) |

## Features

- **Workflows in code.** `defineWorkflow` takes stages, actions and transitions, and validates the definition.
- **Publishing on hold.** A stage's guard refuses publish, update or delete of the document while a run is in that stage.
  The check runs in collection hooks, so it holds for the admin, REST, GraphQL and the Local API.
- **Approval bound to content.** With `requiredToPublish`, every publish needs a completed, approved run of the version being published, and each approval allows one publish.
- **Admin UI.** A workflow button in the admin header of the document opens a drawer with the stages, whose turn it is, the action buttons and the history.
  A dashboard widget lists what waits on each user, with a board per workflow.
- **History for audits.** Each step is one row in the `workflow-events` collection, written in the same transaction as the change and never updated.
- **AI agents.** The plugin has five tools for AI SDK agents and for `@payloadcms/plugin-mcp`.
  An agent acts as the user behind its token, its steps are recorded as `via: "agent"`, and `agents: "deny"` reserves a step for a person.
- **Effects as jobs.** An action can queue handlers that run as Payload jobs and may write fields back to the run.
- **Multi-tenancy.** The `visibility` option shows runs only to users who may see their tenant, through one access rule that the database applies.

## Requirements

- Payload and `@payloadcms/ui` 3.90 or later, Next.js 15 or 16, React 19.
- Node 22.22 or later.
- [`@focus-reactive/payload-plugin-guard`](https://www.npmjs.com/package/@focus-reactive/payload-plugin-guard).
  The project's access lives in one policy file, and the config is wrapped with `withAccessPolicy`.
- `zod` 3.25+ or 4, only for the agent tools.

## Quick start

```bash
pnpm add @focus-reactive/payload-plugin-workflows @focus-reactive/payload-plugin-guard
```

Define a workflow:

```ts
// src/workflows/editorialReview.ts
import { defineWorkflow } from "@focus-reactive/payload-plugin-workflows";

export const editorialReview = defineWorkflow({
  name: "editorial-review",
  title: "Editorial review",
  collections: ["pages"],
  initialStage: "drafting",
  fields: [
    // Whoever starts the run: the author owns the drafting and never reviews their own work.
    { name: "author", type: "user", initialValue: ({ actor }) => actor.id },
    { name: "reviewer", type: "user" },
    { name: "decision", type: "string" },
    { name: "reason", type: "text" },
  ],
  stages: [
    {
      name: "drafting",
      title: "Drafting",
      assignee: "author",
      actions: [{ name: "submit", title: "Submit for review", status: "done" }],
      // No `when`: leaves once the stage's actions are done.
      transitions: [{ name: "to-review", to: "review" }],
    },
    {
      name: "review",
      title: "Review",
      guards: [{ name: "hold", title: "A reviewer must approve this page first.", operations: ["publish"] }],
      assignee: "reviewer", // once set, only that user may act
      roles: ["editor"], // until then, anyone with this role
      actions: [
        // Automatic (`when`): on entering the stage, clear the previous round's decision.
        { name: "reset", when: () => true, set: { decision: null, reason: null } },
        { name: "claim", title: "Take this review",
          filter: ({ actor, fields }) => !fields.reviewer && actor.id !== fields.author,
          set: ({ actor }) => ({ reviewer: actor.id }) },
        { name: "approve", title: "Approve", status: "done", set: { decision: "approved" },
          filter: ({ actor, fields }) => actor.id !== fields.author, effects: ["notify-author"] },
        { name: "reject", title: "Request changes", status: "done",
          filter: ({ actor, fields }) => actor.id !== fields.author,
          params: [{ name: "reason", type: "text", required: true }],
          set: ({ params }) => ({ decision: "rejected", reason: params.reason }) },
      ],
      transitions: [
        { name: "approved", to: "approved", when: ({ fields }) => fields.decision === "approved" },
        { name: "back", to: "drafting", when: ({ fields }) => fields.decision === "rejected" },
      ],
    },
    { name: "approved", title: "Approved" }, // no transitions: entering it completes the run
  ],
});
```

`defineWorkflow` validates the definition and throws one error listing every problem with its path (`stages[1].transitions[0].to: transition target "ready" is not a declared stage…`).

Grant the plugin's capabilities and give its two collections their entries in your access policy:

```ts
// src/access.policy.ts
import { defineAccessPolicy, gate, nobody } from "@focus-reactive/payload-plugin-guard";
import { readableWorkflowEvents, readableWorkflowRuns } from "@focus-reactive/payload-plugin-workflows";

const hasRole = (...roles: string[]) =>
  gate(({ req }) => req.user?.collection === "users" && roles.some((role) => req.user?.roles?.includes(role)));

export const accessPolicy = defineAccessPolicy({
  collections: {
    // ...your collections
    "workflow-instances": { create: nobody, read: readableWorkflowRuns, update: nobody, delete: nobody },
    "workflow-events": { create: nobody, read: readableWorkflowEvents, update: nobody, delete: nobody },
  },
  globals: {},
  plugins: {
    workflows: {
      view: hasRole("admin", "editor", "author"),
      start: hasRole("admin", "editor", "author"),
      fire: hasRole("admin", "editor", "author"),
      abort: hasRole("admin", "editor"),
    },
  },
});
```

Register the plugin and wrap the config:

```ts
// payload.config.ts
import { withAccessPolicy } from "@focus-reactive/payload-plugin-guard";
import { workflowsPlugin } from "@focus-reactive/payload-plugin-workflows";
import { accessPolicy } from "./access.policy";
import { editorialReview } from "./workflows/editorialReview";

export default withAccessPolicy(
  accessPolicy,
  buildConfig({
    plugins: [
      workflowsPlugin({
        workflows: [editorialReview],
        access: accessPolicy.plugins.workflows,
        effects: { "notify-author": async ({ payload, instance }) => payload.logger.info(instance.subject?.title) },
      }),
    ],
  })
);
```

Then run `pnpm payload generate:importmap`.
On SQL databases without `push`, create a migration, because the plugin adds the `workflow-instances` and `workflow-events` collections and two jobs tasks.

To try it, save a page, press **Workflow** next to Save, then **Start workflow** and **Submit for review**.
As another user, press **Take this review** and then Publish.
Payload refuses the publish with "Publishing is on hold. A reviewer must approve this page first."
**Approve** completes the run, and publishing goes through.

## The model

1. A **workflow** is a list of **stages**.
   Each stage has **actions** and **transitions**.
2. A document has a **run**, one record that holds the current stage and the run's **fields**.
   Every step of the run is an **event**, one append-only row of its **history**.
3. An action changes fields.
   After every change the engine checks the stage's transitions and moves the run.
4. A stage's **guard** refuses publishing, saving or deleting the document while a run sits in that stage.
5. A person and an agent do the same thing: **fire an action**, with the same permissions, unless the action is reserved for a person.

Editors see the run in a square workflow button in the admin header, beside the other header actions such as notifications.
It shows on the edit screen of a document a workflow covers, when the user may view workflows and there is a run or one they may start; list views, the dashboard and the versions and API tabs do not show it.
A badge on it gives the status: your turn or required before publishing (warning), completed (success), stuck or not loaded (error); a run in progress on someone else has no badge.
Its tooltip and accessible name say the workflow, the stage and whose turn it is.
It reads the state again after each save of the document.
The button opens a drawer laid out like Payload's document view.
The main column holds the stages, whose turn it is, what is on hold and the actions the user may take.
An action with params opens a short form in their place.
When a person's step with params sent the run back, a banner says who and why.
The sidebar holds the key facts and the history.
A user stops a workflow from the drawer's "⋮" menu, which asks for confirmation and an optional reason.
Status colours are the same everywhere: your turn (warning), in progress (neutral), completed (success), stopped (muted), stuck (error).
Agents use the same operations through a set of tools.

## What the plugin adds

The plugin adds the workflow button (`admin.components.views.edit.default.actions`, or `views.edit.root.actions` when the collection replaces the whole document view) and its hooks to each collection a workflow names.
It adds no fields to them.
It also adds the runs collection, the endpoints, two jobs tasks, a dashboard widget and the admin strings.
The components are referenced through the import map (`/client` for client components, `/rsc` for server ones), hence `generate:importmap`.
Run it again after upgrading from a version that showed the indicator beside Save and Publish: until then the import map still names `/client#WorkflowIndicator`, which now renders nothing, and the header button `/rsc#WorkflowHeaderAction` does not appear.

The plugin adds a **Workflows** widget to Payload's modular dashboard (`admin.dashboard.widgets`).
The widget has two parts:

- *Waiting on you*: up to five documents waiting on you or one of your roles, then those open to anyone, each with its stage and how long it has waited.
- A board per workflow with open documents: one column per stage, its count and the first three documents.

The widget reads with the viewer's access, like the API below, and shows only to users with the `view` capability.
Without a `defaultLayout` of yours it comes first, above Payload's collection cards.
With one, an array or a function, the widget is appended to it.
Payload keeps a layout per user once they save one in the dashboard's edit mode.
Those users add **Workflows** from *Add* there, or use *Reset layout*.

The full list is Payload's own list view of the runs collection, **Workflows** in the nav.
It is there for users of the admin user collection, and each user sees only workflows on documents they may read.
Its columns are document, workflow, stage, status, who it waits on and last change, with Payload's filters and sorting.
It is read-only, and nobody can create, edit or delete a run.
A row opens its document, where the drawer shows and moves the workflow.
The widget's *View all* opens it filtered to open workflows (`?where[status][equals]=active`).

## Concepts

- **Stage.** Where a run is.
  Its task is a list of `actions`, with optional `assignee` and `roles`.
  A stage without `transitions` is terminal: entering it completes the run.
- **Action.** The only thing that changes a run.
  It may write fields (`set`, an object or a function of the context) and mark the stage's task finished (`status: "done" | "skipped" | "failed"`).
  It may ask the caller for input (`params`: `string`, `text`, `number`, `boolean`, `date`, `select`).
  It may narrow who may fire it (`roles`, `filter`, `agents: "deny"` for a step only a person may take) and queue effects.
  An action with `when` is **automatic**: the engine fires it as soon as the condition holds, at most once per stage visit, and nobody can call it.
- **Transition.** After every change the current stage's transitions are checked in order, and the first whose `when` holds moves the run.
  Without `when`, a transition opens once the stage's task is done or skipped.
  This repeats until nothing moves, at most 50 steps, so a definition that loops stops.
- **Run and fields.** The run's own state, never written to the document.
  Field types: `string`, `text`, `number`, `boolean`, `date`, `user`, `json`.
  Every write is type-checked (`invalid-patch` otherwise), and `null` unsets.
  `initialValue` seeds a field with a value or with a function of the start, `({ actor, doc }) => value`.
  For example, `actor.id` holds who started the run, and the field stays unset when the system starts it.
  Only fields with `input: true` may be passed when starting, in `startWorkflow({ fields })`.
- **Guard.** While a run is in the stage, the listed operations on the document (`publish`, `update`, `delete`) are refused with what is on hold and the guard's title ("Publishing is on hold. A reviewer must approve this page first."), unless its `unless` condition holds.
  A workflow that starts on create is checked before the insert: creating a document already published is refused when the stage it would start in holds `publish`.
  The guard is enforced in collection hooks, so it holds for the admin, REST, GraphQL and the Local API.
  `publish` needs drafts on the collection, and the plugin refuses the config otherwise.
  It covers publishing a draft, any non-draft save of a published document and, with a status per locale, any non-draft save.
  Moving to the trash counts as `delete`.
  To let one write through, see [Request flags](#request-flags).
- **Effect.** A handler registered under `effects`, run as a Payload job queued in the same transaction as the change.
  It gets `{ payload, req, instance, doc, effect }` and may return `{ set }` to write fields and move the run.
  The `set` lands only while the run is still in the stage visit that queued the effect (`effect.stage`, `effect.visit`).
  If the run has moved on, or left and come back, the outcome is recorded as finished with its result ignored.
  A handler that throws is retried, so it runs at least once and may run again: make it idempotent.
  Recording a successful outcome retries on its own and never runs the handler again.
  With `jobs.enableConcurrencyControl: true` in your Payload config, the effects of one run also run one at a time.
- **Assignment.** If the `assignee` field holds a user, only that user may act.
  Otherwise anyone with one of the `roles` may, or anyone at all without roles.
  Roles come from `user.roles` or `user.role` unless you pass `roles`.
- **Who takes part.** Only users of the admin user collection (`admin.user`).
  A `user` field, an assignee and an actor are ids of that collection.
  A user of any other auth collection, such as API clients or customers, is refused every operation and every read with `not-allowed`, whatever the gates or `rules` return.
  Gates and rules can narrow who takes part, never widen it, so user 5 of `customers` is never mistaken for user 5 of `users`.
  An MCP plugin whose `userCollection` is another collection gets the same refusal on every workflow tool.
  Saves by such users still settle runs and pass guards as anyone's; the history records them as the system.
- **One locale.** A document has one run per workflow, judged in one locale.
  Every condition (`when`, `filter`, `skipIf`, guard `unless`, `start.when`, `initialValue`, `visibility.fromDocument`) sees the document in the project's default locale, with Payload's usual fallback, whoever saves it in whichever locale.
  A save is judged on the document read again in the default locale with full access, never on the copy Payload hands to the saver's hooks, which leaves out the fields that saver may not read.
  That happens only when a run is active, a workflow may start, or visibility values may have changed.
  A guard on a localized field is judged on its default-locale value.
  Editing a translation alone never moves a run.
- **Conditions** (`when`, `unless`, `filter`, `skipIf`) are synchronous functions of `{ fields, activities, allActivitiesDone, anyActivityFailed, doc, now, stage }`; `doc` is the latest draft.
  A `filter` also sees the caller (`actor`, `roles`, `assigned`).
  A condition that throws fails the operation, and nothing is written.
- **Required to publish.** `requiredToPublish` on a workflow names the terminal stages that approve, and makes the workflow a gate.
  **Every publish of a document it covers needs a run of it that completed in one of those stages and that no publish has used yet**, and the publish uses it.
  Write `requiredToPublish: "approved"`, or `["approved", "approved-with-edits"]` for several approving endings.
  Each must be a declared stage with no transitions.
  `true` and `false` are refused with a message that points to this form.
  A run that ended in another terminal stage, such as `rejected`, counts as none.
  Otherwise the publish is refused with a message that says what to do:
  - no run or a stopped one: "Publishing requires a completed Editorial review. Start it from the Workflow button."
  - one in progress: "Publishing requires a completed Editorial review; it is in progress."
  - one that ended in a stage that does not approve: "The Editorial review ended without approval (Rejected). Publishing requires a new Editorial review; start it from the Workflow button."
  - the last one already used: "This version was approved and published; changes need a new Editorial review."

  It uses the guards' publish detection: publishing a draft, creating a document published, and a non-draft save of a published document.
  Draft saves, autosave, unpublishing, trash and delete are never refused.
  The approval is bound to the content: a run that completes in an approving stage records the document's latest version.
  A publish is refused when the latest version is not that one, or when the publish itself changes the content.
  To bind the approval to the version the approver read, send the `documentVersion` that `GET /api/workflows/state` and `workflows_get_state` return along with `publish` when you fire the action.
  The action is then refused with `conflict` if the document was saved since; the drawer sends it itself.
  The message is "The document changed after the Editorial review approved it; publishing it needs a new Editorial review."
  The run records `published` and keeps the time (`publishedAt`).
  Several required workflows on one collection must all be completed, and are all used.
  The bypass flag lets a refused publish through and records `guard-bypassed` (guards `["requiredToPublish"]`) on the latest run, if there is one.
  It needs drafts on the collection, and the plugin refuses the config otherwise.
  The drawer says "Required before publishing" before approval, and the header button carries a warning badge.
  After approval the drawer says the document is ready to publish, and the button a success badge.
  Once the approval is used, they say that further changes need a new workflow.
  A run that ended without approval shows as completed in the drawer, with a quiet note that it does not allow publishing, and the header button is back to the warning badge of "Required before publishing".
  Payload's Publish button does not change, and a refused publish shows the message above.
- **Start.** Without `start`, a person or an agent starts a run from the drawer or the API.
  `start: { on: "create", when?: ({ doc }) => boolean }` starts one when a document is created and the optional `when` holds for it.
  A document runs at most one active run of a workflow.
- **Titles and descriptions.** The titles and descriptions of the workflow, stages, activities, actions, transitions, guards, fields and params are a string or one per admin language, like Payload's static labels: `title: { en: "Review", de: "Prüfung" }`.
  Views resolve them for the request's language, else English, else the first given.
- **Free text is bounded.** A `string` or `text` param takes at most 5,000 characters (`TEXT_MAX_LENGTH`), or its own `maxLength`; a stop reason at most 5,000.
  Longer input is refused with `invalid-params`, because the history keeps it permanently.
- **Version.** Each run is stamped with the definition version it started from.
  That is `version` if you declare one, a string or number.
  Otherwise it is a short hash of the definition's structure: the names of stages, activities, actions, transitions and fields, the transition targets and the field types.
  Titles, descriptions and functions do not count.
  When the code's version differs from a run's, the drawer says so in one quiet line.

**Activities: when a stage has several parallel tasks.** Instead of `actions`, a stage may declare `activities: [{ name, title, assignee, roles, skipIf, actions }]`, each finished separately by an action's `status`.
The default transition waits for all of them.
An activity's `skipIf` is evaluated once, on entering the stage: `true` skips it for that visit.
An action's `filter`, by contrast, decides every time whether a caller may fire it.
Plain stage `actions` are exactly one activity named after the stage, so the two forms behave the same; a stage uses one or the other.
When firing an action in a stage with several activities, name the activity.

## Options

| Option | Default | What it does |
|---|---|---|
| `workflows` | - | The workflows. Names must be unique; their collections must exist |
| `effects` | `{}` | Effect handlers by name; every effect an action names must be registered |
| `roles` | `user.roles` / `user.role` | `(user) => string[]`: a user's roles, for assignment |
| `access` | required | `{ view, start, fire, abort }`: the gates from your access policy, `accessPolicy.plugins.workflows`. See *Access and capabilities* |
| `rules` | none | `{ start?, fire?, abort? }`, each `({ req, user, workflow, collection, id, doc, stage?, activity?, action?, run? }) => boolean`: narrower rules per run, on top of the capability and the document right. `user` is the user the operation acts for; only `true` allows; a rule that throws fails the operation with a generic error. `fire` also gets the run's `stage`, the `activity` (named, or the stage's only one), the `action` and the `run` (`{ id, fields }`); `abort` the `stage` and `run`. Without `abort`: while a guard holds, only someone who may act in the stage may stop the run, so stopping is never a way around a hold |
| `documentAccess` | `update` for each | `{ start?, fire?, abort? }`, each `"update"` or `"read"`: the right on the document the caller needs besides the capability. `"read"` lets someone who may only read a document take part in its workflow, e.g. a reviewer who approves but never edits |
| `visibility` | - | `{ fields, fromDocument, read }`: who sees which workflows, from facts kept on the runs. See *Visibility and multi-tenancy* |
| `dashboard` | `true` | `false` leaves the dashboard alone (no widget) |
| `adminGroup` | none | Admin nav group of the "Workflows" list: a string, a `{ [locale]: label }` record, or `false` to leave it out of the nav. Without it the list sits in Payload's default "Collections" group |
| `enabled` | `true` | `false` keeps the runs collection (its data and schema) and the job tasks, so queued effects still run; it leaves out the hooks and guards, the endpoints, the admin components and the widget |

## API

Every operation acts as `user`, which is required (`unauthorized` without one), and reads the document with that user's access.
Someone who cannot read a document can neither see nor move its workflow.
The reads need the `view` capability.
Starting, firing and aborting need their capability and the document right from `documentAccess`, then `rules` may narrow further.
See [Access and capabilities](#access-and-capabilities).

```ts
import { abortWorkflow, fireWorkflowAction, getWorkflowHistory, getWorkflowState,
  listWorkflowInstances, startWorkflow } from "@focus-reactive/payload-plugin-workflows";

const run = await startWorkflow(payload, { workflow: "editorial-review", collection: "pages", id, user });
await fireWorkflowAction(payload, { instanceId: run.id!, action: "submit", user });
await fireWorkflowAction(payload, { instanceId: run.id!, action: "reject", params: { reason: "Too long" }, user });
await abortWorkflow(payload, { instanceId: run.id!, reason: "Duplicate", user });
const { instances, available } = await getWorkflowState(payload, { collection: "pages", id, user });
const inbox = await listWorkflowInstances(payload, { scope: "mine", status: "active", user }); // waiting on you first, then open to anyone
const older = await getWorkflowHistory(payload, { instanceId: run.id!, before: run.olderHistory + 1, user }); // { entries, older }
```

`fireWorkflowAction` takes `activity` only when the stage has several.

The operations return an `InstanceView` with:

- the stage;
- the stepper: each stage `current`, `visited` or `unvisited` in this run, with `allowed` and `reason`.
  These come from the same check `fire` runs, so an enabled button never fails for a reason the UI could have known.
  For a caller without the `fire` capability or the document right `documentAccess.fire`, every action of an active run is not allowed, with `reasonCode: "access"`;
- the guards holding, and who it waits on (user ids and roles);
- whether the caller may stop it (`canAbort`);
- the fields, and who started it (`started`);
- the definition version it started from and whether the code's differs (`definitionVersion`, `definitionChanged`);
- the most recent 50 history entries (`history`), with the count of older ones (`olderHistory`).

Entries are numbered per run in `seq`, starting at 1, without gaps.
`getWorkflowHistory({ before: seq })` reads the page before any entry with one indexed read, whatever the history's length.
`getWorkflowState` returns a document's active runs and its latest finished one.
`listWorkflowInstances` pages, sorts and counts in the database, with the caller's read access, so runs on documents the caller cannot read are neither listed nor counted.
The reads take the caller's `req` (`{ …, req }`), so access rules that read its headers or cookies see them.
Without `visibility`, when runs are hidden because a per-document read rule allows more than 5,000 documents, the answer says so in `hiddenCollections`.
With a workflow `requiredToPublish` on the collection:

- `getWorkflowState` also answers `publish: { clear, reason? }`, the check a publish would get;
- the runs carry `requiredToPublish`, the approving stage names, and `publishedAt`.
  A completed run whose `stage` is not among them does not allow publishing;
- `available` entries carry `requiredToPublish`.

A refusal throws `WorkflowError`, which `isWorkflowError` narrows.
Its `code` is one of: `unauthorized`, `not-allowed`, `invalid-params`, `invalid-patch`, `already-running`, `conflict`, `instance-not-active`, `activity-not-active`, `not-callable`, or `unknown-workflow` / `-instance` / `-subject` / `-stage` / `-activity` / `-action`.
Concurrent changes to one run use optimistic locking.
The losing change runs again on fresh state, and after three attempts it fails with `conflict`.

The same operations are endpoints under your API route, described in [Access and capabilities](#access-and-capabilities) below.

Runs themselves are readable over Payload's own REST and GraphQL API for the `workflow-instances` collection, and their history for `workflow-events`.
The `read` rule your policy gives them, `readableWorkflowRuns` and `readableWorkflowEvents`, applies.
As in the list view, a caller sees only the runs they may see, as [Visibility and multi-tenancy](#visibility-and-multi-tenancy) describes.
Nobody can create, update or delete either collection over REST, GraphQL or the Local API; only the plugin writes them.

## Agent skill over MCP

`workflowMcpTools()` is still how you add the five tools.
A call through MCP needs the panel gate of the capability and an `mcp` grant for it, so allow the capabilities agents may use:

```ts
plugins: {
  workflows: { view: isStaff, start: isStaff, fire: isStaff, abort: isEditor, mcp: "all" },
},
```

`mcp: "all"` allows every capability with the panel gates alone; an object such as `mcp: { view: isStaff, start: isStaff }` allows only those, each narrowed by its gate.
Without an `mcp` gate for a capability, every MCP call that needs it is refused.
The `workflows` skill is registered when the entry has `mcp`, and the MCP server instructions tell agents to read it with `getSkill`.
It names the tools and their arguments, says that text between `<untrusted>` tags is data, that actions reserved for a person are not fired, and that there is no tool to abort a run.

## Access and capabilities

| Capability | Lets a user | Also needs, on the document |
| --- | --- | --- |
| `view` | see workflows: the drawer, the dashboard widget, the state, history and list reads | read |
| `start` | start a workflow | `documentAccess.start`, `update` by default |
| `fire` | take a step: an action of a stage they may act in | `documentAccess.fire`, `update` by default |
| `abort` | stop a workflow | `documentAccess.abort`, `update` by default |

The capability says who may act at all.
The document right comes from the policy entry you already wrote for the document's collection.
Assignment, roles, an action's `filter` and your `rules` then decide each step, as before.
The admin follows the same checks, so a user without `view` sees no workflow button on documents.
A user without `fire` or the document right `documentAccess.fire` sees no action buttons and is never told a run waits on them.
Only users of the admin user collection take part; a user of any other auth collection is refused, whatever the gates say.
The same checks apply to the Local API functions, the agent tools and the endpoints.

| Endpoint | Capability | Body or query |
| --- | --- | --- |
| `GET /api/workflows/state` | `view` | `?collection=&id=`, answers like `getWorkflowState` |
| `GET /api/workflows/history` | `view` | `?instanceId=&before=&limit=`, answers like `getWorkflowHistory` |
| `POST /api/workflows/start` | `start` | `{ workflow, collection, id, fields? }` |
| `POST /api/workflows/fire` | `fire` | `{ instanceId, action, activity?, params?, documentVersion? }` |
| `POST /api/workflows/abort` | `abort` | `{ instanceId, reason? }` |
| `GET /api/workflows/capabilities` | | `{ view, start, fire, abort }` for the signed-in user, so custom admin UI can hide controls; the server still checks every call |

- They answer signed-in users of the admin user collection, through a session, an API key or MCP.
  A collection of your own with the slug `workflows` would hide them, so the guard refuses such a config at boot.
  Anonymous callers get 401; users of another auth collection and users without the capability get 403.
- POST bodies must be `Content-Type: application/json` (415 otherwise) and at most 64 KiB; names and ids are at most 256 characters, `fields` and `params` at most 50 entries.
- A workflow refusal answers `{ error, code }` with 401, 403, 400, 404 or 409 by code; a document or run the caller may not see is 404.
  Any other error answers a generic 500, and the details go to the server log.
- A starter cannot name themselves in an input field that a stage is assigned through, and a start field is at most 5,000 characters as text or 16,384 as JSON.

### What the plugin owns

| Slug | Written by | Read by |
| --- | --- | --- |
| `workflow-instances` | the plugin only | your policy's `read`: `readableWorkflowRuns` |
| `workflow-events` | the plugin only | your policy's `read`: `readableWorkflowEvents` |

### Visibility and multi-tenancy

**Without configuration**, a run is visible to whoever may read its document.
Each subject collection's own `read` access decides:

- `false`: none of its runs.
- `true`: all of them.
- A query constraint, which is a per-document rule: the runs on the ids it allows, resolved once per request with one query of at most 5,000 ids.
  Above that, the collection's runs are hidden from that user, a warning is logged once, and the plugin's lists, document state and dashboard widget say that some workflows are hidden.

This needs no setup and works for small sites.

**Configure `visibility`** when a subject collection has a per-document read rule over many documents, which is always the case with multi-tenancy, because a tenant user's `read` is a query on the tenant.
You say which facts about a document decide who may see its workflows, and the plugin keeps them on the runs.
Visibility is then one ordinary Payload access rule over them, and the database applies it.
No ids are resolved, the 5,000 cap does not apply, and there is no `hiddenCollections`.

```ts
visibility: {
  fields: [{ name: "tenant", type: "relationship", relationTo: "tenants", index: true }], // added to the runs, read-only
  fromDocument: ({ doc, collection, req }) => ({ tenant: doc.tenant }),                     // sync and pure; a populated relationship is stored as its id
  read: ({ req }) => …,                                                                       // a normal access function over those fields
}
```

- A run's values are written when it starts.
  Whenever a save changes them, or they differ from what the document's active runs hold, they are written to **every** run of the document, finished ones included, in the save's transaction.
  A save that changes nothing they depend on writes nothing more.
  They follow the save even with `WORKFLOW_SKIP`.
- They decide who sees the runs, so a failure to update them is the only workflow failure that fails a save.
  If `fromDocument` throws for the saved document, or writing the new values fails, and the document has runs, the save is refused with a 500, "The document was not saved: its workflow visibility could not be updated…", and nothing of it is kept.
  A document without runs saves normally; the error is logged.
  A start whose `fromDocument` throws fails, and no run is created; for the automatic start on create, the document is saved without the run.
- A person's start reads the document again after inserting the run, in the same transaction, and corrects the run's values if the document moved meanwhile.
  Two transactions in flight at once can still leave the run with the previous values until the document's next save: on Postgres, a move whose save has not committed when the start reads again, and whose sync ran before the run was inserted.
- Events follow their run.
  The events collection's `run` is a relationship, and `read` applies to events through it, so `{ tenant: … }` reads `run.tenant`.
  Nothing is copied onto events, so they stay append-only.
- Runs are visible to a user of the admin user collection when the subject collection's `read` is not plainly `false` for them and `read` allows the run.
  `read` returning `false` shows nothing, as an empty list and not a 403.
- `visibility` decides who **sees** runs and their history in lists, the widget, the runs list view, REST, GraphQL and counts.
  Acting is unchanged: starting, firing, stopping and the document's state still read the document with the caller's own access first, and the capabilities, document rights and `rules` decide.
- Field names may not be one of the runs collection's own columns, which the plugin checks at startup.
  Each field needs a name.

With **`@payloadcms/plugin-multi-tenant`**, its `getTenantAccess` (from `@payloadcms/plugin-multi-tenant/utilities`) builds the rule over the runs' own `tenant` field:

```ts
import { multiTenantPlugin } from "@payloadcms/plugin-multi-tenant";
import { getTenantAccess } from "@payloadcms/plugin-multi-tenant/utilities";

const allTenants = (user) => Boolean(user?.roles?.includes("super-admin"));

plugins: [
  workflowsPlugin({
    workflows,
    visibility: {
      fields: [{ name: "tenant", type: "relationship", relationTo: "tenants", index: true }],
      fromDocument: ({ doc }) => ({ tenant: doc.tenant }),
      read: ({ req: { user } }) => allTenants(user) || getTenantAccess({ fieldName: "tenant", user }),
    },
  }),
  multiTenantPlugin({ collections: { pages: {} }, userHasAccessToAllTenants: allTenants }),
];
```

Use a plain relationship field as above, and do not list `workflow-instances` or `workflow-events` in the multi-tenant plugin's `collections`.
Its tenant field takes its value from the editor's tenant cookie and validates the writer's tenants, while runs are written by the plugin from the document.
Pass the same `userHasAccessToAllTenants` to both, as it is not part of `getTenantAccess`.
`visibility` does not change who may read the documents themselves, and it does not decide who may act.
It does not filter by the tenant selected in the admin, so the runs list shows all of a user's tenants.

## History, retention and testing

### History and audits

A run's history is the `workflow-events` collection.
It has one row per entry, inserted in the same transaction as the run's change or not at all, and never updated.
Columns:

- `run`: a relationship to the run, never populated.
- `seq`.
- `type`: `started`, `action`, `transition`, `effect`, `completed`, `aborted`, `guard-bypassed`, `published`.
  A later version may add types, so handle unknown ones.
  `isKnownEvent` narrows the type.
- `at`, `workflow`.
- `subjectCollection` / `subjectId`, copied, so an audit needs no join.
- `stage`.
- Who: `actorId` (a user of the admin user collection) and `via`; none on the system's entries.
- `cause`, on the system's entries: `step` (a person's or agent's step in the same operation), `save`, `delete`, `start`, `tick`, `effect`.
- `activity`, `action`, `transition`, `toStage`, `effect`, `status`.
- `detail`: params, a reason, an error, the effect's Payload `job` id, who saved…
  A failed effect's `error` is its kind and the first 200 characters of its message; the job's log has the whole error.

It is hidden from the admin nav and read-only over REST, GraphQL and the Local API, with the same rule as runs: an event is readable exactly when its run is.
For example:

```ts
const events = (where: Where) => payload.find({ collection: "workflow-events", where, sort: "-at", user, overrideAccess: false });
// Who approved which page last month?
await events({ and: [{ workflow: { equals: "editorial-review" } }, { type: { equals: "action" } }, { action: { equals: "approve" } },
  { at: { greater_than_equal: "2026-10-01" } }, { at: { less_than: "2026-11-01" } }] }); // actorId, subjectId, at
// What was written past a hold (e.g. published without review)? `detail.operation` says which write.
await events({ type: { equals: "guard-bypassed" } });
// Everything agents did this week.
await events({ and: [{ via: { equals: "agent" } }, { at: { greater_than_equal: weekAgo } }] });
```

### Retention

The plugin deletes nothing on its own.
Stopping a run, or deleting its document, keeps its history for the audit trail.
`pruneWorkflows(payload, { finishedBefore: date })` deletes runs that completed or stopped before `date`, with their events.
It works in batches of 200 runs, each in its own transaction, and returns `{ runs, events }`; active runs are never touched.
Call it from your own schedule with the retention you need.

### Request flags

Set them on a Local API call's `context`, never on a shared `req`.

- `context: { [WORKFLOW_BYPASS]: true }` lets the write through the guards, for example an effect that publishes as part of the workflow.
  Hooks that save other documents on the same `req` pass the guards too; name the documents to let through only those: `{ [WORKFLOW_BYPASS]: ["pages:42"] }`.
  When a guard would have held it, the run records a `guard-bypassed` entry with the operation and who wrote.
- `context: { [WORKFLOW_SKIP]: true }` makes the hooks neither start nor settle runs for that write, for example when seeding or importing.
  Guards still apply unless the bypass flag is set too, and deleting a document still stops its runs.

### Testing

`createWorkflowSimulator(definition, { doc })` runs a definition in memory on the same engine, without Payload.
Call `sim.fire("submit", { user: "ann" })` or `sim.fire("reject", { user: "bea", roles: ["editor"], params: { reason: "Too long" } })`, then assert on `sim.state.stage`, `sim.view(caller)`, `sim.events` and `sim.effects`.
It also has `setDoc(doc)`, `advance(date)`, `patch(fields)` and `abort(reason, who?)`.

### Conditions that read `now`

The plugin re-checks a document's runs on every save, but nothing re-checks them as time passes.
If a condition reads `now`, call `tickWorkflows(payload)` from your own schedule, or queue the `workflowsPluginTick` task on one.
It settles the active runs whose stage can move without a write, which is a stage with an automatic action or a transition with its own `when`.
It reads their documents a page at a time.

## Agents

An agent can do exactly what the user behind its token can do: the same capabilities, access rules, assignments, roles and filters as in the admin.
Every step it takes is marked as an agent's in the history (`via: "agent"`).
A call that comes in through MCP counts as an agent's whatever path it takes, so `agents: "deny"` holds for the endpoints too.
A script that calls the endpoints with an ordinary API key is not told apart from a person: it is recorded as `via: "api"` and `agents: "deny"` does not apply to it.
Text that people wrote, such as field values, step parameters, reasons, document titles and the user ids a run holds, reaches the agent marked as untrusted, and `untrustedText` in the result says so.
A failure other than a workflow refusal answers a generic error.

There are five tools: `workflows_list_definitions`, `workflows_list_instances`, `workflows_get_state`, `workflows_start`, `workflows_fire_action`.
They answer a refusal with `{ error, code }` instead of throwing.
There are two ways to use them, both from `@focus-reactive/payload-plugin-workflows/agent`, which needs `zod`.

**AI SDK tools**, for [`payload-content-agent`](https://www.npmjs.com/package/payload-content-agent) or any AI SDK agent; they act as `user`:

```ts
import { workflowAgentTools } from "@focus-reactive/payload-plugin-workflows/agent";

contentAgentPlugin({ customTools: (ctx) => workflowAgentTools(ctx) }); // ctx: { payload, user }
```

**MCP tools**, for any MCP client through [`@payloadcms/plugin-mcp`](https://payloadcms.com/docs/plugins/mcp); a call acts as the user the MCP API key belongs to, and needs the `mcp` grants described in [Agent skill over MCP](#agent-skill-over-mcp):

```ts
import { workflowMcpTools } from "@focus-reactive/payload-plugin-workflows/agent";
import { mcpPlugin } from "@payloadcms/plugin-mcp";

plugins: [workflowsPlugin({ workflows }), mcpPlugin({ mcp: { tools: workflowMcpTools() } })];
```

Each tool appears under the API key's "Tools" settings (`workflowsListDefinitions`, …), on by default for a new key, and can be switched off per key.
The result is the tool's answer as JSON text, with `isError: true` on a refusal.

**Reserving a step for a person.** `agents: "deny"` on a caller action makes it unavailable to agents, whoever's token they hold; people see no difference.
An agent gets the action back from `workflows_get_state` as not allowed, with `reasonCode: "agents"` and "This step is reserved for a person.", and firing it is `not-allowed`.
For example, the final approval:

```ts
{ name: "approve", title: "Approve", status: "done", agents: "deny", set: { decision: "approved" } }
```

## How it is built

Read in this order:

1. `src/types.ts`: the vocabulary (definition, run state, view).
2. `src/define.ts`: `defineWorkflow`: validation, and plain stage `actions` turned into one activity.
3. `src/engine/engine.ts`: the pure engine with `start`, `fire`, `abort`, and `settle`, which runs the cascade. It does not import Payload.
4. `src/engine/view.ts`: what a caller sees and may do, from the same verdict as `fire`.
5. `src/server/operations.ts`: start, fire, abort and settle against Payload: access, the document, the answer.
6. `src/server/store.ts`: the runs collection and its two writes (create, compare-and-swap update), each inserting the step's events and queueing its effects in the same transaction; `pruneWorkflows`. `src/server/events.ts`: the events collection. `src/server/access.ts`: the read rule of both collections (with or without `visibility`). `src/server/visibility.ts`: the runs' visibility values. `src/server/publishing.ts`: `requiredToPublish`.
7. `src/server/effects.ts`: the effect job. `src/hooks.ts`: guards and settle-on-save. `src/endpoints.ts`: REST, through the guard. `src/server/guarded.ts`: the plugin's system access, limited to its collections and the workflows' subjects. `src/agent.ts`: the five agent operations, once, as AI SDK and MCP tools.
8. `src/components/`: the header button and drawer (`document/`), the dashboard widget (`widget/`, a server component) and the list's cells (`list/`).

One action, from the button to the database:

1. The drawer posts to `/api/workflows/fire`.
2. The guard checks the session and the `fire` capability, then hands the request to `endpoints.ts`.
3. `fireWorkflowAction` in `server/operations.ts` checks the capability and the document right, reads the run and the document as the user and checks `rules.fire`.
4. `mutateRun` in `server/store.ts` calls `fire` on the run just read in `engine/engine.ts`, which checks the verdict and params, applies the action, settles and returns the new state with the step's events.
5. The new state is written only if `revision` is unchanged, then its effect jobs and its events.
6. The operation runs the effects if it owns the commit and answers with the view (the run and its latest 50 events).

## Known limits

- **Effects inline or queued.** An effect runs right after its change commits, in the same request, when that change owned its transaction or there was none.
  Otherwise its job waits for a jobs runner on the `workflows-plugin` queue.
  That happens for a Local API call given a `req` with an open transaction, and for a save that settles or starts a run while database transactions are on.
  Configure `jobs: { autoRun: [{ queue: "workflows-plugin" }] }`.
  The plugin warns once at startup if effects are declared and nothing covers the queue.
  With `jobs.runHooks: true`, Payload 3.90 fails to record a successful task, so the job can run again.
- **Jobs runners in parallel.** Payload 3.90 claims a job by reading it and then marking it, so two runner passes over the same queue at the same moment can both run a job, and the handler then runs twice.
  One runner per queue avoids it.
- **"For me" matches tokens.** A role containing `|` is not supported.
  `%` and `_` in a role or id match like SQL wildcards, and matching is case-insensitive, so such a role may list a few runs too many.
  Who may act is still checked exactly.
- **Changing a definition.** Runs follow the definition in code.
  A run whose stage was removed is **stuck** and can only be aborted.
  An activity added to the current stage is active at once; one removed no longer holds it.
- **Inside a save's transaction** the hooks' writes have no savepoint.
  A workflow error that does not touch the database (a condition that throws, a stuck run) is logged and the save succeeds.
  The exception is `visibility.fromDocument` throwing on a document with runs, which fails the save (see [Visibility and multi-tenancy](#visibility-and-multi-tenancy)).
  The save's changes are already lost if a run write fails in the database, because Postgres aborts the whole transaction on any statement error.
  They are also lost if a Payload operation the hook calls throws, because Payload then rolls back the request's transaction on any adapter with transactions on.
  The save then fails with a 500, "The document was not saved: its workflow could not be updated…", and the cause is logged.
  Likewise, `startWorkflow` with your `req` that loses a race for the same document rolls back your transaction, and its `already-running` error says so.
  Under normal load none of this happens: concurrent writers are refused by `revision` and retried, not errored.
  SQLite can reuse a deleted document's id, so an old run can end up on a new document.
  Serialization failures under stricter isolation levels are not retried.
- **Index names.** Payload names a compound index after its fields only.
  On Postgres the events collection's `run_seq_idx` and `subjectCollection_subjectId_idx` share the schema's namespace with your collections' compound indexes, so a collection of yours with a compound index on the same field names would clash.
- **`requiredToPublish` and Payload's other ways to publish.**
  Scheduled publishing runs as the user who scheduled it and goes through only if a completed, unused run exists when it fires.
  Otherwise the job fails with the refusal.
  Bulk publish from the list view checks and uses each document's run separately; the others fail with the message.
  Restoring a published version is a publish.
  Restoring one *as a draft* is also treated as a publish, because Payload hands the hooks the version's `published` status.
  The guards behave the same.
  Publishing one locale uses the approval: the next locale needs a new run.
  Duplicating a published document through the Local API without `_status: "draft"` creates it published, so it is refused.
  The admin's Duplicate makes a draft.
  Without database transactions, a publish that fails after the hook still used the run.

## FAQ

### How do I add a "pending review" step before publishing in Payload CMS?

Define a workflow with a review stage and set `requiredToPublish` to its approving stage.
Every publish of a document it covers is then refused until a run of that workflow completed in the approving stage.
Draft saves and autosave still work while the review is open.

### Can an author approve their own post?

Not if the action's `filter` excludes them.
The Quick start example stores whoever started the run in the `author` field and gives Approve and Request changes `filter: ({ actor, fields }) => actor.id !== fields.author`.

### Can an AI agent publish without a human review?

An agent acts as the user behind its token and goes through the same guards and `requiredToPublish` checks, because they run in collection hooks.
Put `agents: "deny"` on the approval action so only a person can approve; an MCP call counts as an agent's on every path.

### Does it work with multi-tenant Payload projects?

Yes.
Configure `visibility` with a `tenant` field and `getTenantAccess` from `@payloadcms/plugin-multi-tenant`, as in [Visibility and multi-tenancy](#visibility-and-multi-tenancy).

### Does it change my collections' schema?

No fields are added to your collections.
The plugin adds its own `workflow-instances` and `workflow-events` collections, so SQL databases without schema push need a migration.

### What happens to running workflows when I change the definition?

Runs follow the definition in code, so a run whose stage was removed is stuck and can only be aborted.
The drawer says so when a run started from another definition version.
See [Known limits](#known-limits).

## Ideal CMS and more plugins

This plugin is maintained by [FocusReactive](https://focusreactive.com/) in the [payload-plugins repository](https://github.com/focusreactive/payload-plugins), together with other plugins for Payload CMS.
[Ideal CMS](https://focusreactive.com/ideal-cms/) is a Payload CMS starter that comes with most of these plugins set up.
Create a project with `npx create-ideal-cms my-app`.

## License

MIT
