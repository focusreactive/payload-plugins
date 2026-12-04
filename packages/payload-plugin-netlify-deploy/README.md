# Netlify deploy button for Payload CMS

`@focus-reactive/payload-plugin-netlify-deploy`

[![npm](https://img.shields.io/npm/v/@focus-reactive/payload-plugin-netlify-deploy)](https://www.npmjs.com/package/@focus-reactive/payload-plugin-netlify-deploy)

A **Deploy** button in the Payload CMS v3 admin for sites hosted on [Netlify](https://www.netlify.com/): editors build the site, watch the build log, check a preview and publish it, without leaving the document they just saved.
The plugin runs one build at a time per site, and works for one site as well as for a CMS that feeds dozens.
Your project's access policy decides who may see the status, read build logs, start builds, discard previews and publish.

Setting up with an AI agent? Give it [this prompt](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-netlify-deploy/AI_SETUP.md).

## Features

- **Deploy button beside Save**: on every document of the collections you list, or in the admin's top bar for a single site.
  It shows the state of the site at a glance: a coloured dot, a label and the number of saved changes waiting to go live.
- **Statuses**: the button and its drawer always say where the site is: _Live_, _Not deployed_, _In queue_ (waiting for a free Netlify builder), _Building_, _Preview ready_, _Build failed_, _Deploying_.
  They update by themselves, and a toast tells the editor when a build is ready, has failed or went live, wherever they are in the admin.
- **Live build log**: the Netlify log streams into the drawer while the site builds, with warnings and errors highlighted, and stays there after a failure.
  When a build fails, Netlify's own reason is shown above the log, word for word.
- **Preview before it goes live**: on a site whose auto-publishing is locked, a build becomes a preview first.
  _Open preview_ opens the built site on its own Netlify URL, _Deploy_ makes it live, _Build again_ builds a fresh preview after more edits (the old one stays on Netlify, no longer offered), and _Cancel_ deletes it so nothing goes live.
  On a site that auto-publishes, the button builds and publishes in one go.
- **What changed**: optionally, the list of documents saved since the live site was built, and on a preview, what that preview includes.
  The count sits on the button.
  A build uses what is saved, so the drawer warns when the document has unsaved edits.
- **One build at a time**: while any build of the site runs, started from the admin, a git push, a build hook or the Netlify UI, the button is locked and says so.
  Different sites build in parallel.
- **Cancel and history**: a build started in Payload can be cancelled while it runs, or its preview deleted once it is ready.
  The last deploys are listed with who started them in Payload (or _outside Payload_), their state, when they ran and how long they took.
- **Many sites**: each document can resolve to its own Netlify site, with a note of its own ("One site serves 4 editions…").

## Requirements

- Payload **3.90** or later, React 19, and [`@focus-reactive/payload-plugin-guard`](../payload-plugin-guard/README.md), with the config wrapped in `withAccessPolicy`.
- **Node 22.22** or later on the server that runs Payload: the build log is read over a WebSocket.
- A site that **builds on Netlify**: a build command in its Netlify settings.
  A site built in another CI and uploaded with `netlify deploy` has no Netlify build for the button to start.
- A Netlify account with access to that site.

## Quick start

### 1. Create a Netlify token

1. In Netlify, open **User settings → Applications → Personal access tokens** ([app.netlify.com/user/applications](https://app.netlify.com/user/applications#personal-access-tokens)).
2. Choose **New access token**, name it after the CMS (`payload-admin`), pick an expiry and generate it.
3. Copy the token: Netlify shows it only once.

A personal access token can do whatever its owner can do in Netlify; it cannot be limited to one site.
Create it from an account with the **Developer** role on the team and access to the sites the CMS builds, rather than from a team owner, and give it an expiry you will remember to renew.

### 2. Give the token to the CMS server

Add it to the environment of the server that runs Payload, not to the frontend, and never as a `NEXT_PUBLIC_` variable:

```bash
# .env
NETLIFY_AUTH_TOKEN=your-token
```

Do the same on the CMS's host.
On Vercel: **Project → Settings → Environment Variables**, add `NETLIFY_AUTH_TOKEN`, mark it **Sensitive**, select the environments that should build (Production, and Preview if preview deployments of the CMS may build too) and redeploy.
Without the token every endpoint answers 500 and the button shows an error.

### 3. Install

```bash
pnpm add @focus-reactive/payload-plugin-netlify-deploy @focus-reactive/payload-plugin-guard
```

### 4. Grant the capabilities in your access policy

Decide which roles get each capability; there is no default.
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

A site per document: when one CMS feeds many sites, `site` is a function.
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

- **Preview before publishing**: in the site's **Deploys**, open the published deploy and choose **Lock to stop auto publishing**.
  From then on a build from the admin waits as a preview until someone presses _Deploy_.
  Without the lock, the button reads _Build and deploy_ and a finished build goes live at once.
- **Only the admin builds**: to keep pushes to the production branch from deploying by themselves, set the site's builds to **Stopped builds** in its build settings.
  The plugin allows builds for the moment it queues one, then stops them again.

### 8. Try it

Open a document of a listed collection and press **Deploy** beside Save, then **Start deploying**.
The log starts streaming; when the build is done, **Open preview**, check it, and **Deploy**.

## How is it different from a Netlify build hook?

A site on Netlify only shows what Payload holds after it is rebuilt.
Without the plugin, editors usually ask a developer, trigger a build hook or run a Slack command, and then wait without seeing whether the build worked.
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

`site` and `changes` get `{ req, collection, id }`: the document the button sits on, or nulls for the top-bar button.
Query with `req` and `overrideAccess: false`, so a caller only reaches what they may read.
Use `onBuild` and `onPublish` to tell a Slack channel, for instance.

## Access and capabilities

| Capability | Lets a user | Also needs, on the document the button sits on |
| --- | --- | --- |
| `viewStatus` | see the button, the site's state, recent deploys and who started them | read |
| `viewLog` | read a build's log | read |
| `build` | start a build | read |
| `discard` | cancel a running build or delete a finished preview; never a published deploy | read |
| `publish` | put a finished preview live | read |

The capability says who may act at all; the document right comes from the policy entry you already wrote for the collection.
A document only chooses which site is built, so reading it is the right that is checked; the top-bar button has no document and needs the capability alone.

- Anonymous callers get 401; users of another auth collection and users without the capability get 403.
- A document the caller may not read answers 404, as if it did not exist, before Netlify is asked.
- A collection that is not in `collections` answers 400.
- `POST` endpoints accept only `Content-Type: application/json`.
- A deploy id must be a Netlify deploy id (24 hexadecimal characters) and belong to the site the document resolved to.
- Requests go only to `api.netlify.com` and the Netlify build log socket.
- Errors carry a generic message; Netlify's own answer goes to the server log.
- `GET /api/netlify-deploy/capabilities` answers a logged-in admin user with one boolean per capability; the button uses it to hide what the user may not do, and the server still checks every request.
  The build log panel is shown only to users with `viewLog`.
  An action the server refuses (403) shows "You don't have permission to do this." instead of the bare status text.
- Netlify is never sent anything about the user: every build started here is titled `Payload`.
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

- **Status**: the plugin reads the site and its latest production deploys from the Netlify API.
  The newest deploy decides what the drawer shows.
  The admin asks every few seconds while a build runs, and rarely otherwise, only while the tab is visible.
- **Build**: `POST /sites/:site/builds`.
  Netlify keeps no title for a build started this way, so the plugin records the deploy id and the user's id in `netlify-deploy-builds`, which is how the drawer knows its own builds.
  A site with stopped builds has them allowed just long enough to queue the build.
- **One build at a time**: before it starts a build, the plugin inserts a lock for the site into `netlify-deploy-locks`, whose `site` column is unique, so of two simultaneous requests only one gets the lock.
  Then it checks Netlify's list for a running build.
  The lock is kept for 30 seconds, the time Netlify may take to list a new build, and a lock older than that is replaced.
  What it cannot cover: a build started outside Payload between the list check and the build request, and a build that Netlify still does not list 30 seconds after it was queued.
- **Publish**: restores the finished deploy, which is how a locked site is published.
- **Log**: read from the WebSocket that `netlify logs:deploy` uses, a short read per request, so no connection outlives it; at most the last 500 lines are returned.
- **Security**: the token never leaves the server.
  The site always comes from the configuration and a document the caller may read, never from the request, so the endpoints cannot be pointed at another site.

## Endpoints

All under your API route.
For a document's button, `collection` and `id` go in the query string of `GET` requests and in the JSON body of `POST` requests; the top-bar button sends neither.

| | Capability | |
|---|---|---|
| `GET /netlify-deploy/status` | `viewStatus` | the site, its phase, the current deploy, recent deploys, changes |
| `GET /netlify-deploy/log?deploy=<id>` | `viewLog` | the build log so far, and whether the build has ended |
| `POST /netlify-deploy/build` | `build` | start a build; `409` while one runs or is being started |
| `POST /netlify-deploy/discard` | `discard` | `{ deployId }`: cancel a running build, or delete a finished preview; never a published deploy |
| `POST /netlify-deploy/publish` | `publish` | `{ deployId }`: publish a finished build |
| `GET /netlify-deploy/capabilities` | any admin user | one boolean per capability, for the user who asks |

## Migrating from 1.x

2.0 moves the plugin onto [`@focus-reactive/payload-plugin-guard`](../payload-plugin-guard/README.md); [Upgrading to the guard](../../docs/upgrading-to-guard.md) explains the model all the plugins share, with a complete example.
Every access rule is now written by hand in your project's `src/access.policy.ts`, and nothing is open by default.
An entry you leave out stops the boot, and a capability you do not grant is refused for everyone.

### What changes

- Payload and every `@payloadcms/*` package 3.90 or later, with the React and Next versions Payload 3.90 requires, Node 22.22 or later, and `@focus-reactive/payload-plugin-guard` installed next to the plugin.
- `access: { build, publish }` is replaced by five capabilities, with no default: 1.x let any signed-in user of any auth collection build, discard and publish, and showed the status and logs to anyone signed in.
  `build` no longer covers discarding.
- Every action on a document's button also needs read access to that document.
- The endpoint paths under `/api/netlify-deploy/` are unchanged, but `POST /netlify-deploy/discard` and `/publish` take `collection` and `id` in the JSON body instead of the query string, and every `POST` needs `Content-Type: application/json`.
- Error bodies are `{ "error": "<message>" }` instead of `{ "errors": [{ "message": "…" }] }`, and they no longer repeat Netlify's answer.
- Who started a build is kept in the new `netlify-deploy-builds` collection instead of `payload.kv`, as a user id instead of a name or email, and the build title sent to Netlify no longer names the user.
  Builds started before the upgrade show as started outside Payload.
- The status response no longer has a `can` field; read `GET /netlify-deploy/capabilities` instead.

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
   - Every capability also needs read access to the document the button sits on; the two collections are written and read only by the plugin, so every operation stays `nobody`.
3. Pass `access: accessPolicy.plugins["netlify-deploy"]` to `netlifyDeployPlugin`, and export the config wrapped: `export default withAccessPolicy(accessPolicy, buildConfig({ ... }))`.
4. Database: `netlify-deploy-locks` and `netlify-deploy-builds` are new collections; on SQL databases without schema push, run `payload migrate:create` and then `payload migrate`.
5. Re-test: an anonymous `GET /api/netlify-deploy/status` answers 401, a user without `build` gets 403 from `POST /api/netlify-deploy/build`, and `GET /api/netlify-deploy-builds` as an admin answers 403; then start a build, read its log, publish a preview and discard another as the roles you granted.

## Good to know

- **Build minutes**: a button makes builds easy to start.
  The lock stops parallel builds of a site, not frequent ones.
- **Stopped builds**: for the few seconds a build is being queued on a site with stopped builds, a push to its production branch would build too.
  The same holds for any tool that builds such a site through the API.
- **A cancelled preview** is deleted from Netlify, so nobody is offered it again.
  A preview older than what is live is not offered either.
- **The preview link** is the deploy's own address (`<deploy id>--<site>.netlify.app`).
  `master--<site>.netlify.app` is the branch alias and shows what is live, not the preview.
- **Build logs** contain whatever the build prints, including values a misconfigured build echoes; grant `viewLog` with that in mind.

## FAQ

### How do I trigger a Netlify build from Payload CMS?

Add the plugin with a Netlify personal access token and the site id or domain, and list the collections that get the button.
An editor with the `build` capability presses **Deploy** beside Save, and the plugin starts the build through the Netlify API.

### Can editors preview a Netlify deploy before it goes live?

Yes, when the site's auto-publishing is locked in Netlify (**Lock to stop auto publishing**).
A build then waits as a preview with its own Netlify URL, until a user with `publish` presses _Deploy_.

### How do I stop git pushes from deploying the production site?

Set the site's builds to **Stopped builds** in its Netlify build settings.
The plugin allows builds only for the moment it queues one, then stops them again.

### Can one Payload CMS deploy several Netlify sites?

Yes.
Pass a function as `site`; it gets the document the button sits on and returns that document's Netlify site, or null to hide the button.
Different sites build in parallel, and each site runs one build at a time.

### Does it work if my site is built in GitHub Actions and uploaded with `netlify deploy`?

No.
The button starts a Netlify build, so the site needs a build command in its Netlify settings.

## License

MIT
