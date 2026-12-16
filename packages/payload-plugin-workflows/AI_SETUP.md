# AI integration prompt for @focus-reactive/payload-plugin-workflows

Paste this prompt into your AI coding agent, such as Claude Code, Cursor or Codex, to add the plugin to an existing Payload project.

```
I want to add editorial workflows to my Payload CMS v3 project using
@focus-reactive/payload-plugin-workflows. Follow these steps in order, and stop to ask me where a step says so.

## Rules you must follow

- Never write an access rule that admits every logged-in user: no `Boolean(req.user)`, no `() => true`,
  no `({ req }) => !!req.user`. A rule names a role, or it is `nobody`.
- Do not invent roles. Ask me which roles get each capability of the plugin.
- Write every policy entry by hand in `src/access.policy.ts`, and grant each capability and each
  collection right explicitly to the roles I name. Nothing is open by default.
- When the boot or a request fails, fix the cause or ask me. Never use `anyone`, a looser gate,
  `overrideAccess` or a removed or disabled check to make an error go away.
- Do not add `overrideAccess: true` anywhere, and do not add `access` to the plugin's collections.

## How it works

A workflow is written in TypeScript as stages (Draft → Review → Approved), each with the actions people
may take (Submit, Approve, Request changes) and transitions between stages. Editors get a workflow button
in the admin header of the document that opens a drawer: the stages, whose turn it is, their action buttons and a history.
A "Workflows" dashboard widget shows what waits on each user. A stage's guard can hold publishing until
review is done (in the admin, REST, GraphQL and the Local API). Nothing is added to your collections; the
plugin adds two that only it writes: "workflow-instances" (runs, the read-only Workflows list in the nav)
and "workflow-events" (their history). Its endpoints live under /api/workflows/.
It declares four capabilities that the project grants in its access policy:
- `view`: see workflows (the drawer, the dashboard widget, GET /api/workflows/state and /history).
- `start`: start a workflow on a document. The caller also needs update rights on the document.
- `fire`: take a step in a workflow. The caller also needs update rights on the document.
- `abort`: stop a workflow. The caller also needs update rights on the document.
Who may read runs follows who may read their documents.

## Step 1: install

pnpm add @focus-reactive/payload-plugin-workflows @focus-reactive/payload-plugin-guard

Check that `payload` and `@payloadcms/ui` are 3.90 or later; if they are not, upgrade them first.
React 19 is required; `zod` 3.25+ or 4 only for the agent tools.

## Step 2: ask me about collections, stages and roles

Ask me which collections need a review, and which stages and steps it has, if that is not obvious.
Look at the auth collection named in `admin.user` and the roles it has. Ask me:
"Which roles may see workflows?", "Which roles may start a workflow?",
"Which roles may take steps in a workflow?" and "Which roles may stop a workflow?"
Wait for my answers. Write each answer as a gate in the policy file in step 4.

## Step 3: the workflow definition

Create src/workflows/editorialReview.ts. Replace 'posts' with the collection from my answer.

import { defineWorkflow, type CallerCondition } from '@focus-reactive/payload-plugin-workflows'

const notAuthor: CallerCondition = ({ actor, fields }) => actor.id !== fields.author // no self-review

export const editorialReview = defineWorkflow({
  name: 'editorial-review',
  title: 'Editorial review',
  collections: ['posts'],
  initialStage: 'draft',            // no `start`: someone starts it from the drawer
  requiredToPublish: 'approved',    // every publish needs an approved review of that content
  fields: [
    { name: 'author', type: 'user', initialValue: ({ actor }) => actor.id },
    { name: 'decision', type: 'string' },
    { name: 'reason', type: 'text' },
  ],
  stages: [
    {
      name: 'draft',
      title: 'Draft',
      assignee: 'author',           // only whoever started the run
      actions: [{ name: 'submit', title: 'Submit for review', status: 'done' }],
      transitions: [{ name: 'to-review', to: 'review' }], // no `when`: once submitted
    },
    {
      name: 'review',
      title: 'Review',
      // roles: ['editor'],         // if users have roles: only they may act here
      actions: [
        { name: 'reset', when: () => true, set: { decision: null, reason: null } }, // automatic, on entry
        { name: 'approve', title: 'Approve', status: 'done', agents: 'deny', filter: notAuthor,
          set: { decision: 'approved' } },
        { name: 'reject', title: 'Request changes', status: 'done', filter: notAuthor,
          params: [{ name: 'reason', type: 'text', required: true }],
          set: ({ params }) => ({ decision: 'rejected', reason: params.reason }) },
      ],
      transitions: [
        { name: 'approved', to: 'approved', when: ({ fields }) => fields.decision === 'approved' },
        { name: 'back', to: 'draft', when: ({ fields }) => fields.decision === 'rejected' },
      ],
    },
    { name: 'approved', title: 'Approved' }, // no transitions: entering it completes the run
  ],
})

defineWorkflow throws one error listing every problem with its path.
`requiredToPublish` and guards on 'publish' need drafts on the collection (versions: { drafts: true });
without them the plugin refuses the config.

## Step 4: the access policy file

Open `src/access.policy.ts`, or create it if the project has none, following the guard README
(`defineAccessPolicy`, `gate`, `filter`, `nobody`, `anyone`, checked with `satisfies AccessPolicy<Config>`).
If you create it, every collection and global of the config needs an entry: move each existing
`access` of the project into the file, and ask me for every rule you cannot read from the code.
Add these entries for this plugin:

import { readableWorkflowEvents, readableWorkflowRuns } from '@focus-reactive/payload-plugin-workflows'

collections: {
  'workflow-instances': { create: nobody, read: readableWorkflowRuns, update: nobody, delete: nobody },
  'workflow-events': { create: nobody, read: readableWorkflowEvents, update: nobody, delete: nobody },
},
plugins: {
  workflows: {
    view: <the gate from my first answer>,
    start: <the gate from my second answer>,
    fire: <the gate from my third answer>,
    abort: <the gate from my fourth answer>,
  },
},

## Step 5: register the plugin and wrap the config

// payload.config.ts
import { buildConfig } from 'payload'
import { withAccessPolicy } from '@focus-reactive/payload-plugin-guard'
import { workflowsPlugin } from '@focus-reactive/payload-plugin-workflows'
import { editorialReview } from './workflows/editorialReview'
import { accessPolicy } from './access.policy'

export default withAccessPolicy(
  accessPolicy,
  buildConfig({
    // ...the existing config
    plugins: [
      // after any plugin that creates the collections the workflow names
      workflowsPlugin({ workflows: [editorialReview], access: accessPolicy.plugins.workflows }),
    ],
  })
)

Run `payload generate:importmap` and `payload generate:types`, then start the app.
A missing or wrong policy entry stops the boot with a list of what to fix.
Fix each item; never loosen a rule to make an error go away.
Postgres / SQLite with migrations: run `payload migrate:create add_workflows && payload migrate`.
Only if an action names effects: they run as Payload jobs on the "workflows-plugin" queue; add
jobs: { autoRun: [{ queue: 'workflows-plugin' }] } to the config, or run that queue from a cron.

## Step 6: verify, and show me the output

With the app running, send each request and show me the status code.
Every one of them must be refused. If one succeeds, the policy is wrong: stop and tell me.

1. Anonymous start, expect 401:
   curl -i -X POST http://localhost:3000/api/workflows/start -H 'Content-Type: application/json' -d '{"workflow":"editorial-review","collection":"posts","id":"<post id>"}'
2. The same request with the session cookie of a user whose role may not start workflows, expect 403.
3. The same request as a user who may start workflows but may not update that post, expect 403 or 404.
4. Anonymous state read, expect 401:
   curl -i 'http://localhost:3000/api/workflows/state?collection=posts&id=<post id>'
5. A write to the runs collection with an admin's session cookie, expect 403:
   curl -i -X POST http://localhost:3000/api/workflow-instances -H 'Content-Type: application/json' -d '{}'

Then, as a user who may start workflows, open a post, press the workflow button in the header, Start workflow and
Submit for review. As another user press Publish: it is refused. Approve in the drawer and Publish goes
through. The dashboard shows the Workflows widget with the documents waiting on you.

Optional:
- MCP (@payloadcms/plugin-mcp): calls act as the API key's user, recorded as an AI agent.
  import { workflowMcpTools } from '@focus-reactive/payload-plugin-workflows/agent'
  mcpPlugin({ mcp: { tools: workflowMcpTools() } })
- payload-content-agent: contentAgentPlugin({ customTools: (ctx) => workflowAgentTools(ctx) }),
  workflowAgentTools from the same /agent import. Both need zod.
- Multi-tenant projects: pass visibility: { fields, fromDocument, read } so runs follow the tenant; see
  "Visibility and multi-tenancy" in the plugin README.
```
