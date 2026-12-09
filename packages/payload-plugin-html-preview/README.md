# HTML preview for Payload CMS

`@focus-reactive/payload-plugin-html-preview`

Live preview and click-to-edit for [Payload CMS](https://payloadcms.com/) on any frontend that renders HTML: a static site generator, a template engine, a PHP app.
The CMS asks your site to render the document with its own templates and shows that page in the admin's live preview, sandboxed and proxied through the CMS.
The site needs no React and no client SDK.

Setting up with an AI agent? Give it [this prompt](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-html-preview/AI_SETUP.md).

## Features

- **Preview of saved and unsaved edits.** Your site's real templates render the page, so reordered blocks, hidden rows, conditionals and formatted dates show as they will on the site.
- **Click-to-edit.** A click on a section or card in the preview opens it in the admin: it switches to the right tab, including tabs inside blocks, expands collapsed rows and scrolls to the field.
- **Other documents in a drawer.** A click on content from another collection, such as the header on a settings document, a FAQ entry or an author, opens that document in Payload's drawer over the page and keeps the unsaved edits.
- **Form to preview.** Focusing a field in the admin scrolls the preview to its block and highlights it.
- **Only attributes on the site.** The CMS injects the preview scripts; the site prints `data-payload-*` attributes in preview renders only.
- **Isolated from the admin.** The preview runs in a sandbox with an opaque origin, so a script in the site's HTML, or in content an editor stored, cannot act with the session of the person looking at it.

## Requirements

- Payload `^3.90.0`, and every `@payloadcms/*` package at 3.90 or later.
- Node 22.22 or later.
- [`@focus-reactive/payload-plugin-guard`](../payload-plugin-guard/README.md), with the config wrapped in `withAccessPolicy`.
  Your project's access policy file decides who may see previews.

## Quick start

### 1. Install

In the CMS:

```bash
pnpm add @focus-reactive/payload-plugin-html-preview @focus-reactive/payload-plugin-guard
```

The site needs only a render endpoint, described in [Give the site a render endpoint](#give-the-site-a-render-endpoint).

### 2. Grant the capability in your access policy

```ts
// src/access.policy.ts
import { defineAccessPolicy, gate, type AccessPolicy } from "@focus-reactive/payload-plugin-guard";
import type { Config } from "./payload-types";

const isEditor = gate(({ req }) =>
  req.user?.collection === "users" && (req.user.roles ?? []).some((role) => ["admin", "editor"].includes(role))
);

export const accessPolicy = defineAccessPolicy({
  // ...collections, globals and jobs
  plugins: {
    "html-preview": { preview: isEditor },
  },
}) satisfies AccessPolicy<Config>;
```

The plugin owns no collections or globals, so this is its only entry.

### 3. Register the plugin and wrap the config

```ts
// payload.config.ts
import { withAccessPolicy } from "@focus-reactive/payload-plugin-guard";
import { htmlPreviewPlugin } from "@focus-reactive/payload-plugin-html-preview";
import { accessPolicy } from "./access.policy";

export default withAccessPolicy(
  accessPolicy,
  buildConfig({
    plugins: [
      htmlPreviewPlugin({
        collections: ["pages"],
        // The only origins the CMS fetches pages and their files from.
        siteOrigins: ["https://my-site.com"],
        // Where the site renders a document. `data` is the unsaved form data, or null for the saved document.
        site: async ({ req, id }) => {
          // Pass `req`, and keep access control on.
          const page = await req.payload.findByID({ collection: "pages", id, req, overrideAccess: false });
          return {
            url: `https://my-site.com/api/preview?slug=${encodeURIComponent(page.slug)}`,
            headers: { "X-Preview-Secret": process.env.PREVIEW_SECRET ?? "" },
          };
        },
        // Keeps the preview's scroll clear of a fixed header: a px length, or the header's selector.
        scrollOffset: ".header",
        access: accessPolicy.plugins["html-preview"],
      }),
    ],
  })
);
```

### 4. Regenerate the import map

```bash
pnpm payload generate:importmap
```

The plugin adds a component to the edit view of each listed collection.
Then give the site a render endpoint and mark what can be clicked, as the next section describes.

## Site setup

### Give the site a render endpoint

The plugin calls the `url` that `site` returns:

| Request | The site answers with |
|---|---|
| `GET url` | the saved document's page |
| `POST url` with `{ "doc": { ... } }` as JSON | the page rendered from that document: the editor's unsaved form data, read like a stored document (relationships populated, `afterRead` hooks run) |

The origin of `url` must be in `siteOrigins`, and the site must answer directly.
The plugin does not follow a redirect; the preview shows an error instead.
The CMS fetches relative urls in the page (`css/app.css`, `img/logo.svg`) from the same origin.
If the page lives in a subdirectory, return `basePath: "nyc/"` or send an `X-Preview-Base: nyc/` header.

Check the secret in the endpoint, because the endpoint renders pages that are not public in Payload.

The endpoint renders with the templates the site is built from, so what it needs depends on the stack:

| Stack | Install on the site | Endpoint |
|---|---|---|
| Astro | an adapter for on-demand rendering: `npx astro add netlify` (or `node`, `vercel`) | a page rendered on demand |
| Eleventy | `npm install nunjucks`: the function renders the templates without Eleventy | a function that renders the site's Nunjucks templates |
| Nunjucks in a Gulp or Webpack build, or on a Node server | nothing new; `express` if the endpoint is a Node server | a function or a route with the build's environment and filters |

#### Astro

With on-demand rendering (`output: "server"` or `prerender = false`):

```astro
---
// src/pages/preview/[slug].astro
export const prerender = false;

