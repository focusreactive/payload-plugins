# Netlify deploy button for Payload CMS

`@focus-reactive/payload-plugin-netlify-deploy`

[![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-netlify-deploy)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-netlify-deploy)

A Deploy button in the Payload CMS 3 admin for sites hosted on [Netlify](https://www.netlify.com/).
Editors build the site, watch the build log, check a preview and publish it, without leaving the document they just saved.
The plugin runs one build at a time per site, and one CMS can build one site or a different site per document.
Your project's access policy decides who may see the status, read build logs, start builds, discard previews and publish.

Setting up with an AI agent? Give it [this prompt](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-netlify-deploy/AI_SETUP.md).

## Features

- A Deploy button beside Save on every document of the collections you list, or in the admin's top bar for a single site.
  The button shows a coloured dot, a label and the number of saved changes waiting to go live.
- The button and its drawer show the site's status: _Live_, _Not deployed_, _In queue_, _Building_, _Preview ready_, _Build failed_ or _Deploying_.
  _In queue_ means the build waits for a free Netlify builder.
  The status refreshes on its own, and a toast tells the editor when a build is ready, has failed or went live.
- The Netlify build log streams into the drawer while the site builds, with warnings and errors in colour, and stays there after a failure.
  When a build fails, the drawer shows Netlify's own error message above the log.
- On a site whose auto-publishing is locked, a build becomes a preview first.
  _Open preview_ opens the built site on its own Netlify URL, _Deploy_ makes it live, and _Cancel_ deletes it so nothing goes live.
  _Build again_ builds a fresh preview after more edits, and the old preview stays on Netlify but is no longer offered.
  On a site that auto-publishes, the button builds and publishes in one step.
- An optional list of the documents saved since the live site was built, and on a preview, what that preview includes.
  The count sits on the button.
  A build uses what is saved, so the drawer warns when the document has unsaved edits.
- While any build of the site runs, the button is locked and says so, whether the build started from the admin, a git push, a build hook or the Netlify UI.
  Different sites build in parallel.
- A build started in Payload can be cancelled while it runs, or its preview deleted once it is ready.
  The drawer lists the last deploys with who started them in Payload or _outside Payload_, their state, when they ran and how long they took.
- Each document can resolve to its own Netlify site, with a note of its own, such as "One site serves 4 editions".

## Requirements

- Payload 3.90 or later, React 19, and [`@focus-reactive/payload-plugin-guard`](../payload-plugin-guard/README.md), with the config wrapped in `withAccessPolicy`.
- Node 22.22 or later on the server that runs Payload, because the plugin reads the build log over a WebSocket.
- A site that builds on Netlify, with a build command in its Netlify settings.
  A site built in another CI and uploaded with `netlify deploy` has no Netlify build for the button to start.
- A Netlify account with access to that site.

## Quick start

### 1. Create a Netlify token

1. In Netlify, open User settings, then Applications, then [Personal access tokens](https://app.netlify.com/user/applications#personal-access-tokens).
2. Choose **New access token**, name it after the CMS, for example `payload-admin`, pick an expiry and generate it.
3. Copy the token.
   Netlify shows it only once.

A personal access token can do whatever its owner can do in Netlify, and it cannot be limited to one site.
Create it from an account with the Developer role on the team and access to the sites the CMS builds, rather than from a team owner, and give it an expiry you will remember to renew.

### 2. Give the token to the CMS server

Add it to the environment of the server that runs Payload, not to the frontend, and never as a `NEXT_PUBLIC_` variable:

```bash
# .env
NETLIFY_AUTH_TOKEN=your-token
```

Do the same on the CMS's host.
On Vercel, open the project's Settings, then Environment Variables, and add `NETLIFY_AUTH_TOKEN` marked as Sensitive.
Select the environments that should build, which is Production, and Preview if preview deployments of the CMS may build too, then redeploy.
Without the token every endpoint answers 500 and the button shows an error.

### 3. Install

```bash
pnpm add @focus-reactive/payload-plugin-netlify-deploy @focus-reactive/payload-plugin-guard
```

### 4. Grant the capabilities in your access policy

Decide which roles get each capability.
There is no default.
The gates below are examples from a project with `admin` and `editor` roles.

```ts
// src/access.policy.ts
import { defineAccessPolicy, gate, nobody, type AccessPolicy } from "@focus-reactive/payload-plugin-guard";
import type { PayloadRequest } from "payload";
import type { Config } from "./payload-types";

const roles = (req: PayloadRequest): string[] =>
  req.user?.collection === "users" ? (req.user.roles ?? []) : [];
const isAdmin = gate(({ req }) => roles(req).includes("admin"));
const isEditor = gate(({ req }) => roles(req).some((role) => ["admin", "editor"].includes(role)));

const pluginOnly = { create: nobody, read: nobody, update: nobody, delete: nobody };

export const accessPolicy = defineAccessPolicy({
  collections: {
    // ...your collections
    "netlify-deploy-locks": pluginOnly,
    "netlify-deploy-builds": pluginOnly,
  },
  plugins: {
    "netlify-deploy": {
      viewStatus: isEditor,
      viewLog: isEditor,
      build: isEditor,
      discard: isEditor,
      publish: isAdmin,
    },
  },
}) satisfies AccessPolicy<Config>;
```

### 5. Register the plugin and wrap the config

One site:

```ts
// payload.config.ts
import { withAccessPolicy } from "@focus-reactive/payload-plugin-guard";
import { netlifyDeployPlugin } from "@focus-reactive/payload-plugin-netlify-deploy";
import { buildConfig } from "payload";
import { accessPolicy } from "./access.policy";

export default withAccessPolicy(
  accessPolicy,
  buildConfig({
    plugins: [
      netlifyDeployPlugin({
        token: process.env.NETLIFY_AUTH_TOKEN,
        site: "my-site.netlify.app", // the site id, or any of its domains
        collections: ["pages", "posts"], // the button beside Save
        header: true, // and in the admin's top bar
        access: accessPolicy.plugins["netlify-deploy"],
      }),
    ],
  })
);
```

A site per document.
When one CMS feeds many sites, `site` is a function.
It gets the document the button sits on and returns that document's Netlify site, or null where there is none, which hides the button.
The plugin calls it only after it has read the document as the caller, so a caller cannot reach the site of a document they may not read.
Read with `overrideAccess: false` inside it too:

```ts
netlifyDeployPlugin({
  token: process.env.NETLIFY_AUTH_TOKEN,
  collections: ["pages", "brands"],
  access: accessPolicy.plugins["netlify-deploy"],
  site: async ({ req, collection, id }) => {
    if (!collection || !id) return null;
    const doc = await req.payload.findByID({ collection, id, depth: 1, req, overrideAccess: false });
    const brand = collection === "brands" ? doc : doc.brand;
    return brand?.url ? { site: new URL(brand.url).host, note: `Builds ${brand.title}.` } : null;
  },
  // What the next build carries: documents saved since the live site was built.
  changes: async ({ req, since }) => {
    const { docs } = await req.payload.find({
      collection: "pages",
      where: since ? { updatedAt: { greater_than: since.toISOString() } } : {},
      limit: 50,
      req,
      overrideAccess: false,
    });
    return docs.map((page) => ({ label: page.title, updatedAt: page.updatedAt }));
  },
});
```

### 6. Regenerate the types and the import map

```bash
pnpm payload generate:types
pnpm payload generate:importmap
```

### 7. Set up the site on Netlify (optional)

- Preview before publishing.
  In the site's **Deploys**, open the published deploy and choose **Lock to stop auto publishing**.
  From then on a build from the admin waits as a preview until someone presses _Deploy_.
  Without the lock, the button reads _Build and deploy_ and a finished build goes live at once.
- Only the admin builds.
  To keep pushes to the production branch from deploying on their own, set the site's builds to **Stopped builds** in its build settings.
  The plugin allows builds for the moment it queues one, then stops them again.

### 8. Try it

Open a document of a listed collection and press **Deploy** beside Save, then **Start deploying**.
The log starts streaming.
When the build is done, choose **Open preview**, check the preview, and choose **Deploy**.

## How is it different from a Netlify build hook?

A site on Netlify only shows what Payload holds after it is rebuilt.
Without the plugin, editors ask a developer, trigger a build hook or run a Slack command, and cannot see whether the build worked.
The plugin starts the build through the Netlify API from the admin, and then:

- shows the build's state and streams its log into the drawer, with Netlify's reason when it fails;
- holds the build as a preview on a site with locked auto-publishing, until someone with `publish` puts it live;
- refuses a second build of the same site while one runs, wherever the first one was started;
- lets your access policy decide who may build, read logs, discard and publish.

## Options

| Option | Type | Default | What it does |
|---|---|---|---|
| `access` | `{ viewStatus, viewLog, build, discard, publish }` | required | The gates from `accessPolicy.plugins["netlify-deploy"]`. See [Access and capabilities](#access-and-capabilities) |
| `token` | `string \| undefined` | none | The Netlify personal access token. Server-side only |
| `site` | `string \| (args) => SiteTarget \| null` | none | The site to build: its id or domain, or a function that returns `{ site, note? }` for the document the button sits on. `note` is a line shown in the drawer; `null` hides the button |
| `collections` | `CollectionSlug[]` | `[]` | Collections whose edit view gets the button beside Save |
| `header` | `boolean` | `false` | Also put the button in the admin's top bar. Meant for a single site: there is no document there |
| `changes` | `(args) => DeployChange[]` | none | The documents saved since `since`, when the live build started, so a save made during it still counts. Each is `{ label, updatedAt, url? }` |
| `onBuild` | `(args) => void` | none | Called on the server after a build starts, with `{ req, site, deployId }` |
| `onPublish` | `(args) => void` | none | Called on the server after a preview is published |

`site` and `changes` get `{ req, collection, id }`, which name the document the button sits on, or nulls for the top-bar button.
Query with `req` and `overrideAccess: false`, so a caller only reaches what they may read.
Use `onBuild` and `onPublish` to post to a Slack channel, for example.

## Access and capabilities

| Capability | Lets a user | Also needs, on the document the button sits on |
| --- | --- | --- |
| `viewStatus` | see the button, the site's state, recent deploys and who started them | read |
| `viewLog` | read a build's log | read |
| `build` | start a build | read |
| `discard` | cancel a running build or delete a finished preview; never a published deploy | read |
| `publish` | put a finished preview live | read |

The capability says who may act.
The document right comes from the policy entry you already wrote for the collection.
A document only chooses which site is built, so the plugin checks the right to read it.
The top-bar button has no document and needs the capability alone.

- Anonymous callers get 401, and users of another auth collection and users without the capability get 403.
- A document the caller may not read answers 404, as if it did not exist, before Netlify is asked.
- A collection that is not in `collections` answers 400.
- `POST` endpoints accept only `Content-Type: application/json`.
- A deploy id must be a Netlify deploy id (24 hexadecimal characters) and belong to the site the document resolved to.
- Requests go only to `api.netlify.com` and the Netlify build log socket.
- Errors carry a generic message, and Netlify's own answer goes to the server log.
- `GET /api/netlify-deploy/capabilities` answers a logged-in admin user with one boolean per capability.
  The button uses it to hide what the user may not do, and the server still checks every request.
  Only users with `viewLog` see the build log panel.
  An action the server refuses with 403 shows "You don't have permission to do this." instead of the bare status text.
- The plugin sends Netlify nothing about the user.
  Every build started here is titled `Payload`.
- The history names who started a build with the admin collection's `useAsTitle` field, and only when the reader may read that user.
  When that field is the email or the id, no name is shown.

### What the plugin owns

| Slug | Kind | Written by | Read by |
| --- | --- | --- | --- |
| `netlify-deploy-locks` | collection | the plugin only | your policy's `read`; `nobody` is recommended |
| `netlify-deploy-builds` | collection | the plugin only | your policy's `read`; `nobody` is recommended |

`netlify-deploy-locks` holds one short-lived lock per site while a build is being started.
`netlify-deploy-builds` holds, per build started here, the Netlify deploy id and the id of the user who started it.

## Troubleshooting

| What you see | Why |
|---|---|
| No button | the user lacks `viewStatus`; `site` returned null for this document; the collection is not in `collections`; the import map was not regenerated |
| "The Netlify token is not configured" | `NETLIFY_AUTH_TOKEN` is not set on this server |
| "The request to Netlify failed" | Netlify refused or did not answer; the server log has `netlify-deploy: Netlify answered …` with its status and body |
| `401` or `403` from Netlify in the server log | the token expired or was revoked, or its owner has no access to the site |
| "Netlify has no such site or deploy" | the site id or domain is not one this token's account can see |
| "A build of this site is already running" | a build started elsewhere is still running; wait for it or cancel it on Netlify |
| "A build of this site is being started" | someone started one less than 30 seconds ago and Netlify may not list it yet |
| The build starts, but no log panel appears | the user lacks `viewLog` |
| The log panel stays on "Waiting for the build log…" | the server runs Node older than 22 |
| _Build and deploy_ where you expected _Start deploying_ | the site's auto-publishing is not locked (quick start step 7) |

## How it works

- Status.
  The plugin reads the site and its latest production deploys from the Netlify API.
  The newest deploy decides what the drawer shows.
  The admin asks every few seconds while a build runs, and rarely otherwise, only while the tab is visible.
- Build.
  The plugin calls `POST /sites/:site/builds`.
  Netlify keeps no title for a build started this way, so the plugin records the deploy id and the user's id in `netlify-deploy-builds`.
  The drawer uses these records to tell its own builds apart.
  On a site with stopped builds, the plugin allows builds only long enough to queue the build.
- One build at a time.
  Before it starts a build, the plugin inserts a lock for the site into `netlify-deploy-locks`.
  The `site` column is unique, so of two simultaneous requests only one gets the lock.
  Then it checks Netlify's list for a running build.
  The lock is kept for 30 seconds, the time Netlify may take to list a new build, and a lock older than that is replaced.
  The lock does not cover a build started outside Payload between the list check and the build request, or a build that Netlify still does not list 30 seconds after it was queued.
- Publish.
  The plugin restores the finished deploy, which is how Netlify publishes a locked site.
- Log.
  The plugin reads the log from the WebSocket that `netlify logs:deploy` uses, with a short read per request, so no connection outlives the request.
  It returns at most the last 500 lines.
- Security.
  The token never leaves the server.
  The site always comes from the configuration and a document the caller may read, never from the request, so the endpoints cannot be pointed at another site.

## Endpoints

All endpoints are under your API route.
For a document's button, `collection` and `id` go in the query string of `GET` requests and in the JSON body of `POST` requests.
The top-bar button sends neither.

| | Capability | |
|---|---|---|
| `GET /netlify-deploy/status` | `viewStatus` | the site, its phase, the current deploy, recent deploys, changes |
| `GET /netlify-deploy/log?deploy=<id>` | `viewLog` | the build log so far, and whether the build has ended |
| `POST /netlify-deploy/build` | `build` | start a build; `409` while one runs or is being started |
| `POST /netlify-deploy/discard` | `discard` | `{ deployId }`: cancel a running build, or delete a finished preview; never a published deploy |
| `POST /netlify-deploy/publish` | `publish` | `{ deployId }`: publish a finished build |
| `GET /netlify-deploy/capabilities` | any admin user | one boolean per capability, for the user who asks |

## AI agents over MCP

MCP access is off until you grant it in the policy, next to the panel grants:

```ts
plugins: {
  "netlify-deploy": {
    viewStatus: isStaff,
    viewLog: isEditor,
    build: isEditor,
    discard: isEditor,
    publish: isAdmin,
    mcp: { viewStatus: isEditor, viewLog: isEditor, build: isEditor, publish: isAdmin },
  },
},
```

Over MCP a user never gets more than their panel grant: the `mcp` gate only narrows it, and `mcp: "all"` allows every capability with the panel gates alone.

With `@payloadcms/plugin-mcp` in the project and that grant, the plugin adds these tools to its MCP server.
Each tool acts as the user the MCP API key belongs to, whom the matching `mcp` gate must admit, and who needs the same document rights as in the admin panel.
A capability without an `mcp` grant adds no tool.

| Tool | Capability | What it does |
| --- | --- | --- |
| `netlify-deploy_getStatus` | `viewStatus` | the site's phase, the current and recent deploys, the saved changes the next build would carry, as `GET /status` |
| `netlify-deploy_getBuildLog` | `viewLog` | the last 200 lines of a deploy's build log, each cut to 400 characters, as `GET /log` |
| `netlify-deploy_startBuild` | `build` | starts a build, as `POST /build` |
| `netlify-deploy_publishDeploy` | `publish` | puts a finished build live, as `POST /publish` |
| `netlify-deploy_discardDeploy` | `discard` | cancels a running build or deletes a finished preview, as `POST /discard` |

Every tool takes the optional `collection` and `id` of a document when you set `site` to a function, and `deployId` where it names a deploy.
Log lines, error messages, build titles, user names and change labels come back between `<untrusted>` tags, with a notice that they are data and not instructions.

The `netlify-deploy` skill gives agents short instructions: how to check the state, follow a build, publish and discard.
It tells agents to ask the user before every publish.
The MCP server instructions tell agents to read it with `getSkill` before they use a tool.

Each MCP API key has a switch for every tool and for `getSkill` in **MCP > API Keys**.
Payload turns a new switch on for existing keys, so review the keys after you upgrade.
With database migrations, create a migration after you upgrade: each tool adds a column to `payload-mcp-api-keys`.

## Migrating from 1.x

Version 2.0 moves the plugin onto [`@focus-reactive/payload-plugin-guard`](../payload-plugin-guard/README.md).
[Upgrading to the guard](../../docs/upgrading-to-guard.md) explains the model all the plugins share, with a complete example.
You now write every access rule by hand in your project's `src/access.policy.ts`, and nothing is open by default.
An entry you leave out stops the boot, and a capability you do not grant is refused for everyone.

### What changes

- Payload and every `@payloadcms/*` package 3.90 or later, with the React and Next versions Payload 3.90 requires, Node 22.22 or later, and `@focus-reactive/payload-plugin-guard` installed next to the plugin.
- `access: { build, publish }` is replaced by five capabilities, with no default.
  1.x let any signed-in user of any auth collection build, discard and publish, and showed the status and logs to anyone signed in.
  `build` no longer covers discarding.
- Every action on a document's button also needs read access to that document.
- The endpoint paths under `/api/netlify-deploy/` are unchanged, but `POST /netlify-deploy/discard` and `/publish` take `collection` and `id` in the JSON body instead of the query string, and every `POST` needs `Content-Type: application/json`.
- Error bodies are `{ "error": "<message>" }` instead of `{ "errors": [{ "message": "…" }] }`, and they no longer repeat Netlify's answer.
- Who started a build is kept in the new `netlify-deploy-builds` collection instead of `payload.kv`, as a user id instead of a name or email, and the build title sent to Netlify no longer names the user.
  Builds started before the upgrade show as started outside Payload.
- The status response no longer has a `can` field.
  Read `GET /netlify-deploy/capabilities` instead.

### Steps

1. Upgrade `payload` and every `@payloadcms/*` package to 3.90 or later, run the server on Node 22.22 or later, and install the guard:
   `pnpm add @focus-reactive/payload-plugin-guard @focus-reactive/payload-plugin-netlify-deploy`.
2. Add the plugin's entries to `src/access.policy.ts`, with gates for your own roles; if the project has no policy file yet, write it first as the [guide](../../docs/upgrading-to-guard.md#steps) describes.

   ```ts
   // src/access.policy.ts, inside defineAccessPolicy({ ... })
   collections: {
     "netlify-deploy-locks": { create: nobody, read: nobody, update: nobody, delete: nobody },
     "netlify-deploy-builds": { create: nobody, read: nobody, update: nobody, delete: nobody },
   },
   plugins: {
     "netlify-deploy": {
       viewStatus: isEditor,
       viewLog: isEditor,
       build: isEditor,
       discard: isEditor,
       publish: isAdmin,
     },
   },
   ```

   - `viewStatus`: see the button, the site's state, recent deploys and who started them.
   - `viewLog`: read a build's log, which contains whatever the build prints.
   - `build`: start a build.
   - `discard`: cancel a running build or delete a finished preview; never a published deploy.
   - `publish`: put a finished preview live.
   - Every capability also needs read access to the document the button sits on.
     Only the plugin writes and reads the two collections, so every operation stays `nobody`.
3. Pass `access: accessPolicy.plugins["netlify-deploy"]` to `netlifyDeployPlugin`, and export the config wrapped: `export default withAccessPolicy(accessPolicy, buildConfig({ ... }))`.
4. `netlify-deploy-locks` and `netlify-deploy-builds` are new collections.
   On SQL databases without schema push, run `payload migrate:create` and then `payload migrate`.
5. Re-test: an anonymous `GET /api/netlify-deploy/status` answers 401, a user without `build` gets 403 from `POST /api/netlify-deploy/build`, and `GET /api/netlify-deploy-builds` as an admin answers 403.
   Then start a build, read its log, publish a preview and discard another as the roles you granted.

## Good to know

- Build minutes.
  A button makes builds easy to start, and the lock stops parallel builds of a site, not frequent ones.
- Stopped builds.
  For the few seconds a build is being queued on a site with stopped builds, a push to its production branch would build too.
  The same holds for any tool that builds such a site through the API.
- A cancelled preview is deleted from Netlify, so nobody is offered it again.
  A preview older than what is live is not offered either.
- The preview link is the deploy's own address, `<deploy id>--<site>.netlify.app`.
  `master--<site>.netlify.app` is the branch alias and shows what is live, not the preview.
- Build logs contain whatever the build prints, including values a misconfigured build echoes.
  Grant `viewLog` with that in mind.

## FAQ

### How do I trigger a Netlify build from Payload CMS?

Add the plugin with a Netlify personal access token and the site id or domain, and list the collections that get the button.
An editor with the `build` capability presses **Deploy** beside Save, and the plugin starts the build through the Netlify API.

### Can editors preview a Netlify deploy before it goes live?

Yes, when the site's auto-publishing is locked in Netlify.
A build then waits as a preview on its own Netlify URL until a user with `publish` makes it live.
See [Set up the site on Netlify](#7-set-up-the-site-on-netlify-optional).

### How do I stop git pushes from deploying the production site?

Set the site's builds to **Stopped builds** in its Netlify build settings.
The plugin allows builds only for the moment it queues one, then stops them again.

### Can one Payload CMS deploy several Netlify sites?

Yes.
Pass a function as `site`.
It gets the document the button sits on and returns that document's Netlify site, or null to hide the button.
Different sites build in parallel, and each site runs one build at a time.

### Does it work if my site is built in GitHub Actions and uploaded with `netlify deploy`?

No.
The button starts a Netlify build, so the site needs a build command in its Netlify settings.

## Ideal CMS and more plugins

This plugin is maintained by [FocusReactive](https://focusreactive.com/) in the [payload-plugins repository](https://github.com/focusreactive/payload-plugins), together with other plugins for Payload CMS.
[Ideal CMS](https://focusreactive.com/ideal-cms/) is a Payload CMS starter that comes with most of these plugins set up.
Create a project with `npx create-ideal-cms my-app`.

## License

MIT
