# AI integration prompt for @focus-reactive/payload-plugin-admin-kit

Paste this prompt into your AI coding agent, such as Claude Code, Cursor or Codex, to add the plugin to an existing Payload project.
To decide what the admin should look like for a client, use the [`tailor-payload-admin`](../../.agents/skills/tailor-payload-admin/SKILL.md) skill, which uses this prompt for the setup.

```
I want to tailor the admin of my Payload CMS v3 project using
@focus-reactive/payload-plugin-admin-kit. Follow these steps in order, and stop to ask me where a step says so.

## Rules you must follow

- Never write an access rule that admits every logged-in user: no `Boolean(req.user)`, no `() => true`,
  no `({ req }) => !!req.user`. A rule names a role, or it is `nobody`.
- Do not invent roles. Ask me which roles get each capability.
- A user without a role has no role. Never treat a missing role as an admin, neither in a gate nor in the
  kit's `roles(user)` option.
- Write every policy entry by hand in `src/access.policy.ts`. Nothing is open by default.
- When the boot or a request fails, fix the cause or ask me. Never use `anyone`, a looser gate,
  `overrideAccess` or a removed or disabled check to make an error go away.
- In a widget or view of mine, read data with `viewerList`, `aggregate` or `findAsViewer` from the package,
  never with a plain `payload.find`, which reads as an admin.

## How it works

The plugin replaces the admin sidebar, adds search, a Create menu, a settings dialog and a theme toggle to
the top bar, brands both themes, and builds a dashboard per role from widgets. It adds no collection.
Every number, row and search result is read with the viewer's own access.
It declares these capabilities, which the project grants in its access policy:
- `search`: the ⌘K search (GET /api/admin-kit/search).
- `customizeDashboard`: show, hide and reset one's own widgets (GET and POST /api/admin-kit/dashboard-settings).
  It gates the kit's settings only. Payload lets every signed-in user write their own preferences, and the
  dashboard layout is one of them, so do not present this gate as a way to lock a dashboard.
- `personalizeSidebar`: pin links in the sidebar and see one's own recent documents there (POST /api/admin-kit/sidebar).
  A person without it gets the same sidebar with no pins and no recent documents.
- `openView:<key>`: open the custom view with that key in the `views` option. One capability per view, none without views.
The `roles` lists in the options only narrow what a capability grants. They never add to it.

## Step 1: install

The kit is not on npm yet. Ask me where it comes from (a packed tarball or a workspace path), install it
from there, then install the guard:
pnpm add @focus-reactive/payload-plugin-guard

A tarball packed again under the same version can leave the old build in place. When I give you a new one,
reinstall with `--force`.

Check that `payload` and every `@payloadcms/*` package are 3.90 or later. If they are not, ask me before you
upgrade them, because that affects the whole project.
React 19 is required.

## Step 2: ask me about roles

Look at the auth collection named in `admin.user`: which field holds the role (`role` or `roles`), and which
values it has. Ask me:
"Which roles may search? Which may change their own dashboard? Which may pin links in the sidebar and see
their recent documents there? Which may open each custom view?"
If a collection has `enableQueryPresets: true`, or will need it for queues or list chips, also ask: "Which roles may share a saved view with others?"
Tell me how many users have no role, because those users will get none of them. If any access rule treats them as
admins today, name the rule and what they would lose, and don't change it before I agree. Wait for my answers.

## Step 3: the access policy file

Open `src/access.policy.ts`, or create it if the project has none, following the guard README
(`defineAccessPolicy`, `gate`, `filter`, `nobody`, checked with `satisfies AccessPolicy<Config>`).
If you create it, every collection and global of the config needs an entry: move each existing
`access` of the project into the file, and ask me for every rule you cannot read from the code.
Add this entry for the plugin:

plugins: {
  'admin-kit': {
    search: <the gate from my first answer>,
    customizeDashboard: <the gate from my second answer>,
    personalizeSidebar: <the gate from my third answer>,
    'openView:<key>': <the gate from my fourth answer>, // one line per custom view, none without views
  },
},

Only if a collection has `enableQueryPresets: true` (sidebar queues and list chips need it), also add:
collections: { 'payload-query-presets': 'payload-default' }
and limit who may share a saved view, because queues and list chips find theirs by title; the kit refuses to start with either until you do. Follow step 3 of
"Queues" in the plugin's README: a `filterConstraints` function exported from `src/access.policy.ts` and set in
`queryPresets` of the Payload config, with the roles from my answer.

## Step 4: register the plugin and wrap the config

// payload.config.ts
import { buildConfig } from 'payload'
import { withAccessPolicy } from '@focus-reactive/payload-plugin-guard'
import { adminKitPlugin, kitIcon } from '@focus-reactive/payload-plugin-admin-kit'
import { accessPolicy } from './access.policy'

export default withAccessPolicy(
  accessPolicy,
  buildConfig({
    // ...the existing config
    plugins: [
      adminKitPlugin({
        access: accessPolicy.plugins['admin-kit'],
        sidebar: {
          sections: [
            { title: 'Content', groups: [{
              label: 'Pages',
              icon: kitIcon('Files'),
              entries: [{ collection: 'pages', count: true, icon: kitIcon('FileText') }],
            }] },
          ],
        },
        search: { sources: [{ collection: 'pages', fields: ['title', 'slug'], subtitle: 'slug' }] },
      }),
    ],
  })
)

With `sidebar` set, every collection and global must be placed in a section, listed in `settings.entries`
or named in `sidebar.hidden`. The dev server log names the ones that are not. Each group is an
area on the sidebar's rail, an icon with a short caption: aim for four to eight, with one or two short words each,
and give every group and link an icon. `kitIcon` completes the names the kit ships. The first area, Home, comes
from the kit; don't add a group for it. `branding.logo` is optional. Leave the `chart*` colour tokens out, and
widget `span`s too, unless I ask for something the defaults don't give. The plugin README lists every option.

Run `payload generate:importmap` and `payload generate:types`, then start the app.
A missing or wrong policy entry stops the boot with a list of what to fix.
Fix each item; never loosen a rule to make an error go away.
Setting `enableQueryPresets` on a first collection adds a table: with migrations, run
`payload migrate:create add_query_presets && payload migrate`. The plugin itself needs no migration.

## Step 5: verify, and show me the output

With the app running, send each request and show me the status code.
Every one of them must be refused. If one succeeds, the policy is wrong: stop and tell me.
Requests 1 to 3 need `search` in the options, request 4 needs `dashboard`
and request 5 needs `sidebar`; skip those you did not configure.

1. Anonymous search, expect 401:
   curl -i 'http://localhost:3000/api/admin-kit/search?q=test'
2. The same request with the session cookie of a user whose role may not search, expect 403.
3. The same request with the session cookie of a user without a role, expect 403.
4. Anonymous write of a dashboard, expect 401:
   curl -i -X POST http://localhost:3000/api/admin-kit/dashboard-settings \
     -H 'Content-Type: application/json' -d '{"intent":"reset"}'
5. Anonymous pin, expect 401:
   curl -i -X POST http://localhost:3000/api/admin-kit/sidebar \
     -H 'Content-Type: application/json' -d '{"intent":"pin","pin":"collection:pages"}'

Send a session cookie together with an `Origin: http://localhost:3000` header, as a browser does.

Then sign in once per role and once as a user without a role. Check that the sidebar, the search results,
the Create menu, the dashboard and the settings dialog show only what that role may open. Go through every
area of the sidebar, open and collapsed, in the light and the dark theme, pin a link and reload, and open a document
and find it under "Recent documents". Check that a custom view answers "not found" to a role you did not grant that view's `openView:<key>`.
```