if (Astro.request.headers.get("x-preview-secret") !== import.meta.env.PREVIEW_SECRET) {
  return new Response("Forbidden", { status: 401 });
}
const page =
  Astro.request.method === "POST"
    ? (await Astro.request.json()).doc
    : await getPage(Astro.params.slug); // your usual Payload query
---
<PageLayout page={page} preview />
```

#### Eleventy

The templates do not need Eleventy to render.
A Nunjucks environment on `_includes` with the site's filters renders them the same way.
Keep the filters in a module that both `.eleventy.js` and the function import.
On Netlify:

```js
// netlify/functions/preview.mjs
import nunjucks from "nunjucks";
import filters from "../../src/filters.js"; // the object .eleventy.js registers

const env = nunjucks.configure("src/_includes", { autoescape: true });
for (const [name, filter] of Object.entries(filters)) env.addFilter(name, filter);

export default async (req) => {
  if (req.headers.get("x-preview-secret") !== process.env.PREVIEW_SECRET) {
    return new Response("Forbidden", { status: 401 });
  }
  const page =
    req.method === "POST"
      ? (await req.json()).doc
      : await getPage(new URL(req.url).searchParams.get("slug")); // your usual Payload query
  // The same data the template gets in the build.
  return new Response(env.render("layouts/page.njk", { page, preview: true }), {
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
};
```

```toml
# netlify.toml: the function reads the templates from disk, so they ship with it
[functions]
  included_files = ["src/_includes/**"]
```

Register the shortcodes and globals the templates use on this environment too.

#### Nunjucks

A site built with Gulp or Webpack renders its pages with a Nunjucks environment the build sets up.
The endpoint imports the same modules and renders one page.
These modules are that environment with its filters, and whatever turns Payload's response into the data each template gets.
On a Node server it is a route:

```js
app.all("/api/preview", express.json({ limit: "5mb" }), async (req, res) => {
  if (req.get("x-preview-secret") !== process.env.PREVIEW_SECRET) return res.sendStatus(401);
  const page = req.method === "POST" ? req.body.doc : await getPage(req.query.slug);
  res.send(env.render("page.njk", { page, preview: true }));
});
```

On a static host it is a function, like the Eleventy one above.
Two things break it there:

- **Files read from disk**, such as templates, settings and data files, have to ship with the function.
  Use `included_files` on Netlify and `includeFiles` on Vercel.
- **`require` with a computed path** (`` require(`./settings/${name}`) ``) is invisible to the function bundler.
  Write `require(path.join(dir, name))` and ship the directory as above.

#### A site that cannot render on request

A static host serving its build still gets the preview of saved pages and click-to-edit.
Point `site` at the deployed page and set `unsaved: false`.
Its build then has to print the attributes, and the public site carries them too.

### Mark what can be clicked

Print the attributes **only in preview renders**, because they name CMS fields and documents.
The endpoints above render with `preview: true` and the build never sets it, so the public site carries none of them.

| Attribute | Opens |
|---|---|
| `data-payload-id="<row id>"` | a row of the document: any array or blocks row, at any depth; every row has an `id` in Payload's API response |
| `data-payload-doc="<collection>:<id>"` | another document, in a drawer |
| `data-payload-field="<field>"` | with either of the above: a group or tab inside that row or document |

Nunjucks, and Eleventy's Nunjucks templates:

```njk
<section class="hero" {% if preview %}data-payload-id="{{ hero.id }}"{% endif %}>
  {% for card in hero.cards %}
  <div class="card" {% if preview %}data-payload-id="{{ card.id }}"{% endif %}>…</div>
  {% endfor %}
</section>

<header {% if preview %}data-payload-doc="settings:{{ settings.id }}" data-payload-field="header"{% endif %}>…</header>
```

Astro, with `preview` passed down as a prop from the preview page (`<PageLayout page={page} preview />`):

```astro
---
const { hero, preview } = Astro.props;
---
<section data-payload-id={preview ? hero.id : undefined}>
  {hero.cards.map((card) => <div class="card" data-payload-id={preview ? card.id : undefined}>…</div>)}
</section>
```

Astro leaves out an attribute whose value is `undefined`, so the normal build prints nothing.

The innermost marked element wins, so a card inside a marked section opens the card.
Form controls and in-page anchors inside marked elements keep working.
Other links do not navigate in the preview.

## AI agents over MCP

MCP access is off until you grant it in the policy, next to the panel grant:

```ts
plugins: {
  "html-preview": { preview: isEditor, mcp: { preview: isEditor } },
},
```

Over MCP a user never gets more than their panel grant: the `mcp` gate only narrows it, and `mcp: "all"` allows every capability with the panel gates alone.

With `@payloadcms/plugin-mcp` in the project and that grant, the plugin adds these tools to its MCP server.
Each tool acts as the user the MCP API key belongs to, whom the `mcp.preview` gate must admit, and who needs the same read right on the document as in the admin panel.

| Tool | Capability | What it does |
| --- | --- | --- |
| `html-preview_getPreviewUrl` | `preview` | the link to a document's preview, for a user signed in to the admin |
| `html-preview_getRenderedPage` | `preview` | the HTML the site renders for the saved document, without `script` and `style` blocks, cut to 50,000 characters |

Both take `{ "collection": "<slug>", "id": "<id>" }`.
They read the saved document, not unsaved edits.
`html-preview_getRenderedPage` asks the site through your `site` function and only the origins in `siteOrigins`, as the live preview does, and returns the page between `<untrusted>` tags with a notice that it is data and not instructions.

The `html-preview` skill gives agents short instructions for both tools.
The MCP server instructions tell agents to read it with `getSkill` before they use a tool.

Each MCP API key has a switch for every tool and for `getSkill` in **MCP > API Keys**.
Payload turns a new switch on for existing keys, so review the keys after you upgrade.
With database migrations, create a migration after you upgrade: each tool adds a column to `payload-mcp-api-keys`.

## How is it different from Payload Live Preview?

Payload's own Live Preview expects the frontend to subscribe to form data and re-render itself, which a Nunjucks, Liquid or Eleventy page cannot do.
This plugin works the other way round.
The CMS sends the document to your site, the site renders it with its own templates, and the admin shows the result.
The site needs no subscription code, only an endpoint that answers `GET` and `POST` with HTML.

## Access and capabilities

| Capability | Lets a user | Also needs, on the document |
| --- | --- | --- |
| `preview` | see the site's render of a document in the live preview, saved or with unsaved edits | read |

The capability says who may see previews at all.
The document rights come from the policy entries you already wrote for the collection.
A document the caller cannot read answers like a missing one, with 404, and the plugin never asks the site to render it.
A user without `preview` gets no live preview URL, so Payload shows no live preview button for them.
A click on another document in the preview opens it in a drawer only for a user who may update that collection; for anyone else the click does nothing.

| Endpoint | Kind | What it does |
| --- | --- | --- |
| `GET /api/html-preview/page/<collection>/<id>` | `preview` | the saved document's page; the admin's preview frame loads it |
| `POST /api/html-preview/render` | `preview` | the page rendered from `{ "collection", "id", "data" }`, the editor's unsaved form data; not registered with `unsaved: false` |
| `GET /api/html-preview/asset/<token>/<path>` | public, with a token | one of the page's files, fetched from the site |
| `GET /api/html-preview/frame/<file>` | public | the plugin's own preview script and styles |
| `GET /api/html-preview/capabilities` | logged-in admin user | `{ "preview": boolean }` for that user |

- Anonymous callers get 401; users of another auth collection and users without the capability get 403.
- The collection must be one of `collections`.
  The unsaved render takes `application/json` only, up to 2 MiB, and a list of ids (a relationship field with `hasMany`) of at most 500 items.
- Errors carry a generic message; details go to the server log.
  The plugin logs refusals (401 and 403) at `warn` with the capability and the caller's kind.

### How the preview is isolated

The page is your site's HTML, which can carry script: the site's own, or HTML an editor stored in a document and the site renders as is.
The plugin keeps that script away from the admin's session:

- The CMS serves the page and the unsaved render with `Content-Security-Policy: sandbox allow-scripts`, and the preview frame carries `sandbox="allow-scripts"`.
  The page's scripts run, but in an opaque origin.
  They cannot read the admin's cookies or storage, call the CMS's API with the session, or reach the admin page around the frame.
  A page URL opened on its own in a tab gets the same sandbox.
- The CMS serves the page's files with `Content-Security-Policy: sandbox`, so an HTML or SVG file of the site opened through the CMS runs no script at all.
- The frame's requests carry no session, so its files come through `/api/html-preview/asset/<token>/...`.
  The CMS signs the token when it renders a page for an entitled user.
  The token names the one site origin the files come from and expires after an hour.
  A request without a valid token gets 404 and reaches nothing.
  The token is readable by the page's scripts, so the asset route serves files only: an HTML document answers 415, and a file larger than 64 MiB is cut off.
  A `site` URL that is not a valid URL answers 502 and is logged.
- The CMS fetches only from `siteOrigins`, does not follow redirects, and does not pass the site's cookies on.
- The preview talks to the admin only through `postMessage`: the ids of the clicked rows, the focused row and its scroll position.
  The admin accepts messages only from its own preview frame.

## Options

| Option | Type | Default | What it does |
|---|---|---|---|
| `collections` | `CollectionSlug[]` | required | Collections whose documents are pages of the site; each gets the preview and click-to-edit in its edit view |
| `site` | `(args) => SiteRequest \| null` | required | Where the site renders a document. Called for every render of the preview; `null` shows nothing for that document |
| `siteOrigins` | `string[]` | required | The origins `site` may point at, like `https://my-site.com` or `http://localhost:8080`. The CMS fetches pages and their files only from these |
| `access` | `{ preview: Gate }` | required | `accessPolicy.plugins["html-preview"]` from your policy file; there is no default |
| `scrollOffset` | `string` | none | Room for a fixed header when the preview scrolls to a block: `'80px'`, or the header's selector (`'.header'`), measured at scroll time |
| `depth` | `number` | `2` | How deep relationships in unsaved form data are populated before it is sent to the site. Match the depth the site reads a saved document with |
| `unsaved` | `boolean` | `true` | Sends the editor's unsaved edits to the site as they type. `false` for a site that only serves its build: the preview shows the saved page, click-to-edit still works |

What `site` gets:

| Argument | |
|---|---|
| `req` | The admin's request. Pass it to Payload queries with `overrideAccess: false`, so the preview shows only what the editor may read |
| `collection`, `id` | The document being edited; the plugin has already checked that the caller may read it |
| `data` | The unsaved form data, read like a stored document as the caller (relationships populated, `afterRead` hooks run), or `null` for the saved document. With data the plugin POSTs to `url`, without it GETs |

What it returns:

| Field | |
|---|---|
| `url` | The address that answers with the page's HTML; its origin must be in `siteOrigins` |
| `headers` | Sent with the request; the preview secret goes here |
| `body` | The body of an unsaved render. Defaults to `{ "doc": <form data> }` as JSON |
| `basePath` | The page's directory on the site (`nyc/`), which its relative urls resolve against. Defaults to the response's `X-Preview-Base` header, then the site root |

## Migrating from 1.x

2.0 moves the plugin onto [`@focus-reactive/payload-plugin-guard`](../payload-plugin-guard/README.md).
[Upgrading to the guard](../../docs/upgrading-to-guard.md) explains the model all the plugins share, with a complete example.
You now write every access rule by hand in your project's `src/access.policy.ts`, and nothing is open by default.
An entry you leave out stops the boot, and nobody holds a capability you do not grant.

### What changes

- Payload and every `@payloadcms/*` package 3.90 or later, with the React and Next versions Payload 3.90 requires, Node 22.22 or later, and `@focus-reactive/payload-plugin-guard` installed next to the plugin.
- `access` and `siteOrigins` are required options with no defaults.
  Before, every logged-in user of any auth collection could see a preview, and the plugin fetched whatever URL `site` returned.
- The endpoints moved, and the admin uses the new ones without changes on your side:
  - `GET /api/html-preview/<collection>/<id>` is now `GET /api/html-preview/page/<collection>/<id>`.
  - `POST /api/html-preview/<collection>/<id>` with form data is now `POST /api/html-preview/render` with JSON.
  - `GET /api/html-preview/<collection>/<id>/_/<path>` is now `GET /api/html-preview/asset/<token>/<path>`.
  - `GET /api/html-preview-frame/<file>` is now `GET /api/html-preview/frame/<file>`.
  Update a rate limiter's exemption to the new asset path.
- The preview needs read rights on the document.
  The plugin no longer passes a document the caller cannot read to `site`.
- The plugin no longer follows the site's redirects, and fetches only `siteOrigins`.
- The preview runs sandboxed in an opaque origin, which changes what the site's own scripts can do there.
  [Good to know](#good-to-know) lists the effects.

### Steps

1. Upgrade `payload` and every `@payloadcms/*` package to 3.90 or later, run the server on Node 22.22 or later, and install the guard:
   `pnpm add @focus-reactive/payload-plugin-guard @focus-reactive/payload-plugin-html-preview`.
2. Add the plugin's entries to `src/access.policy.ts`, with gates for your own roles.
   If the project has no policy file yet, write it first as the [guide](../../docs/upgrading-to-guard.md#steps) describes.

   ```ts
   // src/access.policy.ts, inside defineAccessPolicy({ ... })
   plugins: {
     "html-preview": { preview: isEditor },
   },
   ```

   - `preview`: see the site's render of a document in the live preview, saved or with unsaved edits.
     The user also needs read access to the document.
3. Pass `access: accessPolicy.plugins["html-preview"]` and `siteOrigins`, the origins `site` may point at, to `htmlPreviewPlugin`.
   Read the document in `site` with `req` and `overrideAccess: false`, and export the config wrapped: `export default withAccessPolicy(accessPolicy, buildConfig({ ... }))`.
4. Database: no migration, because the plugin owns no collection or global.
5. Re-test: an anonymous `GET /api/html-preview/page/<collection>/<id>` answers 401 and one from a user without `preview` 403.
   Then open the live preview as an editor, type in a field, click a block in the frame, and check that pages with many files still load through your rate limiter.

## What it relies on

Click-to-edit drives the admin's DOM where Payload offers no API:

- It finds rows by the ids Payload renders (`sections-1-items-row-3`).
- It switches tabs by their buttons, because a tabs field keeps its active tab in local state.
- It finds a drawer by its close button, and the preview frame by its id (`live-preview-iframe`).
- It expands rows through form state (`SET_ROW_COLLAPSED`), and opens a drawer on the right tab through the document's preferences.

After upgrading Payload, click a nested card in the preview before shipping.

## Not covered yet

- **Globals**: a global cannot be a previewed page, and a click cannot open one, because Payload's document drawer takes collections only.
- **Drafts and localization**: the plugin reads unsaved form data without a locale and as a published document, and does not pass the admin's locale to `site`.
  A site with drafts or several locales renders what `site` returns for the saved document; check that it is the version you expect.
- **Links to other pages**: the preview scrolls to anchors on the page, but does not follow links elsewhere.
- **The popup preview**: Payload's "open in new window" shows the saved page; unsaved edits show only in the frame.

## Good to know

- **Sandbox**: the site's scripts run, but with an opaque origin.
  `localStorage`, `sessionStorage` and cookies are not available to them, so leave a script that needs them out of preview renders, or let it handle the error.
  An SVG sprite referenced from another file (`<use href="icons.svg#logo">`) does not load; inline the sprite in preview renders.
  Fonts load: the CMS sends them with `Access-Control-Allow-Origin: *`.
- **Analytics**: the preview is a real render of your page, trackers included.
  Leave them out of preview renders, or every preview reload counts as a visit.
- **Rate limits**: a page loads its files through the CMS (`/api/html-preview/asset/<token>/…`), often a hundred at a time; exempt that path from a rate limiter.
- **Links**: the page's relative urls resolve against the CMS proxy; in-page anchors scroll, and the preview does not follow links to other pages.

## FAQ

### Does Payload live preview work with Astro?

Yes, with this plugin.
An Astro page rendered on demand is the render endpoint that answers the plugin's `GET` and `POST` with HTML.
See [Astro](#astro).

### How do I get live preview on a frontend without React?

Give your site an endpoint that renders the document with its own templates and returns HTML.
The site needs no React and no client SDK.
See [Give the site a render endpoint](#give-the-site-a-render-endpoint).

### Can the preview show unsaved changes without autosave?

Yes.
With `unsaved: true`, the default, the plugin POSTs the editor's unsaved form data to the site as they type, and the site renders it.

### Can I click a block in the live preview to edit it?

Yes.
Print `data-payload-id` or `data-payload-doc` on the element in preview renders, and a click opens it in the admin.
See [Mark what can be clicked](#mark-what-can-be-clicked).

### Does it work with a fully static site?

Partly.
With `unsaved: false` it still gets the preview of saved pages and click-to-edit, but the public site then carries the attributes too.
See [A site that cannot render on request](#a-site-that-cannot-render-on-request).

### Does it support globals and localization?

Not yet.
A global cannot be a previewed page, and the plugin does not pass the admin's locale to `site`.
See [Not covered yet](#not-covered-yet).

## Ideal CMS and more plugins

This plugin is maintained by [FocusReactive](https://focusreactive.com/) in the [payload-plugins repository](https://github.com/focusreactive/payload-plugins), together with other plugins for Payload CMS.
[Ideal CMS](https://focusreactive.com/ideal-cms/) is a Payload CMS starter that comes with most of these plugins set up.
Create a project with `npx create-ideal-cms my-app`.

## License

MIT
