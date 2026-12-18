# Visual editing for Payload CMS

`@focus-reactive/payload-plugin-visual-editing`

[visual editing demo](https://github.com/user-attachments/assets/f2ba7c85-572a-4de4-8c9a-5cd86561dc91)

This plugin adds click-to-edit to the Payload CMS Live Preview.
On draft reads the plugin writes an invisible marker into every text value.
An overlay on your frontend frames each marked element with an **Edit** badge that focuses the field in the Payload admin.
It works with Next.js and React frontends, and with pages without React through a separate `./dom` entry.
Optional instant preview shows typed text before the save, and optional editing on the page writes text, rich text and images into the draft.

Setting up with an AI agent? Give it [this prompt](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-visual-editing/AI_SETUP.md).

## Features

- **Click-to-edit.**
  Draft reads carry invisible markers in `text`, `textarea` and `email` values at any depth.
  A click on a framed element focuses that field in the admin form.
  A click on text of another document opens that document in a new admin tab.
- **Rich text, uploads and relationships.**
  One `withVisualEditingPath(value)` spread on the element that renders them makes them edit targets.
- **Instant preview.**
  With `instantPreview: true`, text typed in the admin form appears in the Live Preview on the same keystroke, before the save.
  `LiveRichText` does the same for structural edits of Lexical rich text.
- **Editing on the page.**
  With `inlineEditing: true`, the editor types into text, writes and formats rich text and replaces an image on the page itself.
  The edit goes into the draft, and the published document changes only on publish.
- **Following the form.**
  When the editor focuses a field in the admin, the Live Preview scrolls to that field and frames it for a moment.
- **Pages without React.**
  `mountVisualEditing` from `./dom` runs the same overlay, toggle and instant preview on a static site, in server templates, or with Vue or Svelte.
- **Access from one policy file.**
  The plugin is built on [`@focus-reactive/payload-plugin-guard`](../payload-plugin-guard/README.md).
  `preview` and `editInline` are two capabilities the project grants to named roles, and every read and save also needs the user's own access.
  See [Access](#access).

## Requirements

- Payload and `@payloadcms/ui` `^3.90.0`.
- `@focus-reactive/payload-plugin-guard`, with the Payload config wrapped in `withAccessPolicy`.
- Node 22.22 or later.
- Editable collections and globals need `versions: { drafts: true }` and `admin.livePreview`.

Peer dependencies, all optional: `payload ^3.90.0`, `@payloadcms/ui ^3.90.0`, `react` and `react-dom` `^18.2.0 || ^19.0.0`.
What you need depends on where you use the package:

- The Payload app, with the plugin and its admin components, needs `payload`, `@payloadcms/ui` and React 19, which Payload 3 requires anyway.
- A React frontend that imports `./client` needs `react` and `react-dom` 18.2 or newer.
- A site that imports only `./dom` needs none of them.
- A site that lets its editors write rich text on the page imports `./rich-text` and needs Lexical: `lexical`, `@lexical/rich-text`, `@lexical/list`, `@lexical/history`, `@lexical/selection` and `@lexical/utils`, all `0.50.0`, the version `@payloadcms/richtext-lexical` 3.90 uses.
  No other entry of the package imports them.
  See [The Lexical packages](#the-lexical-packages).

## Quick start

```bash
bun add @focus-reactive/payload-plugin-visual-editing @focus-reactive/payload-plugin-guard
```

The plugin does not import `next`; the setup below uses Next.js because the Payload admin runs on it.
It is built and tested against Payload `3.90.1`.

The plugin has a server part and a client part.
The server part is the Payload hooks that mark draft reads and strip markers from writes, and an admin component.
The client part is the overlay on your frontend.
Markers are written only into draft reads outside the admin:

- reads made with the Local API that pass `context: { visualEditing: true }`;
- REST or GraphQL reads that send the `x-visual-editing` header with the session of a signed-in user, see [Pages without React](#pages-without-react).

The steps below use the Local API and wire Next.js draft mode end to end.
`apps/cms` in this repository uses the plugin with instant preview and `LiveRichText`, and is the working reference.

### 1. Register the plugin

Grant the two capabilities in your access policy, as [Access](#access) describes:

```ts
// src/access.policy.ts
export const accessPolicy = defineAccessPolicy({
  collections: {
    // ...your collections
  },
  globals: {
    // ...your globals
  },
  plugins: {
    "visual-editing": {
      preview: isEditor,
      editInline: isEditor,
    },
  },
}) satisfies AccessPolicy<Config>;
```

`isEditor` stands for a gate of your own that names a role, such as `gate(({ req }) => req.user?.role === "editor")`.
Never pass a gate that admits every signed-in user.

```ts
// payload.config.ts
import { buildConfig } from 'payload'
import { withAccessPolicy } from '@focus-reactive/payload-plugin-guard'
import { visualEditingPlugin } from '@focus-reactive/payload-plugin-visual-editing'

import { accessPolicy } from './access.policy'

export default withAccessPolicy(
  accessPolicy,
  buildConfig({
    // ...
    plugins: [visualEditingPlugin({ access: accessPolicy.plugins['visual-editing'] })],
  })
)
```

See [Options](#options) for what you can pass.

### 2. Enable drafts on editable collections

```ts
export const Pages: CollectionConfig = {
  slug: 'pages',
  versions: { drafts: true },
  // fields...
}
```

### 3. Add draft-mode routes

Draft mode shows unpublished content, so the route that turns it on must know who asks.
This one turns it on only for a signed-in user of the admin collection, whose session cookie reaches it because the site and Payload share an origin:

```ts
// app/(frontend)/next/preview/route.ts
import config from '@payload-config'
import { draftMode } from 'next/headers'
import { redirect } from 'next/navigation'
import { getPayload } from 'payload'

export async function GET(req: Request) {
  const path = new URL(req.url).searchParams.get('path')
  if (!path || !path.startsWith('/') || path.startsWith('//')) {
    return new Response('Invalid path', { status: 400 })
  }
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: req.headers })
  if (user?.collection !== payload.config.admin.user) {
    return new Response('Sign in to the admin to preview drafts', { status: 401 })
  }
  ;(await draftMode()).enable()
  redirect(path)
}
```

When the site runs on another origin than Payload, the cookie of the admin does not reach it.
Put a secret into the Live Preview URL instead, in the server-side `url` function of `admin.livePreview`, and compare it in the route with `timingSafeEqual` of `node:crypto` before you call `enable()`.
Keep the secret in the server's environment only, never in a `NEXT_PUBLIC_` variable, and read drafts on that site as a user that may read drafts and nothing else.

```ts
// app/(frontend)/next/exit-preview/route.ts
import { draftMode } from 'next/headers'
import { redirect } from 'next/navigation'

export async function GET(req: Request) {
  const path = new URL(req.url).searchParams.get('path')
  ;(await draftMode()).disable()
  redirect(path && path.startsWith('/') && !path.startsWith('//') ? path : '/')
}
```

### 4. Point Live Preview at the preview route

```ts
export const Pages: CollectionConfig = {
  slug: 'pages',
  admin: {
    livePreview: {
      url: ({ data }) => {
        const slug = typeof data?.slug === 'string' ? data.slug : ''
        return `${process.env.NEXT_PUBLIC_SERVER_URL}/next/preview?path=${encodeURIComponent(`/${slug}`)}`
      },
    },
  },
  versions: { drafts: true },
  // fields...
}
```

The example assumes two things of your project: that `NEXT_PUBLIC_SERVER_URL` holds the origin of the frontend, and that a document has a `slug` field from which its route is built.
Build the URL from whatever your routes use.

### 5. Read drafts in the frontend page

```tsx
// app/(frontend)/[slug]/page.tsx
import config from '@payload-config'
import { draftMode, headers } from 'next/headers'
import { getPayload } from 'payload'

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const { isEnabled } = await draftMode()
  const payload = await getPayload({ config })
  const { user } = isEnabled ? await payload.auth({ headers: await headers() }) : { user: null }
  const draft = Boolean(user)

  const { docs } = await payload.find({
    collection: 'pages',
    context: { visualEditing: draft },
    depth: 1,
    draft,
    overrideAccess: false,
    user,
    where: { slug: { equals: slug } },
  })
  // render docs[0]
}
```

The Local API skips access control unless it is told otherwise, so pass `overrideAccess: false` and the user.
A draft is then read only for a user who may read it, and a draft mode cookie without a session gets the published content.
A global is read the same way, `payload.findGlobal({ slug: 'header', draft, overrideAccess: false, user, context: { visualEditing: draft } })`, and is marked at every `depth`.
`context: { visualEditing: draft }` asks for the markers, see [Enrichment modes](#enrichment-modes).

A global or another document that the site reads on its own and renders into the page, such as a header or a list of partners, gets markers only when the site reads it in the same preview as a draft read that asks for markers.
In the Local API that read passes `draft`, and under `'explicit'` also `context: { visualEditing: draft }`.
Over REST or GraphQL it sends the `x-visual-editing` header.
Read in another way, for example published, cached for every visitor or by a layout that does not know the preview is on, it shows no frames and cannot be edited from the page.

The plugin marks only draft reads, also of a collection or global without `versions.drafts`.
In the Local API, `context: { visualEditing: true }` marks any read.
Read such a document with `draft: true` as well, `payload.findGlobal({ slug: 'footer', draft: true })` in the Local API or `?draft=true` over REST, and Payload answers it as it is stored, since it keeps no drafts.
Its targets are framed, and a click or **Edit** opens the field in the admin, as for a document the editor may only read.

### 6. Wrap the frontend layout

```tsx
// app/(frontend)/layout.tsx
import { VisualEditing } from '@focus-reactive/payload-plugin-visual-editing/client'
import { draftMode } from 'next/headers'

export default async function Layout({ children }: { children: React.ReactNode }) {
  const { isEnabled } = await draftMode()

  return (
    <html>
      <body>
        <VisualEditing.Provider available={isEnabled} framedOnly adminBasePath="/admin">
          <VisualEditing.Toggle />
          <VisualEditing.Overlay>{children}</VisualEditing.Overlay>
        </VisualEditing.Provider>
      </body>
    </html>
  )
}
```

- `VisualEditing.Toggle` is the floating Off / Hover / Always control.
  It starts on **Off**, and a page shows no outlines until the editor picks **Hover** or **Always**.
  With [editing on the page](#editing-on-the-page) it starts on **Hover** instead.
  A mode the editor picked, **Off** too, is used from then on.
  The chosen mode is kept in `localStorage` under the key `visual-editing`, per origin of the page.
  It starts in the top right corner and can be dragged anywhere in the window.
  The place it was dropped is kept in `localStorage` under `visual-editing-toggle-position`.
  It stays in view, also while the editor hovers editable text.
  In a window too narrow for it, such as a very narrow preview, it moves in from the right edge and wraps its modes onto more lines.
- `VisualEditing.Overlay` scans its children for markers.
  Content outside it is not touched.

### 7. Mark rich text, uploads and relationships

Text fields work on their own.
Rich text, uploads and related documents need one spread in your renderer, see [Rich text, uploads and relationships](#rich-text-uploads-and-relationships).

### 8. Regenerate the admin import map

```bash
bunx payload generate:importmap
```

## How is it different from Payload Live Preview?

Payload Live Preview shows the frontend next to the admin form.
With a server-rendered frontend, the page changes after Payload saves and the frontend renders again.
This plugin works inside that Live Preview and adds the way back from the page to the form.

- **From the page to the field.**
  A click on a framed element focuses its field in the admin form, also for a field inside a block, an array row or a collapsed group.
- **Before the save.**
  With instant preview, typed text shows on the same keystroke.
  The save and the re-render still happen and stay the source of truth.
- **On the page.**
  With editing on the page, the editor changes text, rich text and images in the preview itself instead of in the form.
- **From the form to the page.**
  Focusing a field in the admin scrolls the preview to it and frames it.
- **Same rights as the admin.**
  Reads run with `overrideAccess: false` and the user's own access, and an edit on the page needs the user's update access to the document and the field.

## Using it

Open a document in the admin, open **Live Preview** and set the toggle to **Always** or **Hover**.
Editable text gets a frame and an **Edit** badge.
With editing on the page, the colour of the frame says where a click goes: violet edits the text on the page, amber opens the field of the page's own document in the admin, and teal opens a field of another document, such as the header, in the admin.
The badge of an amber or teal frame reads **Edit in admin**.
A field opens in the admin when the page cannot edit it in place, for example a heading the template splits into an accented `<em>` and marks with `data-ve-opens="admin"`, a document without drafts, or a document whose form is not open.
The frame is one rectangle around the element and its text, also when its text wraps or its letters are taller than its line height, and it is drawn above the page, so the page's own styles are not changed.
On a page that sets CSS `zoom` on an ancestor, such as `body { zoom: 1.25 }`, the frames, the badge, the toolbar of rich text and the toggle sit where the zoomed content is drawn.
This works in a browser that reports the zoom of an element through `currentCSSZoom`.
In other browsers they are placed as without a zoom.
A click on the badge or anywhere inside the frame focuses the field in the admin form.
The field's border turns blue and pulses once, then the field keeps Payload's normal focus style.
The frame and the badge stay while the pointer moves from the frame onto the badge, across the gap between them or over another target on the way, also along a path that bends a little off the straight line.
They also stay while the pointer rests on the badge or its **Replace image** button.
Another target on the way takes them only once the pointer rests on it for 250 ms.
The pointer over the toggle, the status or the toolbar of rich text changes no frame, and a click there opens no field.
A click with a modifier key and a text selection keep the page's own behaviour.
A double click does nothing.
Text or an image beneath an empty layer of the page, such as a decorative layer over an image, or inside a container with `pointer-events: none`, is found where it is drawn.
The frame, the badge and a click work there as over the text or the image itself.
This does not apply under a layer that holds text, an icon or other media and is stacked above the text or the image.
A layer stacked below a target, such as the background image of a section under text the page raises with `position` and `z-index`, never hides it.
A control of the page is a link, a button, a form control, a video or an element with `role="button"`, `role="link"` or a `tabindex`.
Where a control draws none of its own text or media, the frame and the badge of what is drawn beneath it still show.
They do not show where the control paints itself.
A control paints itself when it or its `::before` or `::after` has a `background-image`, a `mask-image`, a background colour that is not fully transparent, a visible border or a `box-shadow`, or when it shows text in `::before` or `::after`, such as the icon font of a carousel arrow.
So a link laid over a whole card still offers **Replace image** for the card's image, while the text or logo of a link in a header shows nothing beneath it.
A click goes where the frame is.
Where the control draws nothing of its own, the click opens or edits what is drawn beneath, and the page does not follow the link.
On the control's own text, icon or media, the click goes to the control.
A click the keyboard makes, such as Enter on a focused link, always goes to the page.
Text the page renders for screen readers only, hidden with `clip`, `clip-path: inset(50%)`, a box of one pixel, `opacity: 0`, `visibility: hidden` or a font size of `0`, gets no frame, so a link over a whole card that names the card only in such text still offers the image beneath it, and a click there opens the image.
This is checked while the pointer is over the text, not once when the page loads, so text the page shows later, such as text that fades in on scroll or the panel of a tab or an accordion, can be edited as soon as it is shown.
Where targets are drawn over each other, the one painted on top is taken.
A target the browser does not hit, such as one with `pointer-events: none`, is taken over one it hits when its `position` and `z-index` stack it higher.
When both are stacked alike, the target the browser hits is taken.
Of two targets the browser does not hit, the later one in the page is taken.
The frame and the hit area hold only the text an element shows.
Text cut off by `overflow`, an ellipsis or a line clamp is left out.
Where a text is drawn over another target, only its letters and 4 pixels around them take the pointer from the target beneath.
Over the empty part of a wide card title laid over an image, the frame, the badge and a click belong to the image.
Where nothing is beneath, the whole block of the text belongs to the text.
A click on text of another document opens that document in a new admin tab.

To leave draft mode in a normal browser tab, open `/next/exit-preview`.

Frames and the badge are drawn above the whole page, so they would also cross a sticky header or another bar that stays over the content while it scrolls.
Mark such an element with `data-ve-cover` and the part of every frame that lies under it is hidden.
The badge stays in sight.
It sits on the top right corner of the frame like a tab.
A cover pinned to the top of the window, or the top of the window itself, can take that room, for example for a heading right under a sticky header or a tall image scrolled half out of view.
The badge then hangs inside the top of the visible part of the frame, or below a frame too short for that:

```tsx
<header className="sticky top-0" data-ve-cover>
```

The cover hides nothing of its own content, so a field rendered inside it keeps its whole frame.
A layer that is `position: fixed` or `sticky` and draws a text, an icon, media or a background colour that is not fully transparent over a field hides the frame of that field without the mark.
A full-screen mobile menu is such a layer.
A pinned layer that draws nothing there hides nothing, and the fields the layer holds keep their frames.
This is judged at the middle and near both ends of the frame, so a layer that covers only a corner needs the mark.

Inside the admin, visual editing runs only in the Live Preview iframe.
A page shown in any other iframe of the admin, such as a card that previews the document in a custom field, shows no toggle, no outlines, no instant preview and no editing on the page.
When the iframe has a `data-visual-editing` attribute, the attribute decides instead.
`"on"` turns visual editing on in another iframe, and `"off"` turns it off in the Live Preview:

```tsx
<iframe src={previewUrl} data-visual-editing="on" />
```

A page of the admin's origin reads its iframe before it shows anything.
A page of another origin asks the admin when it loads and turns off when the answer comes.

The overlay does not run on a draft page where the toggle is **Off** and the page passes `instantPreview={false}`, with `framedOnly` outside the Live Preview, or in an iframe of the admin other than the Live Preview.
There the markers are still removed from the text, every attribute, the title and the meta tags of `<head>`, also from content rendered later.
There are no outlines and no instant preview there.

### Handing the field to another admin component

Before the bridge expands collapsibles and focuses a field the editor clicked in the preview, it dispatches a cancelable `payload:open-field` event, `OPEN_FIELD_EVENT`, on `window`.
This happens only when the clicked field belongs to the document that is open in the admin:

```ts
window.addEventListener('payload:open-field', (event) => {
  const { path, collectionSlug, globalSlug, docId, locale } = (event as CustomEvent).detail
  // e.g. path: 'layout.0.items.1.title'
  event.preventDefault() // take over: the bridge does nothing else
})
```

Admin UI that shows nested fields its own way uses the event to open the field there.
One example is `@focus-reactive/payload-plugin-stacked-editing`, which opens array and blocks rows in stacked panels.
If no listener cancels the event, the bridge behaves as before.
`announceOpenField(detail)` and the `OpenFieldEventDetail` type are exported for components that want to raise the same event.

### Following the form

The link also goes the other way.
When the editor focuses a field in the admin form, the Live Preview scrolls to that field, in the iframe or in the window it opens.
It shows the field's frame for a moment in the colour the field gets on hover, violet, amber or teal, then fades it.
The field is found by its key with the ids of its rows, not their indexes, for example `blocks.<rowId>.title`, `blocks.<rowId>.cards.<cardId>.description`, `hero.heading.eyebrow`.
A field inside a rich text editor, an upload, a relationship or a select counts as its field.
When several elements carry the field, the first one that is shown is taken.
When the field is hidden at the moment, for example in a closed accordion or tab, the page falls back to the elements of its row, and then to the row that holds that row.
The frame is drawn once the scroll has stopped, however long the page takes to get there.
It moves with the field if the page shifts while it shows.
A field in a drawer that edits the open document, such as a row opened in a drawer of its own, is followed like a field of the form.
A field in the drawer of another document, such as one that creates a related document, is not followed, and the preview stays where it is.
The same holds for a drawer with a form of its own, such as the link drawer of rich text.

A click on the header of a row of a `blocks` or array field, with no field focused, scrolls to the row and frames each of its elements with its normal frame.
The page scrolls only when the target is out of view, and shows the frame also when it is in view already.
It makes room for a `data-ve-cover` header.
It also makes room, without a mark, for a `position: fixed` or `sticky` bar pinned to the top or the bottom edge that spans most of the width and is lower than 40% of the window.
A target is framed only where a visitor sees it.
It gets no frame when it is `display: none`, `visibility: hidden`, transparent, clipped away by an `overflow` ancestor or covered by a bar or another element of the page.
The frame is cut where a bar lies over it.
A hidden field falls back to its row, and when nothing is visible there is no frame, though the page still scrolls.
With `prefers-reduced-motion` the scroll is instant and the frame is shown for a moment without a fade.
The page scrolls in every mode, as navigation.
The frame shows in **Hover** and **Always**, not in **Off**.
The only focus that does not scroll the page is the one the admin causes when it opens a field after a click on the page.
A page being edited inline does not scroll.

Turn it off with `syncScroll: false` on the plugin.
The default is `true`.
The admin then sends nothing, so the page has nothing to follow:

```ts
visualEditingPlugin({ instantPreview: true, syncScroll: false })
```

The admin sends `{ type: 've:focus-block', collectionSlug, kind, docId?, locale?, key, scope: 'field' | 'row' }` to the preview window, after a pause of 150 ms.
It works on the page with `VisualEditing.Provider` and with `mountVisualEditing`.
The page scrolls through `window`, not through a scrolling container of its own.
An element of the page that carries no `data-ve-key`, such as a field outside a row that the page marks without a key, is not followed.

## What gets a marker

- Fields of type `text`, `textarea` and `email`, at any depth: in groups, tabs, rows, collapsibles, array rows and blocks, declared inline or through `blockReferences`.
- The name of a block (`blockName`), unless the block sets `admin.disableBlockName`.
  A click on a rendered block name focuses the name input in the block header.
- Not: empty values, and values that match `excludeValues`.
  By default these are URLs, slugs like `hello-world`, `#fragments` and ISO dates.
  A URL has no white space, so an eyebrow such as `New: Insights 2.0` is marked.
  A range of numbers such as `8-10` and a text that starts with a hash, such as `#1 in the ranking`, are marked.
- Not: fields named `slug`, `folder`, `_status`, `apiKey` or anything in `excludeFieldNames`.
- Not: fields the editor cannot change in the admin, that is `hidden: true`, `admin.hidden`, `admin.readOnly` or `admin.disabled`, and everything inside a group, array or blocks field that has one of them.
- Not: `text` fields with `hasMany`, numbers, selects, dates and other non-text fields.
- With `instantPreview` only: every text node of a Lexical rich text field, see [Markers in rich text](#markers-in-rich-text).

A populated document, which is a relationship or an upload read with `depth ≥ 1`, is marked as itself.
Its text carries its own collection, id and paths, wherever it appears.
A populated document of a collection listed in `skipCollections` gets no markers.
There is one exception for an `upload` field that holds one document of one collection.
The description of its media document carries the marker of that upload field instead, with the id of the media.
The description is `alt` by default, and `imageDescriptionField` names another field.
So an image rendered with `alt` alone is found as the image of the field.
A click on such an image, or on a caption that a template renders from the same `alt`, opens that upload field of the page, not the `alt` of the media document.
Edit the description in the media document itself.
An empty or missing description gets no marker, because a marker would make it a non-empty string and change checks such as `alt || filename` or `{alt && <figcaption>}` in drafts.
An image with an empty description is found only when the page marks it with `withVisualEditingPath` or the `data-ve-*` attributes.
A description left out by `excludeFieldNames` or matched by `excludeValues` stays as the media document has it.

If you render a marked value into an attribute, the overlay removes the marker from it.
This covers `alt`, `aria-label`, an `href`, a `style`, an `id` and a `data-*` attribute.
It also cleans `document.title`.
An image whose `alt` carries the marker of a field becomes the edit target of that field, usually the upload field that shows it, unless the image already names its field with `withVisualEditingPath` or sits in an element marked with it that holds no other image.
An element whose whole text is one marked field, such as a heading, gets the `data-ve-*` attributes of that field while the overlay runs, so it stays the edit target when a script of your site splits its text into words or characters after the overlay found it.
The overlay cleans the page in the browser.
A value the template transforms before the browser sees it, such as a slug, a hash or a number it parses, keeps the invisible characters inside the transform.
Clean such a value first with `stripMarkers`, or keep the field away with `excludeFieldNames`.

## Rich text, uploads and relationships

The text of a rich text field belongs to its renderer, and an image has no text node to carry a marker.
For these values the plugin leaves a `_meta` object on the value that says which field of which document holds it.
Spread `withVisualEditingPath(value)` on the element that should become the edit target.
For a value that holds a document, such as an upload, it also writes the id of that document as `data-ve-value-id`, so a replaced image is refused as **Changed elsewhere** when the field was given other media after the page showed it:

```tsx
import { withVisualEditingPath } from '@focus-reactive/payload-plugin-visual-editing/client'
import { RichText } from '@payloadcms/richtext-lexical/react'

<div {...withVisualEditingPath(page.content)}>
  <RichText data={page.content} />
</div>

<img src={page.image.url} alt={page.image.alt} {...withVisualEditingPath(page.image)} />

<article {...withVisualEditingPath(page.author)}>
  <h3>{page.author.name}</h3>
</article>
```

A click on such an element focuses the rich text, upload or relationship field in the document that holds it, such as `image` of the page, not the media or author document.

| Field | Where the `_meta` is |
|---|---|
| rich text | `page.content` |
| upload or relationship | `page.image`, the populated document |
| `hasMany` | every populated document: `page.gallery[0]`, `page.gallery[1]`. Each addresses the field `gallery` |
| several `relationTo` | `page.image` (the `{ relationTo, value }` object) and `page.image.value` |

Uploads and relationships need `depth ≥ 1`.
At `depth: 0` the value of a field with one `relationTo` is an id and has no `_meta`.
`withVisualEditingPath` returns `{}` for a value without `_meta`, so the spread is safe on published pages.

Text inside the populated document, such as `page.image.alt` or `page.author.name`, is a text field of that document.
If its collection is not skipped, it has its own marker, and a click on it opens the media or author document.

## Instant preview

Without it the Live Preview shows an edit after Payload has saved it and the frontend has rendered again.
With it, text typed in the admin form appears in the preview on the same keystroke.
The save and the re-render still happen and stay the source of truth.

Turn it on in the plugin and regenerate the import map:

```ts
// payload.config.ts
visualEditingPlugin({ instantPreview: true })
```

The client part of instant preview is on by default.
`VisualEditing.Provider` and `mountVisualEditing` listen for the admin, and the admin sends nothing unless the plugin option is on.
Pass `instantPreview={false}`, or `instantPreview: false` without React, to a page that should not listen.
With the toggle on **Off**, the overlay then does not run at all and the page only loses its markers.

### What instant preview needs

- Live Preview is configured for the collection or global, with `admin.livePreview` on it or its slug in the root `admin.livePreview.collections` or `globals`.
- The frontend refreshes itself after a save, for example with `RefreshRouteOnSave` from `@payloadcms/live-preview-react`, see below.
- The admin posts to the origin of the Live Preview URL.
  The preview posts to `adminOrigin` on `VisualEditing.Provider`, its own origin by default.
- On a localized site, pass the locale of the page, as in `<VisualEditing.Overlay locale={locale}>`.
  The admin tags its messages with the locale it is editing, and the overlay can only ignore another locale when it knows its own.
- The admin bundle and the frontend overlay come from the same version of the plugin.
  An overlay of 1.1.1 or earlier leaves the markers of rich text in the page, and an overlay of 1.2.0 or earlier cannot read the shorter markers this version writes and leaves every marker in the text.
- Rich text is rendered inside an element that spreads `withVisualEditingPath(value)`, see [Rich text, uploads and relationships](#rich-text-uploads-and-relationships).
  Without that wrapper its text is not live.

A refresh after every save, with Payload's own component:

```bash
bun add @payloadcms/live-preview-react
```

```tsx
// components/RefreshOnSave.tsx
'use client'

import { RefreshRouteOnSave } from '@payloadcms/live-preview-react'
import { useRouter } from 'next/navigation'

export const RefreshOnSave = () => {
  const router = useRouter()
  const adminOrigin = typeof window === 'undefined' ? '' : window.location.origin
  return <RefreshRouteOnSave refresh={() => router.refresh()} serverURL={adminOrigin} />
}
```

```tsx
// app/(frontend)/layout.tsx
{isEnabled && <RefreshOnSave />}
```

`RefreshRouteOnSave` refreshes only on a message whose origin equals `serverURL` exactly, so with another value the page never refreshes and nothing reports it.
The snippet is for an admin served from the same origin as the page, as in a Next.js app that hosts Payload.
The component renders nothing, and its listener starts in the browser, where the origin is known.
With the admin on another origin, pass that origin, without a trailing slash.

A refresh that starts sooner, with `onSave` of the provider in place of `RefreshRouteOnSave`:

```tsx
<VisualEditing.Provider available={isEnabled} onSave={() => router.refresh()}>
```

Payload reports a save to the preview only after the admin has built its form again from the saved document, which takes from a few hundred milliseconds to a second. The plugin's admin reports a save of the open document as soon as the save is in, so a page that refreshes on `onSave` shows it that much sooner. Use one of the two: a page with both refreshes twice after every save.

### What updates instantly

- `text`, `textarea` and `email` fields that have a marker on the page, the block name included.
- Text typed, deleted or replaced inside existing text of a Lexical rich text field, in paragraphs, headings, list items, quotes, links and formatted text.
- With [`LiveRichText`](#unsaved-rich-text-structure), every edit that changes the structure of a Lexical rich text field, such as a new paragraph, a list, a heading, bold on a part of a text, a link, an upload or a new block, and the text typed after it.
- Only where the page renders the stored value unchanged.
- In an element whose whole text is one field after a script of your site split that text into words or characters, while the element still shows the value the field had.
  The overlay writes the new value as plain text into the element, so the split and its animation are gone from the preview until the page reloads.
- In every toggle position, also **Off**.
  The toggle controls frames, badges and click-to-edit only.

### What waits for the save

- Every other field type: numbers, uploads, relationships, selects, checkboxes, dates, `code`, `json`, `text` with `hasMany`.
- In rich text that is not wrapped in [`LiveRichText`](#unsaved-rich-text-structure), an edit that changes the structure, such as a paragraph, list, link, block or upload added or removed, or formatting applied to a part of a text, which splits it.
  From that edit on, the preview keeps the structure of the last save, with the text it showed when the structure changed.
  This lasts until the autosave is saved and the page has rendered the new structure, and then its text is live again.
  Autosave is debounced, so that happens after a pause in typing.
  An edit that returns to the saved structure is live again at once.
- Rich text whose stored tree Lexical normalises on the first edit, such as imported or seeded content with neighbouring texts of the same format, which Lexical merges on the first keystroke.
  That is an edit of the structure, and the field is live after its first save from the editor.
- In rich text, formatting that does not change the structure.
  Bold on a whole text, another heading level, list type or link URL shows after the save, or with the next structural edit of a field in `LiveRichText`.
  The text keeps updating meanwhile.
- Text in the fields of a block inside rich text, Slate rich text, and a rich text field whose name contains `#`.
- Rows and blocks that are added, removed, duplicated or moved.
  Text typed into a new row appears with the save that creates the row.
  A moved row keeps its text, and the order changes with the next refresh.
- A field that was empty in the last render.
  An empty value has no marker, so text typed into it appears with the next save.
- Values the page transforms, such as text uppercased in JavaScript, truncated, formatted or parsed into markup.
  The overlay rewrites a text node only while it shows a value the field recently had.
- Localized fields, and all rich text, on a page that reads the document with `locale: 'all'`.

### What is sent to the preview

The admin posts field values to the preview window with `postMessage`.
Every script on the preview page can read them.
A value is sent only when all of these hold:

1. The field belongs to the document that is open in the admin form.
2. The preview page has rendered that field, with a marker, at least once since it loaded.
   The page tells the admin which fields those are.
   From then on the admin sends the field's value on every change until the preview window loads another page, also while the field is not on screen.
3. The field can carry a marker under the rules in [What gets a marker](#what-gets-a-marker), read from the collection or global config.
   Values that exist only in the form, such as a typed `password`, are never sent.
4. The collection has no `auth`.
   Fields of auth collections are marked for click-to-edit but never sent.

Rule 3 is the boundary you control.
The list in rule 2 comes from the preview page, so a script running there could ask for any field that passes rule 3.
Keep a field away from the preview with `excludeFieldNames`, `admin.readOnly`, `admin.hidden` or `hidden`.

For a rich text field that passes these rules the admin sends the saved and the current text of single text nodes the page announced.
It sends the editor state of the field only to a page that renders it in [`LiveRichText`](#unsaved-rich-text-structure), and only when the structure changes.
While the editor holds another structure than the saved one, the admin sends the last text those nodes had under the saved structure while this preview page was listening.
It sends that in place of the current text, or the saved text when it has no such text.

The editor state of a rich text field holds its text, the ids of uploads, relationships and linked documents, and the fields of link and upload nodes.
The admin posts it when the structure of the field changes, and only for a field the page announced as rendered in `LiveRichText`.
That announcement also comes from the page, so the boundary is again rule 3 for the rich text field itself.
Blocks in the state are posted with their id and type and without the values of their fields.
The page hands the state to your Server Action, which answers only to a signed-in user who may read the document.
A page that renders rich text in the browser, with `renderValue` on `LiveRichText` or `renderRichTextValue` without React, also renders the posted state itself, with data Payload already gave that page.
See [Rendering on the page with `renderValue`](#rendering-on-the-page-with-rendervalue) and [Rendered on the page first](#rendered-on-the-page-first).

A page states the locale of its overlay when it reports its fields.
The admin sends nothing to a page that states another locale than the one the form is in.
A page whose overlay has no `locale` states none and is answered in every locale.

`excludeValues` is not applied in the admin.
A value that matches it has no marker on the page and is not sent, unless the page rendered the same field with a marker earlier in this page load.

When the Live Preview iframe loads another page, the admin stops sending and waits for that page to report its fields.
A page without the overlay is sent nothing.
When the admin switches to another locale, it also stops sending until the preview has loaded a page again.
Text typed in one locale is never sent to a page that was loaded for another, provided the overlay of that page was given its `locale`.

### Unsaved rich text structure

Typing inside existing text needs nothing but the wrapper.
A new paragraph, a list or a bold word changes the structure of the value, and the page cannot build that markup from text alone.
The markup comes from your renderer.
`LiveRichText` asks your app to render the unsaved editor state and shows the result until the saved render has the same structure.
The reference setup uses a Server Action of the Next.js App Router.

The setup has three pieces, all in your app.
The first is the component that renders rich text:

```tsx
// components/RichText/Body.tsx
import type { SerializedEditorState } from '@payloadcms/richtext-lexical/lexical'

import { withVisualEditingPath } from '@focus-reactive/payload-plugin-visual-editing/client'
import { RichText } from '@payloadcms/richtext-lexical/react'

export const RichTextBody = ({ content }: { content: SerializedEditorState }) => (
  <div {...withVisualEditingPath(content)}>
    <RichText data={content} />
  </div>
)
```

A Server Action that renders the unsaved state with that same component:

```tsx
// components/RichText/renderUnsavedRichText.tsx
'use server'

import type { SerializedEditorState } from '@payloadcms/richtext-lexical/lexical'

import { readUnsavedRichText } from '@focus-reactive/payload-plugin-visual-editing'
import config from '@payload-config'
import { draftMode, headers } from 'next/headers'
import { getPayload } from 'payload'

import { RichTextBody } from './Body'

export async function renderUnsavedRichText(request: unknown) {
  const { isEnabled } = await draftMode()
  if (!isEnabled) return null

  const content = await readUnsavedRichText<SerializedEditorState>({
    headers: await headers(),
    payload: await getPayload({ config }),
    request,
  })
  return content && <RichTextBody content={content} />
}
```

And the component your pages use:

```tsx
// components/RichText/index.tsx
import type { SerializedEditorState } from '@payloadcms/richtext-lexical/lexical'

import { LiveRichText, liveRichTextOf } from '@focus-reactive/payload-plugin-visual-editing/client'

import { RichTextBody } from './Body'
import { renderUnsavedRichText } from './renderUnsavedRichText'

export const RichText = ({ content }: { content: SerializedEditorState }) => {
  const body = <RichTextBody content={content} />
  const liveRichText = liveRichTextOf(content)
  if (!liveRichText) return body

  return (
    <LiveRichText {...liveRichText} action={renderUnsavedRichText}>
      {body}
    </LiveRichText>
  )
}
```

- `liveRichTextOf(content)` returns about 300 bytes: the identity of the field, the structure of the saved value, its `_meta` and whether it holds blocks, uploads, relationships or links to documents.
  It returns `null` for a value that is not a marked rich text, which is every published read, a read with `locale: 'all'` and a row without an `id`.
  A published page therefore gets no client component and no extra payload, and the value itself is never passed to the client.
- The action must render through the component the page uses, with the same wrapper element.
  React then swaps the two renders in place, and the text typed after the structural edit keeps updating through the markers.
- Props the renderer needs, such as a variant or a class name, can be bound, as in `action={renderUnsavedRichText.bind(null, { variant })}`.
  They arrive as the first argument of the action.
- `LiveRichText` renders no element of its own.
  Outside draft mode or with `instantPreview` off it only renders its children.
- Put it inside `VisualEditing.Overlay`.
  The overlay passes its `locale` on, and `LiveRichText` ignores the admin while it edits another locale.

`LiveRichText` makes one call at a time, and only the latest state waits.
It starts a call 200 ms after the first new structure, so the structures of one edit, such as Enter and then the first character of the new paragraph, make one call.
A call can fail, take longer than ten seconds or return `null`, and the returned elements can throw while rendering.
In each case the preview shows the saved render, as it does without `LiveRichText`, and asks again a few times per structure, for about 30 seconds.
A call that hangs is never joined by a second one.

**A Server Action shares a queue with `router.refresh()`.**
While a render call is out, the refresh that brings the saved render waits for it.
`readUnsavedRichText` answers `null` after `timeLimitMs`, three seconds by default, which limits that wait per call within one server process.
A slow server delays the saved render by up to one call, and it never shows a wrong frame.

**Another transport.**
Pass `render` in place of `action` to make the call yourself.
`render(request, signal)` returns a promise of React nodes and gets an `AbortSignal` that `LiveRichText` aborts when it stops waiting.
A route handler can answer a `fetch` with that signal with `readUnsavedRichText({ payload, request })` as JSON.
That call stays off the router's queue and can be cancelled.
The page then renders the marked editor state in the browser, so your renderer and everything it renders for uploads, links and blocks must work as Client Components.

`readUnsavedRichText` is the only safe way to turn the posted state into something to render on the server.
Hand it the argument of the action untouched.
It works as follows:

- **Nothing from the request is trusted.**
  It accepts a document of the config, a key that names a rich text field the plugin marks, a locale of the project and a Lexical editor state of at most `maxStateLength` characters of JSON.
  The default is `DEFAULT_MAX_UNSAVED_STATE_LENGTH`, one million.
  The fields of blocks and uploads and the extra fields of links come from the saved document by node id, and related documents are reduced to their ids.
  The target of a link, `doc`, `linkType`, `newTab` and `url`, and the document a relationship or upload node refers to come from the posted state, and Payload populates them with the access of the user.
  Called from your Server Action, `readUnsavedRichText` therefore resolves a reference the editor has just added.
  The endpoint does not, see [How the page is allowed to read the unsaved value](#how-the-page-is-allowed-to-read-the-unsaved-value).
- **It reads as the signed-in user.**
  The user comes from the request headers through `payload.auth`.
  The user must be a user of the admin collection, signed in with a session and not an API key, whom the `preview` capability admits.
  For anyone else it answers `null`.
  The argument of an action is checked before anyone is signed in.
  The body of a `Request` is read only for a signed-in user, with a size limit.
  The document is read as a draft, in the locale of the request, with `overrideAccess: false`, and Payload populates uploads, relationships and links with that user's access.
  Nothing is written.
- **The answer is the value of the field with the markers of a draft read, or `null`.**
  It answers `null` for a malformed argument, no user, a user of another auth collection or without the `preview` capability, a user who may not read the document or field, an auth collection, a value whose structure is not the posted one, a request a newer one for the same field replaced, and an answer that took longer than `timeLimitMs`.
  It does not throw.
  A read that throws, for example in a hook of your project that cannot handle the unsaved state, goes to `payload.logger.error` and answers `null`.

Two cases never reach it.
Next.js answers 500 itself for an action body over its limit, 1 MB by default in `serverActions.bodySizeLimit`, and for a body it cannot decode.

| `readUnsavedRichText` argument | Purpose |
|---|---|
| `payload` | The Payload instance. |
| `request` | The argument `LiveRichText` passed to the action, or the `Request` a route handler received. Untrusted input: hand it over as it is. |
| `headers` | The headers of the request, with the argument of an action. The user is read from them. A `Request` brings its own. |
| `depth` | The `depth` your page reads the document with, so populated documents have the same shape: a number, or a function of the validated field (`{ collectionSlug, kind, docId?, key }`). Payload's default when omitted. |
| `maxStateLength` | Longest accepted editor state, in characters of JSON. |
| `timeLimitMs` | How long reading the body of a `Request`, signing in and reading may take before the answer is `null`. `DEFAULT_UNSAVED_READ_TIME_LIMIT_MS`, 3000. |
| `readWholeDocument` | `true` reads every field of the document, as 1.2.0 did. By default only the top-level field that holds the rich text is read, see [Upgrading from 1.2.0](#upgrading-from-120). |

During that read, your own hooks and access functions see the unsaved state as if it were stored.
This includes collection and field `afterRead` hooks and anything that caches by document id inside the read.
`isUnsavedRichTextRead(req)`, exported from the main entry, tells such code that the read is one of these.
The read selects only the top-level field that holds the rich text, such as `layout` for a rich text in a block of `layout`.
A hook that reads other fields of the document sees them missing, so pass `readWholeDocument: true` for such a hook.

This costs one Server Action call per structural edit, never one per keystroke.
Each call posts the editor state of that field and reads the top-level field that holds it once.
The draft mode check stays in your action because it is specific to Next.js.
`readUnsavedRichText` does not depend on Next.

#### Rendering on the page with `renderValue`

With a Server Action alone a structural edit shows one round trip after the admin posts it.
When your rich text renderer can run as a Client Component, pass it as `renderValue`, and the page shows the structure as it arrives.
The page builds the value Payload would answer from the posted editor state and data Payload already gave the page, with the same markers and `_meta`, and renders it with your function.
A function cannot cross from a Server Component to a Client Component, so `renderValue` is set in a client module of your site:

```tsx
// components/RichText/LiveBody.tsx
'use client'

import type { SerializedEditorState } from '@payloadcms/richtext-lexical/lexical'
import type { ReactNode } from 'react'

import {
  LiveRichText,
  type LiveRichTextIdentity,
} from '@focus-reactive/payload-plugin-visual-editing/client'

import { RichTextBody } from './Body'
import { renderUnsavedRichText } from './renderUnsavedRichText'

export const LiveBody = (props: LiveRichTextIdentity & { children: ReactNode }) => (
  <LiveRichText
    {...props}
    action={renderUnsavedRichText}
    renderValue={(value: SerializedEditorState) => <RichTextBody content={value} />}
  />
)
```

```tsx
// components/RichText/index.tsx
import type { SerializedEditorState } from '@payloadcms/richtext-lexical/lexical'

import { liveRichTextOf } from '@focus-reactive/payload-plugin-visual-editing/client'

import { RichTextBody } from './Body'
import { LiveBody } from './LiveBody'

export const RichText = ({ content }: { content: SerializedEditorState }) => {
  const body = <RichTextBody content={content} />
  const liveRichText = liveRichTextOf(content)
  return liveRichText ? <LiveBody {...liveRichText}>{body}</LiveBody> : body
}
```

Where the check with the server goes depends on `payloadApi` of `VisualEditing.Provider`:

| Setup | On the page | Check with the server |
|---|---|---|
| `action` | nothing | 200 ms after the first new structure, as above |
| `action`, `renderValue` | at once | the action, 350 ms after the last structure; its result replaces the render on the page |
| `action`, `renderValue`, `payloadApi` | at once | the `unsaved-rich-text` endpoint, 350 ms after the last structure, rendered with `renderValue` |

```tsx
<VisualEditing.Provider available={isEnabled} payloadApi="https://cms.example.com/api">
```

A provider that is given `adminOrigin` finds the API at `<adminOrigin>/api` on its own.

- **With `payloadApi`** the page asks the endpoint with the preview grant the admin posts, as a page without React does, see [How the page is allowed to read the unsaved value](#how-the-page-is-allowed-to-read-the-unsaved-value).
  The answer goes through the same `renderValue`, so React updates the elements in place and nothing changes on screen when Payload agrees.
  The call is a `fetch`, so it can be cancelled and does not hold `router.refresh()` back.
  While the page holds no grant, the action is called.
- **With the action alone** its result replaces the render on the page after the pause.
  It renders on the server, so React mounts its elements again.
  The page looks the same, but an `iframe` in a block loads again.
  An action that returns `null` leaves the render on the page.
- **A field with blocks, uploads, relationships or links to documents** needs its saved value for the fields of saved blocks and the documents Payload populated.
  With `payloadApi`, the page asks the endpoint for the saved value of that field once the editor types in it or changes its structure, and adds every answer Payload gives.
  When the saved value arrives, the structure the editor holds renders on the page.
  Without `payloadApi`, such a field waits for the action.
  A save forgets every saved value.
  The page asks again when a structure with blocks, uploads, relationships or links to documents needs it.
  A structure without them never needs one.
  A newly inserted upload or relationship appears with the answer of the server, a new link to a document links to its id until then, and a new block shows only its id and type.
- **The same renderer on the client and on the server.**
  `renderValue` must render the same markup for the same value as the component your page and your action render with.
  The best choice is the same component.
  Markup that differs swaps once the server answers.
- **`renderValue` runs in the browser** with a value that did not pass through your Payload hooks.
  When it throws, or the elements it returns throw while rendering, that structure shows the saved render and waits for the server.
- An identity printed by `liveRichTextOf` of 1.2.0, without `meta` and `hasReferences`, waits for the server.
- **After a save that renders the page again**, the children you pass are the saved render.
  Until they change, for example in a pop-up preview that does not refresh, `LiveRichText` takes the render it showed for the structure the editor saved as the saved render.

### Markers in rich text

With `instantPreview` on, a draft read puts a marker of roughly 50 to 60 zero-width characters into every non-empty text node of every Lexical rich text field the editor can change.
`excludeValues` does not apply to them.
Reads with `locale: 'all'` and rich text in a row without an `id` get none.

The overlay removes these markers from the text inside `VisualEditing.Overlay`.
Code that derives something else from rich text on a draft read receives them, for example code for heading ids, slugs, excerpts, reading time, plain text or JSON-LD.
Clean the value first with `stripMarkers`.
It takes a string or any JSON value and returns a copy of the same shape in which no string carries a marker.
A value without markers comes back with the same content, so it is safe on published reads too.
It copies plain objects and arrays only, and returns a `Map`, a `Set` or a class instance as it is.

```ts
import { stripMarkers } from '@focus-reactive/payload-plugin-visual-editing'

const minutes = readingTime(stripMarkers(post.content))
const excerpt = stripMarkers(post.excerpt)
```

`vercelStegaClean` from `@vercel/stega` gives the same result for a JSON value without `_meta`.
It serialises the value through JSON, so it turns a `Date` into a string and drops `undefined`.
Or keep the field out with `excludeFieldNames`, which also ends click-to-edit for it.

### Opting out

A render can transform a value and still output the stored text for some inputs, such as a lowercase transform on a title that is already lowercase.
Put `data-ve-live="off"` on the element or an ancestor to keep instant preview away from it.
Click-to-edit keeps working there.

```tsx
<h1 data-ve-live="off">{title.toLowerCase()}</h1>
```

### Limitations

- Markup that the page turns into elements shows as typed until the save.
  If a heading renders `*accent*` as `<em>`, the asterisks appear as characters while you type.
- Payload's Lexical field passes its value to the form when the browser is idle, not on the keystroke itself, so rich text can reach the preview later than a text field.
  The plugin cannot shorten that.
- A renderer that joins several text nodes of rich text into one DOM text node, or changes their text, leaves that text to the save.
- Rich text that is not wrapped in `LiveRichText`:
  - While a structural edit is unsaved, the preview shows the structure of the last save, with the text its text nodes had when the structure changed.
    Whatever is typed after that edit appears once the autosave is saved and the page has rendered it.
    A preview page that loads during that time shows the saved text.
  - A structural edit can be undone before its save is done, for example with Enter, then Backspace, then more typing.
    The text typed after the undo is live at first.
    Then the save of the undone edit finishes and the page renders the structure and the text of that save, which is older than what the editor holds.
    The preview shows that until the next autosave is saved and rendered, usually a few seconds.
    The plugin does not carry text from one structure of a field to another.
    A saved editor state identifies a text node by its position only, and matching nodes by position or by text could put text in the wrong place.
- Rich text in `LiveRichText`:
  - With `action`, the setup needs the App Router and a Server Action.
    The Pages Router has no Server Actions, so pass `render` with a transport of your own.
    With `renderValue` and `adminOrigin` or `payloadApi`, the page renders a structure itself and checks it through the `unsaved-rich-text` endpoint.
    A frontend without React uses `./dom`, see [Pages without React](#pages-without-react).
  - While a Server Action call is out, `router.refresh()` waits for it, see [Unsaved rich text structure](#unsaved-rich-text-structure).
  - A Server Action is called with the cookies of the preview page.
    A preview on another origin than the admin has no Payload session there, and the answer of the action is `null`.
    Such a page passes `renderValue` and `adminOrigin` or `payloadApi`.
    The page then asks the endpoint with the preview grant, which needs no session, see [How the page is allowed to read the unsaved value](#how-the-page-is-allowed-to-read-the-unsaved-value).
    Without them the structure appears with the save.
  - Without `renderValue`, a structural edit is on screen one round trip after the admin sees it.
    Until then, and after a failed call, the preview shows the saved render.
    Text typed meanwhile is painted into the new render when it arrives.
  - The fields of a block inside rich text are never posted.
    The admin has no schema of the blocks of an editor, so it cannot tell which of their fields may leave the form.
    A block that is already saved is rendered with its saved fields, a new block with none, and an edit of a block's fields shows with the save.
  - The unsaved state is rendered as the editor holds it.
    Hooks that change a value on save, `beforeValidate` and `beforeChange`, have not run yet, and their effect shows with the save.
    Hooks that run on read see the unsaved state, see `isUnsavedRichTextRead` above.
  - An editor state longer than `maxStateLength` is not rendered before the save.
  - A field the page renders twice makes two calls per structural edit, one per place.
- After the admin switches to another locale, instant preview resumes when the preview has loaded a page again.
  Payload reloads the Live Preview for the new locale.
  A pop-up preview window that was opened before the switch is sent nothing.
- After a client-side navigation inside the preview, fields of pages visited earlier stay on the admin's list until the preview does a full page load.
- In the pop-up preview window the admin cannot see a navigation.
  It keeps sending the listed fields to the pop-up until a page there reports its fields again or the pop-up is closed.
- The pop-up keeps unsaved text on screen after you leave the document without saving.
  It shows the saved content again when it reloads.
- While the preview shows fields of the open document, every change in the form reads the whole form state before the admin paints.
  On a form with several thousand fields this costs a few milliseconds per keystroke.
  With Live Preview closed it costs nothing.

## Editing on the page

With it the editor types into plain text on the page itself, writes and formats rich text in place and replaces an image from the page.
The text, the rich text and the image go into the draft.
The published document changes only on publish.
It needs [instant preview](#instant-preview) and is off by default.

Turn it on in the plugin, regenerate the import map, and offer it on the page:

```ts
// payload.config.ts
visualEditingPlugin({ instantPreview: true, inlineEditing: true })
```

```tsx
<VisualEditing.Provider available={isEnabled} inlineEditing adminBasePath="/admin">
```

Without React, pass `inlineEditing: true` to `mountVisualEditing`.

Rich text is edited on the page only when the site also hands the page its editor.
Pass it from a Client Component or from the script that mounts the page:

```tsx
<VisualEditing.Provider
  available={isEnabled}
  inlineEditing
  richTextEditor={() => import('@focus-reactive/payload-plugin-visual-editing/rich-text')}
>
```

```ts
mountVisualEditing({
  inlineEditing: true,
  richTextEditor: () => import('@focus-reactive/payload-plugin-visual-editing/rich-text'),
})
```

Without `richTextEditor`, a click on rich text opens the field in the admin, and the page loads no Lexical code.

Editing on the page then runs whenever the toggle is on **Hover** or **Always**.
There is nothing more to turn on.
The toggle starts on **Hover** for an editor who has not picked a mode on the site yet, so the page can be edited at once.
On **Off** the page shows no frames and edits nothing, as without visual editing.
An editor who picked **Off** keeps it.

### Using it

- An edit on the page leaves the form of the admin where it is.
  The form is not scrolled to the field and nothing in it takes the focus, so the Live Preview frame does not move under the pointer.
  A click that opens the field in the admin still shows it there.
- A click on plain text puts the caret into it.
  Enter ends the edit, Escape brings back the text the edit began with, and a click elsewhere ends the edit.
  Escape saves that text only when a typed one was already sent.
  A typed text that still waited is dropped, and nothing is saved.
  In a `textarea` field, Shift+Enter starts a new line in a browser that supports `contenteditable="plaintext-only"`, and in other browsers it ends the edit.
  A `text` or `email` field stays one line on the page, as it is saved.
  Shift+Enter ends the edit as Enter does, and a line break in pasted, dropped or dictated text shows as a space.
- With `richTextEditor` set, a click into rich text is taken by the page at once.
  The page asks for the state of the field, which it already does when the pointer moves over the rich text.
  As soon as the state is there, the page puts the caret at the text position that was clicked.
  A click beside the text, or on a block, puts it at the nearest text.
  While the page waits for the state, the rich text shows a dashed outline in the accent colour (`data-ve-edit-starting`).
  When the field cannot be edited on the page, or no answer comes within four seconds, the field opens in the admin instead.
  In a tab of its own, a browser may block that late tab as a pop-up, and the **Edit** badge opens it.
  The text is edited in the styles of the site.
  Enter starts a paragraph, Escape brings back the state the edit began with, a click outside the rich text and its toolbar ends the edit, and Cmd/Ctrl+Z and Cmd/Ctrl+Shift+Z undo and redo inside the edit.
- The toolbars follow Payload's rich text editor, with its icons from `@payloadcms/richtext-lexical` under the MIT license.
  The inline toolbar shows as soon as a rich text edit starts, with the caret alone.
  It sits above the edited element, centred on it.
  Once text is selected, it sits above the selection, centred on it, with an arrow that points at it, as Payload's inline toolbar does.
  Where there is no room above, as at the top of the window, the toolbar sits below.
  It stays inside the window, follows the selection as the page scrolls, is hidden while the selection is out of the window, and waits while the pointer is still selecting.
  Where the visual editing toggle would cover it, it moves to the left of the toggle, or below it when there is no room beside it.
  With a caret alone, a format button turns the format on for the text typed next, and a block type applies to the block the caret is in.
  **Link** is disabled until text is selected or the caret is in a link.
  Typing text between two backticks turns it into **Inline code** when the field allows it, as in Payload.
  The toolbar holds, in Payload's order, what the field's editor config allows: a block type dropdown, then **Bold**, **Italic**, **Underline**, **Strikethrough**, **Subscript**, **Superscript** and **Inline code**, then **Link**.
  Each button shows whether the selection has the format and turns it on or off.
  Cmd/Ctrl+B, I and U do the same from the keyboard.
  The toolbar is never wider than the window less 8 px on each side, and its buttons wrap.
- The block type dropdown shows the type of the block that holds the selection, with Payload's labels: **Normal Text**, **Heading 1** to **Heading 6**, **Ordered List**, **Unordered List**, **Check List** and **Blockquote**, as many of them as the field allows.
  It shows no label when the selection spans blocks of different types.
  A type always applies to the whole block, as in Payload.
  A paragraph whose lines are separated by Shift+Enter line breaks becomes one heading, and a selection across several blocks changes all of them.
  While the menu is open, or the pointer is over the dropdown, every block it will change carries `data-ve-block-to-change` and shows a dashed outline in the accent colour.
  The menu is used with the pointer or with the arrow keys, Home, End and Escape.
- With the caret or a selection in a link, a popover under the link shows its address, a sign when it opens in a new tab, a button that edits it and one that removes it, as Payload's link editor does.
  **Link** on selected text that is not linked, Cmd/Ctrl+K, or the edit button opens a form with the address and **Open in new tab**.
  Enter or **Save** links the selection or changes the link, and an empty address removes the link.
  Escape closes the form.
  Both leave selected the text that was selected when the form opened.
  **Link** on selected linked text removes the link, as in Payload.
  An address must start with `http:`, `https:`, `mailto:` or `tel:`, be relative, or name a host and a port without a scheme, such as `localhost:3000/docs`.
  Anything else is refused, and the form says so in words under the field.
  Without selected text or a link, Cmd/Ctrl+K does nothing.
  The new tab choice is saved in the `newTab` field Payload stores for a link.
- Escape closes an open block type menu or link form first.
  Only an Escape with neither open brings back the state the edit began with.
- Alt+F10 moves the focus from the text into the toolbar, or into the link popover when only that is shown.
  It is left to the page when neither is shown, and while a rich text edit runs the toolbar is always shown.
  Tab and Shift+Tab move among the controls and wrap around at either end, Enter or Space presses the focused one, and Escape gives the focus back to the text with the selection it had.
  Moving the focus into the toolbar does not end the edit.
- A paragraph that begins with `# ` to `###### `, `- `, `* `, `+ `, `1. ` or `> ` becomes a heading, a bullet list, a numbered list or a quote as soon as the space is typed, when the field allows that block.
- An icon the site renders as the first element of a list item, an `<svg>` or an `<img>`, is drawn in the edited list as well, from the first item of each kind of list.
- Spaces are shown as the site shows them.
  The first element the site rendered may collapse white space with `white-space: normal` or `nowrap`.
  Then runs of spaces, spaces at the start and end of a line and spaces around a line break are dropped from the text when the edit begins, so the lines stay where they were.
  Text formatted as code keeps its spaces.
  The first change you make saves the text that way.
  Where the site keeps white space with `pre`, `pre-wrap`, `pre-line` or `break-spaces`, nothing is dropped.
  A line break that ends a paragraph or a list item adds no empty line, as on the site, until the caret is put after it.
  An empty heading or paragraph the site renders with nothing inside, so that it takes no height, takes none in the twin either, until the caret is put in it.
  The twin also takes the `word-break`, `overflow-wrap` and `line-break` of that element, which the editor and the browser would otherwise replace.
- The text keeps the direction of the site.
  The edited elements carry no `dir` of their own, so `direction`, `unicode-bidi` and `text-align` come from the styles of the site, and a `dir` the site wrote on the element that holds the rich text is kept.
  The `direction` the state stores is saved as it is, as the admin saves it.
- A paste keeps what the field allows.
  A heading of a size the field does not have, a quote or a list in a field without them becomes paragraphs, a format the field does not have is dropped, and a pasted link arrives as its text.
- A block, an inline block, an upload, a relationship, a horizontal rule, a table and every other node the page cannot edit is fixed.
  Its content is never changed on the page.
  At the top level it shows as a copy of what the site rendered for it, which takes no click and no focus.
  Where the page cannot tell which element that is, and inside a paragraph, it shows as a dashed placeholder with the name of its type.
- A fixed node can be deleted, in two steps.
  A click on it, or Backspace or Delete with the caret next to it, selects it, with an outline in the accent colour.
  Backspace or Delete then removes it.
  Cmd/Ctrl+Z and Escape bring it back.
  Nothing else removes it.
  A selection that spans it and is deleted, cut or typed over loses its text and keeps the node.
  The node cannot be cut, copied in, dragged or moved past another one.
  Backspace at the start of the paragraph after it never touches the text before it.
  Add and reorder blocks in the admin.
- A line of text that is all its block holds, such as a `<span>` in a heading, is framed and edited as that block.
  A click anywhere in the block puts the caret at the nearest text, and the frame is one rectangle while the text wraps over several lines.
- A text a script of the site splits into an element per line, word or letter, such as GSAP SplitText, is edited as one text when the elements of the split hold nothing but the text of the field.
  A click puts the caret at the letter clicked.
  The elements stay where they are, hidden with `display: none`, while the text is edited in a text node beside them.
  When the edit ends, the text node is removed and the elements are shown again as they were, so React or the script that owns them can still move or remove them.
  They show the saved text once the page renders it again.
  When the script splits the text again during the edit, the text and the caret stay.
  Loose text between the elements of the split may only be whitespace.
  The overlay must have found the text before the split, since a split made earlier takes the marker of the field apart.
  A split whose text is not the text of the field, or of a text that showed only a part of the value, opens the field in the admin.
- A text is edited on the page only where it shows the whole value of its field.
  A template may split the value as it renders it, such as a heading that puts the words between `*` into an `<em>`.
  For example, `Every campaign on *one calendar*.` renders as `<span>Every campaign on </span><em>one calendar</em><span>.</span>`.
  Such a template renders the invisible marker, which ends the value, into its last piece only.
  A click there opens the field in the admin instead of saving that piece as the whole field.
  So does a click on a value rendered with other text in the same text node, such as `© {company}` built as one string.
  The marker says how long the value is, and the page compares it with the text the element was rendered with, without the whitespace the template puts around it.
  A value the template changes in length as it renders it, such as a truncation, opens in the admin too.
  A change that keeps the length, such as `toUpperCase()` in the template, is not noticed, and an edit saves the text the page shows.
  Use CSS such as `text-transform` instead, which changes nothing in the text.
  A marker written by an older version of the plugin does not say the length, and such a text is edited as before.
- While a text inside a link or control is edited, the `::before` and `::after` layers the control stretches over its row let the pointer through.
  A click places the caret where it lands, and a drag selects text instead of dragging the link.
  The link is not draggable during the edit, and everything is as before once the edit ends.
  The same holds for a layer that is not an ancestor of the text, such as the stretched `::before` of an accordion head over the panel under it.
  While the pointer is over the edited text, the layers over it let the pointer through, and the caret of the first click is read through them.
  Text a site paints with `color: transparent` and `background-clip: text` gets the violet accent as its caret colour while it is edited.
- In a button or a link that holds more than the text, such as a card that is one link or an accordion header with an icon, a click on the text or on the empty part of its block, also beside the text and when the control stretches a layer over its row, edits the text, with the caret at the nearest position of the text.
  A click on an icon or an image inside the control, such as the chevron of an accordion header, or on another button or link inside it, is left to the page, so the accordion still opens.
  A link never navigates while visual editing is on.
- Text beside other elements, such as the label of a link next to its icon, keeps the spaces its value starts and ends with, so it does not stick to the icon or the next word after a save.
  Whitespace the template of the page puts around the value stays out of it.
  A selection of the whole line, and typing over it, take the value only, and only the value is saved.
  The marker of a value that starts with whitespace says how much of it the value holds.
  Markers written by an older version of the plugin do not, and that whitespace is then taken as the page's.
- In such a text Cmd/Ctrl+Z undoes, and Cmd/Ctrl+Shift+Z or Ctrl+Y redoes, the typing and the deletions of the edit one step at a time, also a deletion that was stopped at the icon or the element beside the text.
  The page keeps this history itself, since the browser does not record a deletion the page made, and the admin gets the text shown after each step.
- The lines of the text stay as the page broke them until the first key press, paste, cut, drop or typed text.
  A long word breaks where the page broke it for the whole edit.
  From the first change on the browser keeps every space and line break of the text, so a text with two spaces in a row, or with a line break the page does not show, can wrap at another place while it is edited.
- The **Edit** badge still opens the field in the admin form.
- A pasted text arrives without its formatting.
- An image that names a single upload field shows a **Replace image** button while the pointer is over it, in its top left corner, or in the top left corner of the part of it in the window when the image is scrolled past its top or its left.
  The button opens a list of the images of that field's collection, the documents whose `mimeType` starts with `image/`, where a new file can be uploaded too.
  Other files of the collection, such as a PDF or a JSON file, are not listed, since the button replaces an image.
  Its thumbnails load from the address `buildImageUrl` gives for them when the page passes that option.
  The picked image shows on the page at once, at the address `buildImageUrl` gives for it when the page passes that option.
  An image found by its description also shows the description of the picked media in its `alt`, read from the field `imageDescriptionField` names, or an empty `alt` when the picked media has none.
  See [What gets a marker](#what-gets-a-marker).
  When its save fails, the page shows the image it had again, and a **Retry** that saves shows the picked one.
  A click on the image itself still opens the field in the admin form, and so does the button when the field turns out to take no media from the page.
- A status says **Unsaved changes**, **In the admin form, not saved yet**, **Saving…**, **Saved** or, with a **Retry** button, why a save was refused: **Locked by another editor**, **This content has no drafts**, **This field cannot be edited here**, **Sign in to the admin to edit**, or **Not saved** for anything else.
  It shows right below the text or image the editor edits, or above it where there is no room below, and follows it as the page scrolls.
  It goes to the bottom right corner while that element is out of view.
  It looks like a toast of the Payload admin: its colours, border, corner and type, green for a save or an operation done, red for a failure, grey for a status to act on, in light or dark as the system of the editor is, with a **×** that dismisses it.
  Saves that follow one another are told in the same toast.
  A preview frame can be taller than the part of it the admin shows, as when Live Preview sizes it to a device, so the bottom of the frame may be out of sight while the edited element is where the editor looks.
  The form of the admin gives the same reasons.
  It says **This field cannot be edited here** for an edit or a pick it cannot write, and **Not saved** for a pick while its drawer is open or of an image it could not read.
  A refusal stays on screen while other fields are edited and saved, until a **Retry** saves the edit or a newer edit of the same field replaces it.
  **Changed elsewhere, reload the page** comes with a **Reload** button instead.
  It means the field was saved somewhere else after the page showed it.
  See [Limits](#limits).
  Nothing more of that field is sent until the page is reloaded, and a newer edit of it does not clear the status.

### Where an edit is saved

| The page is | The edit goes to | Saved by |
|---|---|---|
| in Live Preview, and the form of the document is open | the admin form, as if the editor had typed there or picked the image there; the status says **In the admin form, not saved yet** until the document is saved | Payload: autosave, or the editor's own **Save Draft**. When an edit is taken back with Escape and the form holds what it held before, the form counts as unchanged again, unless an autosave may already have stored the edited value: then the form stays changed, so the autosave stores the value brought back as well |
| in a tab of its own, in draft mode | `POST <payloadApi>/visual-editing/field-edit` with the editor's session | the endpoint, into the latest draft |
| in Live Preview, a field of another document no open form takes, such as a header or a related document | `field-edit`, which the admin calls for the page on its own origin with the editor's session, see [Fields of other documents](#fields-of-other-documents) | the endpoint, into the latest draft of that document |
| in a window the admin opened, such as the tab of Payload's **Preview** button | the endpoint, as in a tab of its own, until the admin sends that window the values of a form; the pop-up window of Live Preview gets them and writes into the form. An edit keeps the route it began with: one begun before the values arrived is saved through the endpoint to its end, and one begun in the form is saved through the endpoint once the window of the admin is closed | as in the row that applies |

A save through the endpoint makes any admin form already open on that document older than what is stored.
With `inlineEditing` on, the plugin notes in `payload.kv` the version each of its saves stored, and refuses with `409` a save over REST whose `updatedAt` is older than a stored version the page wrote, so an autosave of such a form cannot write its older values back over the edit; Payload shows the reason, and the editor reloads the document to go on there.
Saves of forms over one another, the Local API, saves that send no `updatedAt` and collections with `auth` are not checked.

In Live Preview, in the frame and in the pop-up window alike, **Replace image** opens the picker of the plugin on the page.
For the document of the open form, the page asks the API of Payload nothing across origins.
It asks the admin that frames it or opened it for the list with `ve:media-options-request`, and sends it a new file with `ve:media-upload`.
The admin calls `media-options` and the upload of the collection on its own origin, with the editor's session, and answers with `ve:media-options-answer` and `ve:media-upload-answer`.
The admin answers only its preview window, on the origin of the Live Preview URL, for a field of the open form that the editor may update and a file of the collection that field takes.
It refuses any other field, and the pop-up then opens the field in the admin as the endpoint's refusal does.
The page waits a minute for an answer, and no longer once the window of the admin is closed, then says the media could not be loaded, or for an upload that the file could not be uploaded.
The picked image is written into the form of the admin with `ve:pick-media` and its `mediaId`, and the form holds it until the editor saves the document.

The endpoint takes `{ collectionSlug, kind, docId, key, locale, value }` for text and for an image, and `{ …, state }` with a serialised Lexical editor state for rich text.
Text and rich text also carry `base`, the text or the state the edit began from, and an image the id of the media the page showed when its element carries `data-ve-value-id`.
Text and rich text may carry `sentBefore` too, the value of an earlier save of the same edit that is still on the way when the tab is hidden or closed and may arrive first.
The endpoint saves when the draft holds either.
The endpoint saves the edits of one document one after the other, so two saves of rows of one list or blocks of one layout that arrive together keep both.
It refuses a user who may not update the document before it compares anything, so its answers tell such a user nothing about the stored value.
It reads the latest draft with the user's access, changes the one field and saves a draft with `overrideAccess: false`.
It answers `{ saved: true, autosave }`, with `autosave` whether the drafts of the document autosave, and with `value`, what the field holds after the save as the user may read it, when the edit carried a `base`.
The guard refuses a request before the endpoint reads it, with `{ error }` and one of these statuses: `401` without a signed-in user, `403` for a user of another auth collection or without the `editInline` capability, `415` for a body sent with another `Content-Type` than `application/json`, and `413` for a body over 4 MiB.
The endpoint refuses with `{ saved: false, reason }` and one of these statuses: `403` and `not-editable` for a user who may not update the document, `409` and `no-drafts` for a collection or global without `versions.drafts`, `412` and `changed` when the draft no longer holds the `base` of the edit, `422` and `not-editable` for a field the editor cannot reach, also answered as `403` and `404`, `423` and `locked` for a document another editor holds a lock on, `400` and `unreadable` for a body it cannot read, such as a `state` sent as a JSON string, and `failed` for everything else, also a read or save that throws.
It never publishes.
For an upload field the value is the id of a media document.
The endpoint takes it only when the user can read that document in the collection of the field.

Rich text needs the stored state of the field before it can be edited, and where it comes from depends on the page as well:

| The page is | The state comes from | With |
|---|---|---|
| in Live Preview, and the form of the document is open | the form: the page posts `ve:rich-text-state-request`, the admin answers `ve:rich-text-state` | the fields of blocks left out, as in [what is sent to the preview](#what-is-sent-to-the-preview) |
| in a tab of its own, in draft mode | `POST <payloadApi>/visual-editing/rich-text-value` with the editor's session | the value of the draft, read with the user's access at depth 0 |

`rich-text-value` takes the document, the field and the locale, runs the checks of `field-edit` and answers `{ value, formats }`, or `{ value: null, formats: null, reason }` with the status and the reason `field-edit` would answer.
For a field of a row or a block that neither the draft nor one of the latest 20 versions of the document holds, it answers `200` with `{ value: null, formats: null }` and no reason.
A row another editor removed, or a group or a row the user may not read, is refused.
`formats` are the formats the editor of the field allows, read from the field's Lexical editor config, plus every format the stored value already holds.
They are `textFormats` as Lexical's bit mask, `headings`, `lists`, `hasLinks` and `hasQuotes`.
The form answers the same formats.
The admin asks `rich-text-value` for them when the page asks for the state, and adds every format the form holds.
When the endpoint answers no formats, for example for a field of a row that is not saved yet, or cannot answer, the form offers only the formats its state holds.
A request the form cannot answer, also for a field whose `access.update` refuses the user, gets `ve:rich-text-state-refused` with `reason: "not-editable"`.

Neither path trusts what the page sends back.
The endpoint and the form apply the same rules, and an edit that breaks one is refused whole, with `422` or with `ve:field-edit-refused` and `reason: "not-editable"`:

- The state is valid JSON of at most 1,000,000 characters, holds a `root` and nothing beside it, and no key named `__proto__`, `constructor` or `prototype`.
- **The nodes the page cannot edit are fixed, and may only be left out.**
  Their sequence in the posted state must be a part of their sequence in what the user was shown, in the same order.
  Each posted node must equal a shown one that comes after the one matched before it, with the fields of blocks left out on both sides, and sit in a parent of the same type.
  Nodes are compared as the JSON they serialise to, so a key the admin holds with the value `undefined` counts as missing.
  The stored node of the matched one is then written, when its `type`, `id` and block type match.
  So the fields of a block, of an upload or of a relationship never come from the page.
  No such node can be added, doubled, swapped, moved into another kind of parent or given another id, collection or document.
  A node that is not posted is removed.
- **A removed node comes back only inside the edit that removed it.**
  In a tab of its own what is typed is saved after each pause, but from the moment a fixed node is removed nothing more is saved until the edit ends, so an undo or Escape still has the node to bring back.
  In Live Preview the admin keeps the state it answered when the edit began.
  It keeps it until the page posts `ve:rich-text-edit-ended`, on a commit and on Escape, or until the document or the locale of the form changes.
  A posted state may hold any part of the fixed nodes of that state, and gets the node the form holds now, or else the one it held when the edit began, with its fields.
  After that a node the form no longer holds is refused.
- **Every other node is one the page can edit.**
  It is a paragraph, heading, quote, list, list item, link, line break, text or tab, in a place Lexical allows it, with exactly the keys Lexical writes for it and values of their type and range.
  A text `style` and a node state, `$`, are taken only when the stored value already holds them.
- **Only formats of the field.**
  A heading size, list type, quote, link or text format outside `formats` is refused.
- **Links.**
  `url` is a string and, on a custom link, not empty.
  An address outside the kinds above is taken only on the link that already holds exactly that address in the stored value, by its `id`, and once.
  Fields of a link other than `linkType`, `url`, `newTab` and `doc` come from the stored link of that `id`.

The admin writes the state into the form as its value and its initial value, so Payload's editor shows it.
The endpoint writes it only into a field the plugin lists as rich text.
It tells a save Payload dropped from one that went through by comparing what the field stores, whatever order the database keeps its keys in.

After an edit in a tab of its own nothing renders the page again by itself.
The page keeps what the editor typed on screen, as a read-only copy in place of the rich text the site rendered, until the site renders that rich text again.
A click on that copy edits it again, or, on **Off**, does what a click on the rich text does.
Pass `onEdited` to render it.
It is called after every save of an edit made on the page in a tab of its own, of text, rich text or an image.

```tsx
'use client'
const router = useRouter()
return (
  <VisualEditing.Provider
    available
    inlineEditing
    onEdited={() => router.refresh()}
    richTextEditor={() => import('@focus-reactive/payload-plugin-visual-editing/rich-text')}
  >
    {children}
  </VisualEditing.Provider>
)
```

In Live Preview `onEdited` is not called.
The admin saves the document of the open form and reports a save of [another document](#fields-of-other-documents) to Payload, and the page follows it as it does for an edit made in the form.
There a new paragraph, list or format shows on the page before the save only for rich text rendered through [`LiveRichText`](#unsaved-rich-text-structure) or `renderRichTextValue`.
Other rich text shows the typed text and gets its new structure with the render after the save.

Where the image is picked depends on the page too:

| The page is | The media is picked in | Listed by |
|---|---|---|
| in the frame or the pop-up window of Live Preview, and the form of the document is open | the picker the plugin draws on the page, as in a tab of its own | `media-options`, asked by the admin on its own origin |
| in a tab of its own, in draft mode | a picker the plugin draws on the page: thumbnails, a search by file name, **Upload new** | `POST <payloadApi>/visual-editing/media-options` with the editor's session |

The page asks the form once per image while a pick is on its way.
It asks again when the admin went to another document, when the window it asked was closed or replaced, or a minute after a request the admin never answered.
A pick written into the form counts as unsaved until the admin saves that document.
A save of another document does not settle it.
When the form refuses to list media for the field, the picker closes and the page opens the field in the admin with no status, as it does when `media-options` refuses the field.
A pick the form refuses shows **Not saved**, and **Retry** asks the admin again for the same image.
The admin still opens Payload's own list drawer for a page of an earlier version that asks it for one.

`media-options` takes the document, the field, the locale, a search and a page number.
It checks the field as `field-edit` does, and refuses a user who may not update the document with `403` and `not-editable` before anything can be uploaded.
It lists the collection of the field with the user's access (`overrideAccess: false`), 24 documents a page, and answers `{ collection, documents, hasNextPage }`.
A document is `{ id, filename, url, thumbnailUrl, width, height, alt }`, with `alt` only when the collection has a text field of that name.
A refusal is `{ collection: null, documents: [], hasNextPage: false, reason }` with the status and `reason` `field-edit` would answer.
The picker opens the field in the admin for `not-editable`.
**Upload new** posts the file to Payload's own REST API, `POST <payloadApi>/<collection>`, so the access, the hooks and the validation of the collection apply.
The picker posts the file and no other field, not even `alt`.
A collection whose required fields are filled by a hook or a default value takes the file, for example with a `beforeValidate` hook that writes the file name into `alt`.
When Payload refuses the file because nothing fills a required field, the picker shows Payload's message, and the file is uploaded in the admin instead.
After **Load more** the focus is on the first document that was added, after an upload on the uploaded one, and the picker keeps its size whatever it lists.

In a tab of its own every save of a text or rich text edit names what it began from.
The first save names the value the page showed, or the state `rich-text-value` answered when the edit began.
Every later save of the same edit names the `value` the endpoint answered for the last one.
A replaced image names the media the page showed, which `withVisualEditingPath` writes as `data-ve-value-id`.
When the draft holds something else, because the field was saved in the admin or in another tab meanwhile, the endpoint saves nothing and the status says **Changed elsewhere, reload the page**.
A text the page shows from a fallback locale counts as what it began from.
A state of a rich text the page was given more than two seconds before the click is asked for again, so a page that stayed open does not begin from an old one.

In a tab of its own a text edit is saved two seconds after the last keystroke, when the edit ends, and when the tab is hidden, closed or navigated away before that.
A rich text edit is saved the same way, two seconds after the last keystroke, when it ends by a click outside, and when the tab is hidden, closed or navigated away, which ends it.
Escape saves the state the edit began with when a typed one was already saved.
Once a fixed node was removed, the edit is saved only when it ends, and until then the status says **Unsaved changes**.
A picked image is saved at once, without the text edits that still wait.
Each save of a collection or global without `versions.drafts.autosave` adds a version, as a save in the admin does.
So the endpoint tells the page whether the drafts of the document autosave, with `autosave` next to `saved: true`.
Once it said they do not, the page saves an edit of that document only when it ends, or when the tab is hidden or closed, not on every pause.
The status says **Unsaved changes** until then.
That is one version per edit, and one more for the first pause of the first edit of the page.
Payload's own `autosave` flag does not help here, because on such a collection it still adds a version per save.
A field whose `access.update` refuses the user is answered `422`.
The endpoint refuses a save that left the stored value as it was although another one was sent.
A value a field hook trims or reformats on the way in counts as saved.
Every other stored value of the document stays as it was, whatever `afterRead` hooks your project has, the other values of the edited group, row or block included.
Payload fills each value a save leaves out, and each value the user may not update, from the document as those hooks returned it.
So with `inlineEditing` the plugin puts a `beforeChange` hook first on every top-level field of the collections and globals it marks.
During a save of `field-edit`, and only then, the hook puts the stored value back.
A value one of your own hooks changes during that save, such as a slug a `beforeValidate` hook derives from the edited title, is saved as your hook set it.
A field that a plugin listed after this one adds gets no such hook.

On a project with locales the page must name its locale.
Pass `locale` to `VisualEditing.Overlay` or `mountVisualEditing`.
The form and the endpoint refuse an edit without a locale, so it is never saved into the default locale by accident.
Text shown from a fallback locale is saved into the locale of the page.

When the form cannot take an edit, for example because the row was removed in the admin meanwhile or the `access.update` of the field refuses the editor, the status says **Not saved**.

In a tab of its own the request carries the editor's cookie, and so do the list of media and the upload of **Replace image** there.
When the site and Payload are on different origins, list the origin of the site in `cors` and `csrf` of the Payload config, and the cookie must be sent cross-site.
The endpoints read only a body sent as `application/json`, which another site cannot post without a CORS preflight, and answer `415` to any other.
Each of them needs the `editInline` capability and the user's own access to the document.
`rich-text-value` and `media-options` answer only a user who may update it, and `documents` names a document the user may only read as one that opens in the admin.

### Fields of other documents

A page shows more than the document whose form is open, such as a header, a footer, a block of a global or the title of a related post.
By default a click on such a field opens it in the admin, since it is shared and not part of the page's document.
See `otherDocuments` below.
With `otherDocuments: 'inline'` a text, a rich text or an image of such a document is edited on the page in Live Preview too:

- The edit is saved at once as a **draft of that document**, through `field-edit`, as in a tab of its own.
  The admin calls the endpoint for the page on its own origin, so it works when the site runs on another origin than Payload and the page carries no session cookie.
  The page posts `ve:endpoint-request` to the admin, and the admin answers `ve:endpoint-answer`.
  The admin takes such a request only from the Live Preview window, on the origin of its URL, for `field-edit`, `rich-text-value`, `media-options`, `documents`, `row-options`, `row-operation` and `block-templates`.
  It takes an upload only into the collection `media-options` names for the field.
- The draft is published on its own, in the admin.
  Publishing the page does not publish it.
  The status says **Saved as a draft of Header** with an **Open** link to that document.
- The form of the page is not changed and is not marked as modified.
  After the save the admin reports the document to Payload as updated, as it does for a save in a drawer.
  Payload refreshes the preview (`RefreshRouteOnSave`), relationship fields that show that document update their label, and the page hears `ve:document-saved` for it.
- The **Edit** badge names the document of a target that is not the document of the open form, such as **Header** or **Header · Main nav**.
  The name comes from the singular label of the collection or the global and the `useAsTitle` field.

`otherDocuments` defaults to `'admin'`, which keeps other documents out of inline editing.
That is a UI default, not a server rule.
The endpoints save a draft of any document the editor may update, whatever the page was told to do with it.

**What the admin trusts.**
The admin calls these endpoints with the session of the editor for any script that runs in the Live Preview window on the origin of its URL.
Such a script can therefore read and write the drafts of every document the editor may update through `field-edit`, `rich-text-value`, `media-options`, `documents`, `row-options`, `row-operation` and `block-templates`, and upload into the media collection of a field, as far as the access control of Payload lets the editor, and publish nothing.
Point Live Preview only at an origin you trust as you trust the admin, and limit the third-party scripts that run there.
The admin posts no body of more than 4 MiB to an endpoint and uploads no file of more than 50 MiB for the page (`PROXIED_BODY_LIMIT_BYTES`, `PROXIED_UPLOAD_LIMIT_BYTES`).
A larger one is refused with the reason `unreadable`.

A click opens the field in the admin instead, as before, for a document of a collection or global without drafts, an auth collection, and a document a drawer of the admin holds.
In that drawer the field is focused instead of a new tab.
A document the editor may read but not update is not a target at all.
Once the `documents` endpoint answers `read-only` for it, its fields lose their frame and their **Edit** badge, and a click on them is the page's own click.
The page learns which documents these are from `POST <payloadApi>/visual-editing/documents`, which takes `{ documents, locale }`, at most 50 documents, and answers for each document the user may read `{ collectionSlug, kind, docId, label, title, inline: "inline" | "admin", reason }`, where `reason` is `no-drafts` or `read-only`.
It is added with `inlineEditing` and reads with the user's access.
The admin tells the page which forms are open with `ve:open-forms` when the page announces itself.
An admin of an earlier version tells nothing, and the page then opens every other document in the admin, as before.
The pop-up window of Live Preview does not announce itself as a frame does, so it asks the admin for its forms with `ve:open-forms-request` as it starts.
It posts that request to `adminOrigin`, so on a site whose admin runs on another origin, pass `adminOrigin`.
Otherwise the admin never hears it, and after two seconds the pop-up edits other documents as a tab of its own.
When the admin leaves the document, the pop-up is told at once that its form is closed, and the admin then calls the endpoints for it. When the admin window reloads or navigates away from Payload, it posts `ve:admin-unloaded` to the pop-up, which then edits every document as a tab of its own until an admin tells it of its forms again.

In a tab of its own every document is edited through the endpoint already.
There a document without drafts opens in the admin as well, and one the editor may only read is not framed.

Options of `VisualEditing.Provider` and `mountVisualEditing`:

| Option | Default | Purpose |
|---|---|---|
| `otherDocuments` | `'admin'` | A field of a document that is not the page's own, such as the header, the footer, a related document or any global, opens in the admin in a new tab, or in its drawer when one is open, and is drawn in teal. `'inline'` edits it on the page and saves it at once as a draft of that document. The page's own document is the one of the open form, or `document`; a page that knows none treats only globals as other documents. |
| `documentBadge` | `'others'` | Which targets the **Edit** badge names the document of: `'others'` every document but the one of the open form (or of `document`), `'all'` every document, `'none'` none. |
| `documentLabel` | label and title | `(info) => string \| null`, the name of a document on the badge and in the status. `info` is `{ collectionSlug, kind, docId, label, title, inline, reason }`; `null` names nothing. |
| `document` | none | `{ collection, id }` or `{ global }`, the document the page is about, for a page of its own: its targets carry no name on the badge. Next to the admin the document of the open form is taken. |

In Live Preview `onEdited` is not called after a save of another document.
The admin reports that save to Payload as an update, as it does for a save in a drawer, and Payload refreshes the preview once (`RefreshRouteOnSave`, `useLivePreview`).
`onSave` of `mountVisualEditing` is called for it as for any save the admin reports.
A site that refreshed on `onEdited` alone refreshes the same way it does after a save in the admin.
Payload posts its `payload-document-event` to the pop-up window of Live Preview as well, from `window.opener` there instead of `window.parent`.
A script of the site that reloads the page on that event must listen to both, or pass `onSave` to `mountVisualEditing`, which is called in the frame and in the pop-up alike.

A field the page shows without a text of its own, such as a select shown as a colour, a checkbox shown as a badge or a date formatted by the page, carries no marker.
Mark its element so a click opens it in the admin:

```tsx
import { visualEditingField } from '@focus-reactive/payload-plugin-visual-editing/client'

<time {...visualEditingField({ collection: 'posts', id: post.id }, 'publishedAt')}>{date}</time>
<span {...visualEditingField({ global: 'header' }, 'navItems.1.style', { key: `navItems.${item.id}.style` })} />
```

Without React, `applyVisualEditingField(element, owner, path, options)` from `./dom` sets the same attributes.
A field in a row passes `key`, the path with the row ids, so the admin finds the row once the rows moved.
Such an element is never edited on the page, also when it holds text or an image.

An empty `upload` field has no media to carry a marker, so the page cannot find its image. A site that shows a placeholder image in its place while the page is edited marks the element around that image with `visualEditingImage(owner, path, options)`, which takes the same arguments: the placeholder then offers **Replace image** as an image of the field does, and a picked image takes its place.

```tsx
import { visualEditingImage } from '@focus-reactive/payload-plugin-visual-editing/client'

<div {...visualEditingImage({ collection: 'pages', id: page.id }, 'layout.2.image', { key: `layout.${block.id}.image` })}>
  <img src={placeholderSrc} alt="" />
</div>
```

### Rows on the page

The sections of a `blocks` field and the rows of an `array` field are changed where they are shown. This chapter covers, in order: the toolbar with [Move, Duplicate and Delete](#moving-duplicating-and-deleting-rows), [how a row is marked](#marking-a-row), [adding a row](#adding-a-row) with [templates in the picker](#templates-in-the-picker), [hiding and showing a row](#hiding-and-showing-a-row), and the [rows of a document without an open form](#rows-of-a-document-without-an-open-form): another document shown on the page, or a page in a tab of its own. `rowOperations: false` turns all of it off.

#### Moving, duplicating and deleting rows

In Live Preview the editor reorders the page on the page: a section of a `blocks` field and a row of an `array` field, at any depth, get a dashed frame and a toolbar with **Move up**, **Move down**, **Duplicate** and **Delete**. The toolbar sits outside the row, as a tab above the left corner of its frame; where a sticky header or the top of the window leaves no room it hangs inside the frame or below it, and it moves aside rather than lie over the **Edit** badge or the **Replace image** button of a field. It is on wherever editing on the page is on: for the document whose form is open next to the admin, in the frame and in the pop-up window, and for every other document with drafts, see [Rows of a document without an open form](#rows-of-a-document-without-an-open-form). It also keeps clear of the toggle of visual editing, and it stays where it is while the pointer is on its way to it. The frame is drawn for the row the toolbar belongs to, in **Hover** and in **Always**.

- The toolbar belongs to the innermost row under the pointer, or around the element that holds the focus. **Select the parent row** goes up to the next row around it that can do something, from a card to the section that holds it. A row that can do nothing and has no such parent, such as the only block of a field that takes exactly one, gets no toolbar and no frame, and neither does any row before the form told the rows of its field.
- A button is disabled when the form says the operation is not possible: the first row does not move up and the last one not down, no row moves in a field with `admin.isSortable: false`, a field at its `maxRows` duplicates nothing and one at its `minRows` deletes nothing, and nothing can be done in a field with `admin.readOnly`, in a disabled form or by an editor who may not update the field.
- **Delete** asks **Delete? Yes / No** in the toolbar first.
- Operations queue: quick presses run one after the other, each once the one before was answered, and the buttons of **Move up** and **Move down** follow the order the presses will leave, not the order the page still shows. The toolbar is marked busy only until the admin or the endpoint answered, not until the page showed the rows again, so the next operation can be pressed while the preview still renders the last one. A second press on the same button of the same row within 300 ms is taken as a double click and ignored, so a double click on **Duplicate** makes one row.
- The admin runs the operation on its form through Payload's own form API, as the buttons of the row in the admin do, and the form is marked as modified. Nothing more is saved: a collection with autosave saves the draft, any other waits for **Save Draft**, and the page shows the new order when the preview renders the document again. When that autosave fails, the status says **Not saved** in place of **Moved** and its **Undo**, and the page shows the rows again as the document stores them; the form keeps the change, and its next autosave tries again. When it does, the page scrolls the moved or copied row into view and keeps the toolbar on it.
- The toolbar is offered only while the page shows the rows as their document holds them. When a row the page renders is no longer in the document, the page is stale: no toolbar is shown for that field and the status says **Changed elsewhere, reload the page**. The order is compared as well, but only for a field whose rows the page has shown in the stored order at least once since it loaded; rows swapped elsewhere after that are stale too. A field the site renders in an order of its own from the start, such as a sorted, grouped or reversed list, is never taken as stale for its order; it gets no **Move up** and **Move down**, since the result of a move would not show where the editor expects it, and keeps every other operation. Rows the document holds that the site renders nothing of, such as an empty new item or a hidden row, do not count against the page.
- The root of the row the toolbar is shown for carries `data-ve-row-active` while it is. A row inside a menu the site opens on hover loses its toolbar when the site closes the menu as the pointer leaves the link for the toolbar; keep such a menu open in the preview while a row inside it is active, for example with `.menu:has([data-ve-row-active]) { display: block }`. On its way from the row to the toolbar the pointer may cross other rows: the row stays the active one while the pointer moves toward the toolbar, and the row under the pointer takes over when the pointer goes another way or rests for a moment.
- The status says **Moved**, **Duplicated** or **Removed** with **Undo** for a few seconds. Undo runs the opposite operation. For a removed row the admin keeps what the row held, for a minute and only for the latest removal of the form, and answers the page a token; Undo posts the token back, and the admin puts exactly that row back, with its id, into the list of the same parent rows, wherever those are now. Nothing the row held leaves the admin, and the admin puts back nothing the page sends. It is one step, not a history, with one exception: moves of the same row made one after the other while **Undo** is still offered are one gesture, and Undo takes all of them back. **Undo** is offered on the status of its own operation alone, never next to the save of a text: the status of an operation takes the place of a save that is on its way and stays when that save ends, a new edit shows its own status without **Undo**, and a save that failed keeps its place with **Retry**. It never lies over the toolbar of the row or the **Edit** badge: for a row taller than the window it goes beside the toolbar, on its line.
- The form holds a row in the language of the admin alone. In a project with several locales, a removed row with `localized` fields inside a field that is not localized itself comes back on **Undo** with its values of that language; once the removal was saved, by autosave as well, the values of the other languages are gone, as after removing and adding the row in the admin. The status then says **Restored in this language only, check the others** instead of **Undone**.
- A row is addressed by the path of its field and its `id`, never by its index: the form finds the row where it is now. A row the form no longer holds is refused, and the status says **Changed elsewhere, reload the page**.
- The toolbar is hidden while a text or a rich text is edited and while the toggle is **Off**. From the keyboard, Alt+F10 moves the focus from the page into the toolbar of the row that holds it, the arrow keys move between its buttons and Escape hands the focus back.

#### Marking a row

The page has to know which element is a row. Mark it, next to `visualEditingField`:

```tsx
import { visualEditingRow } from '@focus-reactive/payload-plugin-visual-editing/client'

{page.layout.map((block) => (
  <section key={block.id} {...visualEditingRow({ collection: 'pages', id: page.id }, 'layout', block.id)}>
    …
  </section>
))}
```

`visualEditingRow(owner, path, rowId, options?)` takes the document as `visualEditingField` does, the path of the `blocks` or `array` field as the page read it (`layout`, or `layout.2.items` for a list inside the third section) and the `id` of the row, and returns `data-ve-row*` attributes for the root element of the row. Without React, `applyVisualEditingRow(element, owner, path, rowId, options?)` from `./dom` sets the same attributes. Pass them only in draft mode. `options.locale` names the locale of a row read with `locale: 'all'`; such a row gets no toolbar. For a list inside a row, pass `options.key`, the path with the ids of the rows around it in place of their indexes (`layout.<section id>.items`): the rows are then found by those ids, so an operation after the rows around the list moved cannot land in the list of another row. A row that shows a marked text of the document gets that key from the marker by itself.

A row without that markup is still found when it shows text of its own: the marker of a text in a row carries the path of its field and the ids of its rows. The page starts at the element that holds all marked texts of the row and takes a wrapper around it only while that wrapper shows nothing else: no other marked text of any document, no marked root of a row, and no text, picture or other content beside it. So the frame is never drawn over a neighbouring section or a header, and for a section that shows a heading from the document next to a button or a picture no field marks, it is the element of the heading alone. When the texts of two rows share one element or interleave without a wrapper of their own, that row gets no toolbar. Mark the root with `visualEditingRow` whenever the frame should be the whole section, and for a row that shows no text of the document, such as a picture alone.

Next to an admin of an earlier version no toolbar is shown; in a tab of its own, and for a document no form holds, such as the header shown on a page, the rows go to the endpoints of [Rows of a document without an open form](#rows-of-a-document-without-an-open-form). For the document of the open form the admin says in `ve:open-forms` that it supports rows, and the page asks the form for the rows of a field (`ve:row-options-request`) and posts each operation as `ve:row-operation`, which the admin takes only from the Live Preview window on the origin of its URL. The answer to a removal carries a token and no content of the row.

#### Adding a row

A row whose field takes one more row has a **+** on the middle of the top edge of its frame and one on the bottom edge: **Add before** and **Add after**. For rows the page lays out beside each other, such as cards in a grid, they sit on the left and the right edge instead (the other way round in a right-to-left page); the page tells that from where the other rows of the field are drawn. They move along the edge rather than lie under the toolbar or the **Edit** badge, go beside a corner of the row on the line of that edge when the toolbar and the badge cover all of a short row's edge, are hidden for an edge the window does not show or a sticky header covers, and are reached from the toolbar with the arrow keys.

- In an `array` field the **+** adds an empty row at once.
- In a `blocks` field it opens a picker on the page, in the top layer as the list of media is: a dialog in the look of the block drawer of the Payload admin, in light or dark as the system of the editor is, with the blocks the field offers and a search by name, slug and group. Each block is a card with its thumbnail (`admin.images.thumbnail`, else `imageURL`) in 3:2, or the default image of a block the admin shows, and its name. Blocks with an `admin.group` are listed under the name of their group, after the blocks without one, as the admin lists them. A click on a card adds that block; Escape, the **×** or a click beside the dialog adds nothing. The arrow keys move among the cards, down from the search into them, and the focus goes back to the **+** when the picker closes, then to the toolbar of the new row once the page shows it. A field that offers one block adds it at once, without the picker.
- The blocks and their names come from the form of the admin with the options of the field: only the blocks its `blocksFilterOptions` lets through, named in the language of the admin. The admin checks the block of an addition against the same list and against `maxRows`, the permissions of the editor, `admin.readOnly` and the locale, and adds the row through Payload's form, so it gets the default values Payload gives a new row.
- The status of a row operation stays where it first appeared for as long as it is shown, also when the preview renders the rows again or the row moves, so a click aimed at **Undo** does not land on the page; it lies above the toolbar of whatever row the pointer goes to and takes clicks only on its buttons, so what is under the rest of it can still be pressed, and its time stops while the pointer is over it or the focus is in it. A status that asks for a reload stays until it is dismissed with its **×**. A preview opened in a window of its own keeps asking the admin that opened it for its forms. When the admin goes to a page without the form, it tells the window at once that no form takes its edits, and goes on passing its requests to the endpoints, so the page saves as it does for [another document](#rows-of-a-document-without-an-open-form) without waiting. When that admin has not answered for about a quarter of a minute while its window is still open, as after a reload that shows the preview in its frame again, the page saves the way it does in a tab of its own, through its endpoint, until the admin answers again. An operation the admin has not answered within 300 ms says so there (**Adding…**, **Moving…**, **Removing…**) until the result replaces it.
- The status says **Added** with **Undo**, which removes the new row; Undo is not offered where the field would then hold fewer rows than its `minRows` allows to remove from. Once the preview renders the new row the page scrolls to it and shows its toolbar; a new row the site renders nothing of, such as a navigation item without a label, is told once the page still lacks it after 30 seconds, while it asks for the page again every five seconds (`onEdited` in a tab of its own, `ve:document-written` to the admin): the status says **Added — not shown on this page**, keeps **Undo** and offers **Open**, which opens the document in the admin at that row.
- A row added bare, an empty `array` row or a block picked from the **Blocks** tab, holds only the default values of its fields, so it is opened in the admin to be filled in once the admin added it: in the form next to the page, where [stacked editing](https://github.com/focusreactive/payload-plugins/tree/main/packages/payload-plugin-stacked-editing) or another listener of `payload:open-field` shows the row in a panel of its own, or, in a tab of its own, in a new tab of the admin at that row. When the browser blocks that tab, the status says **Added — fill it in** with **Open** and **Undo**. A row added from a template comes filled in and is not opened. `openAddedRows: false` on `VisualEditing.Provider` or `mountVisualEditing` leaves new rows where they are.
- The **+** is not offered in a full field, in a `blocks` field that offers no block, next to an admin of the version before, or where nothing else can be done either.
- Payload's own form adds a new row bare and lets the server fill it afterwards: the answers to its next form-state request and to its next autosave both carry the default values of the row and are merged by the path of each field, so a row that moved to that path in between is written over (Payload's admin does this too when a row is removed right after it was added). The admin of this plugin therefore asks Payload for the state of an empty row first, with its `getFormState` server function at the schema path of the block or the array, and adds the row with that state, so no later answer brings anything for it. It asks ahead while the editor points at a card of the picker, or at the **+** of an `array` field or of a field with one block: one state at a time, and of the cards pointed at meanwhile only the latest, each kept for a minute and used by one addition alone. The row appears once that state is there, and when Payload cannot build it nothing is added and the status says **Not done**. The admin takes what the page asks of one form in turn: row operations, text and rich text edits and picked images wait in one line, each until the form shows what the one before it did. A row operation also waits while a row of the form is still loading or the form is saving, and an edit while a row is loading. An operation has three and a half seconds in all, from the moment it arrives until the form is changed, and an addition eight, since building the state of a new row calls a server function that may start cold; both are less than the page waits for the answer. Past that the operation is refused with **Still loading, try again** and never applied later, and an edit is told **Not saved**. A copy made with **Duplicate** gets ids of its own for the blocks inside its rich text.

A field without rows has no row to add beside. Mark the element that holds its rows, also while it holds none, and give it a height of its own when it is empty:

```tsx
import { visualEditingRows } from '@focus-reactive/payload-plugin-visual-editing/client'

<div {...visualEditingRows({ collection: 'pages', id: page.id }, 'layout')} className={page.layout.length ? undefined : 'min-h-40'}>
  {page.layout.map((block) => …)}
</div>
```

`visualEditingRows(owner, path, options?)` returns `data-ve-rows*` attributes; without React, `applyVisualEditingRows(element, owner, path, options?)` from `./dom` sets them. While the field holds no row, the pointer over that element shows its frame and one **+** in its middle, which adds the first row; inside a row, **Select the parent row** next to it goes to that row. An element whose field holds rows is left alone, so it may wrap them at all times. A field with a `defaultValue` is never empty on the page: Payload fills the default into every read of a document whose value for that field is missing, which for a localized `blocks` or `array` field is what an emptied one looks like, so the removed rows are followed by the default ones, with new ids on each read. Give a new document its first rows in a `beforeValidate` hook of the field on `create` instead, and an emptied field stays empty. For a field inside a row pass `options.key`, the path with the ids of the rows around it (`layout.${block.id}.items` for `layout.2.items`), so the admin finds the list of that block after the blocks moved; without it the admin takes the path as the page rendered it. Pass the attributes only in draft mode.

`rowOperations: false`, on the plugin, on `VisualEditing.Provider` or on `mountVisualEditing`, turns it off: on the plugin the admin then says it supports no rows and answers no operation, the server registers no `row-operation` and `row-options` endpoints and no `getRows` and `changeRows` MCP tools, and on the page no toolbar is drawn.

#### Showing a new row as the site renders it

Until the preview renders a new row, the page shows a placeholder where it goes: a box with the name of the block. When the row the site renders for it (see below) or the row itself comes, it grows from the height of the placeholder to its own, unless the reader asks for reduced motion. A site can show the row itself there instead, as it will render it, by passing `renderRow` to `VisualEditing.Provider`, such as a server action of its own, or `renderRowHtml` to `mountVisualEditing`:

```tsx
'use server'

import config from '@payload-config'
import { headers } from 'next/headers'
import { getPayload } from 'payload'
import { newRowOf } from '@focus-reactive/payload-plugin-visual-editing'

export async function renderRow(row: unknown) {
  const payload = await getPayload({ config })
  const data = await newRowOf({ headers: await headers(), payload, row })
  return data ? <RenderBlock block={data} /> : null
}
```

```tsx
<VisualEditing.Provider renderRow={renderRow} …>
```

- `renderRow(row)` gets the field and the block of the row to add: `collectionSlug`, `docId`, `kind`, `path`, `key`, the `locale` of the page, `blockType` and `templateId`, and returns what to show, or `null` to keep the placeholder. It is asked while the editor points at a card of the picker or at a **+** that adds at once, and again on the addition; an answer is kept for five minutes for the same block, template and locale of a field. What it shows is mounted inside the provider, so it reads the contexts set above `VisualEditing.Provider`, not those inside it. It is removed with the placeholder, once the page renders the row, the operation is refused, or the row is told as not shown on this page.
- `newRowOf({ payload, headers, row, blockTemplates? })` from the plugin returns the data of such a row: the default values of its fields in that locale, the data of its template over them, a new `id` and the `blockType`. It returns `null` unless the user of the `headers` may edit on the page (`editInline`), may update the document and the field, and the field offers that block to that user; a template comes from `blockTemplates` as passed to the plugin, which `newRowOf` needs again. The row is never saved; the admin still adds its own.
- `renderRowHtml(row)` on `mountVisualEditing` returns HTML, or a promise of it; it is written into the placeholder with `innerHTML`, so it must be escaped as for `renderRichTextValue`.
- Rows marked inside what is shown get no toolbar. Without either option the placeholder stays.

#### Templates in the picker

A project can offer ready-made blocks next to the empty ones: section templates, presets, anything that is a block type with values. Give the plugin a `blockTemplates` function, or let another plugin provide one (see below), and the picker of a `blocks` field gets a second tab, **Presets**:

```ts
visualEditingPlugin({
  instantPreview: true,
  inlineEditing: true,
  blockTemplates: async ({ req, blockSlugs, locale }) => {
    const { docs } = await req.payload.find({
      collection: 'section-templates',
      where: { blockType: { in: blockSlugs } },
      locale,
      overrideAccess: false,
      req,
    })
    return docs.map((doc) => ({
      id: String(doc.id),
      label: doc.name,
      blockType: doc.blockType,
      imageURL: doc.preview?.url,
      data: doc.values,
    }))
  },
})
```

- The function is called with `{ req, blockSlugs, locale, document, path, templateId? }`: the request of the signed-in editor, the slugs of the blocks the field declares (its `blocks` and `blockReferences`), the locale of the page, the document (`{ kind, collectionSlug, docId }`), the path of the field and, when the admin adds a row, the id of the one template it needs. It returns, or resolves to, a list of `{ id, label, blockType, imageURL?, imageAltText?, data }`. `id` is a string that names the template in a later call, `data` is what the fields of the block hold as a document stores them: without `id`, `blockType` and `blockName`, an upload or a relationship as an id (read with `depth: 0`), not as the related document. The function reads with the access of `req.user` itself; the plugin calls it only for a signed-in user who may update the document. With `templateId` it may return that template alone; the plugin picks it by its id whatever comes back.
- A template of a block the field does not declare, and anything that is no template, is dropped; of two templates with one id the first is kept; a field is offered at most 200 templates. An `imageURL` without an origin, such as the `url` of a media document, is resolved on `serverURL` of the Payload config, else on the origin the request came to, so a page of another origin loads it. An array field has no templates.
- The **Presets** tab lists the templates under the name of their block, in the order of the blocks, with the picture of each or the default image of a block. The tabs are shown only when the field has at least one template for a block it offers here (`blocksFilterOptions` applies to templates as it does to blocks); without one the picker is what it was, and a field that offers one block and has no template still adds that block at once. A search with both tabs looks in both, by the name of a block or a template and by the name and the slug of its block, never by the id of a template, and lists what it finds under **Blocks** and **Presets** in place of the tabs, which come back when the search is cleared. Arrow up from the first row of cards goes back to the search. The tabs are one tab stop: the left and right arrows go from one to the other and show it, and arrow down goes from a tab to its first card.
- The page never receives `data`. It asks `POST <payloadApi>/visual-editing/block-templates` with `{ kind, collectionSlug, docId, path, locale }` through the admin, as it asks `documents`, and gets `{ templates }` without `data`; an editor who may not update the document gets none. The page asks when the pointer first reaches a row of the field and asks again after a minute; a request that failed or was not answered is asked again at the next look. The picker opens at once with the answer the page has, also an older one that is being asked for again. Only when the **+** is pressed before any answer arrived does it wait, at most a second and a half from the press: the **+** keeps the focus and is marked busy (`aria-busy`, `aria-disabled`), a second press does nothing and the keys pressed meanwhile do not reach the page. The page waits five seconds for the admin to answer about templates, so a window that was closed or reloaded is asked again at the next look instead of being waited for. Next to an admin of a version that knows no templates (it does not name `templates` in `supports` of `ve:open-forms`) the page asks nothing and waits for nothing.
- A pick posts the addition with the id of the template and its block. The admin checks the block as it checks any addition, asks `POST /api/visual-editing/block-template` on its own origin for that one template (the same body with `templateId`, answered `{ template: { id, blockType, data } }` or `{ template: null }`), has Payload build the form state of the block from `data` with its `getFormState` server function, as a new block of the form is built, and adds the row through Payload's form. Default values fill what `data` leaves out. The row, every row of an array or a `blocks` field inside it and every block and inline block inside its rich text get new ids, whatever ids `data` held, so two rows added from one template share none.
- `block-template` answers the admin alone. It refuses with `403` a request the browser does not call same-origin (`Sec-Fetch-Site`), or, for a browser that does not say, one whose `Origin` is not `serverURL` of the Payload config or, without one, the host the request was sent to; and it refuses a request that names no origin. The scheme counts: `http://cms.example.com` is not `https://cms.example.com`. That check is the whole protection: Payload adds its CORS headers to the answer of every endpoint, this one too, so a site listed in `cors` is kept out by the refusal, which comes before the function is asked, not by a missing header. The admin does not call it for the page either. The admin calls it, as every request of its own, on the origin it is opened on, through `routes.api` and not `serverURL`, so an admin opened on another origin than `serverURL`, such as a preview deployment, adds rows from templates too.
- Nothing is added, and the status says **Not done**, when the template is no longer known, is of another block than the one picked, when the function throws or Payload cannot build the state from `data`. **Undo** of an addition from a template removes the row.

**For another plugin.** When the option is not set, the plugin looks for the function at `config.custom.visualEditing.blockTemplates` each time it is asked, so a plugin provides templates without importing this package and wherever it stands in `plugins`:

```ts
const myPlugin = (): Plugin => (config) => ({
  ...config,
  custom: {
    ...config.custom,
    visualEditing: { ...config.custom?.visualEditing, blockTemplates: myTemplates },
  },
})
```

The `blockTemplates` option wins over the key. `@focus-reactive/payload-plugin-presets` registers its presets this way; with both plugins installed the picker offers them with no further setup. The types `BlockTemplate`, `BlockTemplates` and `BlockTemplatesArgs` are exported from the package root.

#### Hiding and showing a row

A project whose blocks or array rows carry a checkbox that hides them names that field once, and the toolbar of such a row gets a **Hide** button:

```ts
visualEditingPlugin({
  instantPreview: true,
  inlineEditing: true,
  rowVisibilityField: '_hidden',
})
```

- The button is offered for a row whose block (or array) has a `checkbox` field of that name, directly or inside a row, a collapsible or a group without a name, that is not `admin.readOnly` and that the editor may update. A field that an `admin.condition` hides for that row is not offered either. Other rows have no such button. The page learns this from the form with the options of the field, never from its own markup.
- **Hide** sets the field to `true` in the form of the admin, through Payload's form, so the autosave or **Save draft** stores it as any other change; the status says **Hidden** with **Undo**. A hidden row offers **Show**, which sets it to `false` and says **Shown**. The copy of a hidden row is hidden too, so the status of **Duplicate** says **Duplicated, hidden** when the page may show nothing new. Both wait for the form to settle and take their turn as the other row operations do.
- A site usually does not render a hidden row, so there is nothing on the page to press **Show** on: the row comes back with **Undo** right after it was hidden, or in the admin. To bring it back from the page at any time, render a placeholder for it in draft mode and mark it as the row it stands for:

  ```tsx
  {page.layout.map((block) =>
    block._hidden ? (
      isDraft && (
        <div key={block.id} {...visualEditingRow(owner, 'layout', block.id, { hidden: true })}>
          Hidden section: {block.blockType}
        </div>
      )
    ) : (
      <Section key={block.id} {...visualEditingRow(owner, 'layout', block.id)} block={block} />
    )
  )}
  ```

  `{ hidden: true }` adds `data-ve-row-hidden` to the attributes, for the styles of the site; without React, `applyVisualEditingRow(element, owner, path, rowId, { hidden: true })`. The placeholder is a row as any other: it can be moved, duplicated and deleted, and its frame is dotted and hatched while the form holds the row as hidden. A site that keeps rendering a hidden row in the preview without a placeholder gets the same frame and **Show** on the row itself.
- The element marked with `visualEditingRows` shows its **+** when the page renders no row inside it and the field holds none, or holds only hidden ones: with every row hidden and no placeholder drawn, the new row goes after the last row of the field. A field that holds rows which are not hidden gets no **+** on that element, also when the plugin finds none of them on the page, as with rows rendered without a marker or a list the site filters.

#### Rows of a document without an open form

The rows of another document shown on the page, such as the links of a header or the columns of a footer, and every row of a page opened in a tab of its own, have no form to change. Their operations go to two endpoints, added with `inlineEditing`:

- `POST <payloadApi>/visual-editing/row-options` takes `{ kind, collectionSlug, docId, path, key?, locale }` and answers `{ options }` in the shape the form answers: the kind of the field, the ids of its rows, its limits, its blocks with their labels and thumbnails, which rows can be hidden and which are, and `canUpdate`, which is `false` for a user who may not update the document, for a user the `access.update` of the field refuses, and for a collection or global without drafts; the page shows no toolbar for such rows, and a click on a text of that document opens the admin as before. A row is listed as one that can be hidden only when the `access.update` of the field named by `rowVisibilityField` allows the user. For a blocks field with `filterOptions` the blocks are the ones the filter allows for this user and this document; the filter is asked with the whole stored document, as Payload asks it, and a filter that throws on the server offers no block and takes none, since nothing else checks a draft. A localized field that holds no rows in the locale asked for, while the page shows the rows of the fallback locale, answers `canUpdate: false` and no rows. `options` is `null` for a field that holds no rows.
- `POST <payloadApi>/visual-editing/row-operation` takes the same field with `operation`, `base`, the ids of the rows the page knew, without which the request is refused with `400`, and an optional `operationId`: an operation sent again under the same id within five minutes gets the answer the first one got and is not applied twice (kept per server process; across instances `base` is the guard). It reads the whole stored draft at depth 0, never with `select`, which leaves out what Payload stores beside a row, and writes an explicit empty value for every relationship, upload and `hasMany` text or number of every row, so no row takes over the value of the row that was at its index before. It checks the operation as the admin does (the block is one the field declares and its `filterOptions` allows, `minRows` and `maxRows`, `admin.readOnly`, `admin.isSortable`, the field named by `rowVisibilityField`, and the `access.update` of the field and of the visibility field, evaluated before anything is written, since Payload validates neither the filter nor required fields on a draft save and drops a field the user may not update silently), applies it and saves a draft of that document with the user's access (`overrideAccess: false`, `draft: true`, the locale asked for, no fallback locale), one operation of a document at a time. It answers `{ ok: true, rowIds, options, newRowId?, restoreToken?, inOneLocaleOnly? }`, where `options` are the options of the field after the operation, so the page asks for none again. A new row gets an id shaped as Payload's and the default values Payload fills on the save; a row added from a template is built on the server from the `templateId`, so what the template holds still never reaches the page; a copy gets new ids for itself, the rows inside it and the blocks in its rich text, and is saved with the user's access, so it holds no value of a field the user may not update. The operations of one document wait for each other within one server process; across instances the last save wins, as for text edits.
- Refusals are those of `field-edit`: `401` signed out, `403` a user who may not update, `409` no drafts, `412` the rows are no longer the ones in `base` or the row is gone, `422` an operation the field does not allow, `423` locked. A limit of the field (`limit`, `edge`) is answered with `200` and `{ ok: false, refusal }`.
- **Undo of a removal** needs the removed row, and the server keeps no row between requests: the answer to a removal carries `restoreToken`, which holds the row as it is stored, with the fields the editor may not read and its values of every locale, and the row it came after. The token is encrypted with a key derived from the secret of Payload (AES-256-GCM), so the page can read nothing in it, and it is bound to the document, the field, the row key, the locale and the user: posted back as `{ type: "restore", token }` anywhere else, by anyone else, changed, or after ten minutes, it is refused. A token works once: after the restore the server keeps its id in the key-value store of Payload (`payload.kv`) until the ten minutes are over, so a second restore with it is refused with `412`. With the default `kv` adapter of Payload, which keeps the store in the database, or another store shared by the server processes, that holds on every process; with a store that is not shared, such as `InMemoryKVAdapter`, it holds within one process only. The row comes back in every locale it had values in, written as the token holds it once every check of the user passed, so the fields the user may not update come back too; when a locale other than the one asked for cannot be written, the row is back in that locale only and the answer says `inOneLocaleOnly`. A row whose token would be larger than 64 000 bytes is not removed from the page at all, since a removal there is always undone: the request is refused with `422` before anything is saved, and the row can be removed in the admin. When a hook of the field changes the rows on the save, the answer carries the ids of the rows as they were saved.

Next to the admin the page asks both through the admin, as it asks `documents`, for a document that is not open in a form, when the admin names `row-endpoints` in `supports` of `ve:open-forms`; a document a drawer of the admin holds, and every other document of a site with `otherDocuments: 'admin'`, gets no toolbar. In a tab of its own the page calls the endpoints itself, and so does a window an admin opened that tells it no forms, such as the tab of Payload's **Preview** button, once the admin had two seconds to answer. Through the admin a request for rows, for templates or for an operation is given up after ten seconds, not the minute of other requests, and the page waits five seconds for the templates of a field.

After an operation the status says what a text edit of that document says, **Saved as a draft of Header** with the **Open** link, next to **Undo**; for the document of the page itself in a tab of its own it says **Moved**, **Added** and so on. While an operation is on its way longer than a moment, the status says **Moving…**, **Adding…** and so on. The toolbar of a row of another document names that document after its buttons, in at most 120 px, by the rules of `documentBadge` and `documentLabel` of [Fields of other documents](#fields-of-other-documents). The admin is told of the written document (`ve:document-written`) and reports it to Payload, which refreshes the preview once; in a tab of its own `onEdited` is called, as after a text edit. The operations of one document run one after the other on the page, and those of another document do not wait for them.

A change made elsewhere since the page read the rows is refused with **Changed elsewhere, reload the page**; a form of the same document open in another admin tab that the page does not know of is not detected, and the queue of a document is kept per server process, so `base` is the guard.
### Links in the Live Preview

In mode **Off** with `instantPreview`, a plain click on a link is kept from leaving the preview, and `previewUrlOf` says where a link to a page of the site goes instead.
It is given the resolved URL of the link as a `URL`, only for a same-origin link that opens in the same tab, and returns the address of the preview of that page, such as `` (url) => `/preview/?slug=${url.pathname.slice(1)}` ``.
A string is resolved against the page.
The page goes there in the same frame, but only when the result is an `http` or `https` URL of the page's own origin.
Any other result does nothing.
Returning `null` or `undefined` blocks the link, and the click does nothing.
Without `previewUrlOf` every link is blocked.

These are left to the browser, also in mode Off: an in-page `#hash` link, a modifier or middle click, a link to another tab, a link whose URL is not `http` or `https`, such as `mailto:` or `tel:`, and a link with a `download` attribute.
In **Hover** and **Always** no link navigates at all.

### What can be edited on the page

- `text`, `textarea` and `email` fields, also in arrays, groups, tabs and blocks.
  A line break in a `text` or `email` field is saved as a space, also a line or paragraph separator and the soft break a word processor puts into pasted text.
  The marker of a `textarea` says that the field holds several lines; a marker without it, also one written by an earlier version, is edited as one line.
- Text that is the only text of its element.
  It may sit next to other elements, such as an icon or a tag with a field of its own.
  The text is edited on its own, the caret and a selection stay in it, and the elements beside it stay as they are, each field in its own edit.
  Typing over a selection that reaches beyond the text, and deleting a word or a line with Option, Ctrl or Cmd and Backspace or Delete, change the text up to its edge and no further.
  A deletion inside the text is the browser's own.
  The plugin makes a deletion that reaches the edge of the text, and undo does not bring it back.
  After such a deletion, an undo of an earlier browser edit may change the wrong place of the text.
  Text rendered next to other text in the same element opens the field in the admin.
  Wrap the text in its own element to edit it in place.
- An `upload` field of one collection that holds one document, also in arrays, groups, tabs and blocks, where the page marks its image.
  The mark is an `<img>` or a `<picture>` that carries `withVisualEditingPath(value)`, an element that carries it around exactly one `<img>` and no marked text, or an `<img>` whose `alt` is the description of the media read through the field.
  See [What gets a marker](#what-gets-a-marker).
  The field must hold a document already.
  An image in an array row or a block is addressed by the id of its row.
  The `_meta` of the upload carries that key, as `data-ve-key` on the element, only with `instantPreview` on, which `inlineEditing` needs anyway.
- A `richText` field, also in arrays, groups, tabs and blocks of the document, where the page marks its wrapper with `withVisualEditingPath(value)` or `richTextAttributes(value)`.
  Paragraphs, headings, quotes, lists, links, line breaks and text with its formats are edited.
  Every other node is kept as it is, or deleted as a whole.
- In Live Preview, the fields of the document whose form is open, and the fields of other documents the page shows, such as a header or a related page, as [Fields of other documents](#fields-of-other-documents) describes.

The new image is shown by its `url`, resolved against the origin of `payloadApi`.
The page sets `src`, removes `srcset` and `sizes` from the `<img>` and points every `<source>` of a `<picture>` around it at the same file, so the browser cannot keep an old variant.
When the `<img>` has `width` and `height` attributes, `height` follows the proportions of the new file.
The variants of the site and the `alt` of the new document come with the next render of the page from the server, after a save in Live Preview where the site reloads on it, or on a reload.

Uploads with `hasMany` or several collections, uploads with `filterOptions`, uploads inside rich text, relationships, numbers and selects open the field in the admin.
A draft save runs no validation, so an image picked on the page for a field with `filterOptions` could be one the field forbids, and publishing would fail.
So do values read with `locale: 'all'`.
An empty field has no element on the page and is filled in the form.

Rich text is not edited on the page, and a click on it opens the field in the admin, when:

- the page was given no `richTextEditor`;
- it was read with `locale: 'all'`;
- its wrapper carries no `data-ve-*` attributes, so the page cannot tell which field it is;
- the plugin does not list the field as rich text, because it is a hidden, read-only or excluded field, or one the user may not read;
- the stored state is not a valid editor state, or holds a node where Lexical cannot hold it;
- it is the rich text of a block inside another rich text, because that block is a placeholder of the outer one;
- it holds no value yet in any locale, or it shows a fallback locale that holds a node the page cannot edit, because the locale of the page stores no such node and the save is refused;
- the site transforms it as it renders it, for example as Markdown that turns a paragraph into a table, `[a link](url)` into a link or `## a line` into a heading, with or without the markers of its text.
  The page edits such a field only when its rendered blocks follow the stored blocks in order and each one shows the text the stored block holds.
  Whitespace and text hidden from readers, such as the permalink of a heading, do not count.
  The same holds while the page still shows an older state than the one the edit would begin from.
  Otherwise the **Edit** badge stays and a click opens the field in the admin.

Known limits of an edit that does run:

- In Live Preview every pause in the typing writes the state into the form, and Payload's rich text editor in the admin mounts again each time, so a caret or an open drawer inside that field of the admin is lost while the page is typed into.
- In Live Preview a field of a row that is not saved yet offers only the formats it already uses, see above.
- The edited rich text takes the class of each kind of element from the first one of that kind the site rendered, so two paragraphs the site gave different classes look alike while they are edited.
- A rich text that holds nothing but blocks has no place for the caret.
- Clicking the box of a check list item does not tick it.

While a field is edited the page sets `contenteditable`, `spellcheck="false"` and `data-ve-editing` on its element, for text and for rich text alike, and removes them when the edit ends.
When the text shares its element with other elements, such as an icon or a tag, those elements get `contenteditable="false"` for the edit and keep their place.
The text is edited where it is, in the node the page rendered, so a framework that renders the element, such as React, finds its nodes as it left them.
`[data-ve-editing]` gets an outline in the accent colour while the pointer is not over it.

Rich text is never edited in the element the site rendered, which React or your renderer owns.
The page hides that element with an inline `display: none`, puts a twin after it, with the same tag and the same `class`, and edits there.
The element that carries the `data-ve-*` attributes may hold the rendered nodes in an element of its own, such as `div[data-ve-path] > div.prose > (h2, p, …)`.
Then the twin copies that chain.
The page walks down through elements that hold exactly one element and no text of their own, and stops before a `p`, `h1`…`h6`, `ul`, `ol`, `blockquote` or an element with text.
It copies the tag and the `class` of each one, without `id` and `data-ve-*` attributes, and edits in the innermost copy.
Classes, the copies of fixed nodes and the caret are then taken from that innermost element.
The twin carries `data-ve-editing`, and the read-only copy a tab of its own keeps after the edit carries `data-ve-edited`.
Styles that reach the rich text through its class apply to the twin.
Styles that reach it through an `id`, or through `:first-child` and similar selectors on the wrapper, do not.
Inside the twin every paragraph, heading `h1` to `h6`, quote, list, list item, nested list, link and bold, italic, underlined, struck through or code text gets the `class` of the first element of that kind the site rendered in the wrapper.
The kinds are `p`, `h1`…`h6`, `blockquote`, `ul`, `ol`, `li`, `a`, `strong`/`b`, `em`/`i`, `u`, `s`/`del` and `code`.
A kind the wrapper does not show gets no class.
Underline and strikethrough also get the classes `ve-rich-text-underline` and `ve-rich-text-strikethrough` and a style of the plugin.
A fixed node at the top level shows as a deep copy of the element the site rendered for it, when the wrapper has exactly as many child elements as the rich text has top-level nodes.
The copy is `inert`, sits in a `contenteditable="false"` element, and carries no `id` and no `data-ve-*` attribute.
So a style that reaches the original through an `id` or a child combinator of the wrapper does not reach it.
With both, the twin takes the room the wrapper took.

### Limits

- **Editing in a tab of its own while the same document is open in the admin.**
  The form of the admin does not learn of a save made through the endpoint.
  It keeps the values it loaded, and its next save or autosave writes them over the edit of the page, without a notice in the admin, as two admin tabs of one document do to each other.
  Payload's lock does not prevent it, because the lock is released between autosaves and is not held against the same user.
  The other way round, the page is told.
  A field saved in the admin after the page showed it is not saved over, and the page says **Changed elsewhere, reload the page**.
  While the admin has the document open, edit it in Live Preview, where the edit goes into that form.
- **Replace image is reached with the pointer.**
  The button is in the tab order only while the pointer is over its image.
  From the keyboard the image is replaced in the form.

### The Lexical packages

The editor is Lexical 0.50 without React, the version Payload's own rich text field uses from 3.90 on, so the state is edited in the format it is stored in.
It lives in its own entry, `@focus-reactive/payload-plugin-visual-editing/rich-text`, and no other entry imports it or Lexical, statically or dynamically.
A site that does not pass `richTextEditor` bundles none of it and needs none of the packages.

A site that passes `richTextEditor` needs the six packages where its bundler can resolve them.
A frontend in the same project as Payload 3.90 or newer usually has them through `@payloadcms/richtext-lexical`.
A frontend of its own, or a project whose package manager does not hoist, installs them:

```bash
bun add lexical@0.50.0 @lexical/rich-text@0.50.0 @lexical/list@0.50.0 @lexical/history@0.50.0 @lexical/selection@0.50.0 @lexical/utils@0.50.0
```

Written as `() => import(…)`, the entry becomes a chunk of its own that the page loads once, on the first pointer move over rich text that can be edited.
The chunk is about 83 kB gzipped and 255 kB minified.

## Pages without React

`./dom` runs the same overlay, mode toggle and instant preview on a page that has no React, such as a page built by a static site generator, server templates, Vue or Svelte.
It does not import React.
The server part and the admin are the same as above.

### 1. Read drafts over HTTP with the header

A page that reads Payload through REST or GraphQL asks for markers with the `x-visual-editing` header on a draft read (`draft=true`).
Only the presence of the header counts, not its value.
The read is marked only for a signed-in user, so send the session of a Payload user with it.

```ts
const response = await fetch(`${CMS_URL}/api/pages?where[slug][equals]=home&draft=true`, {
  headers: { Cookie: session, 'x-visual-editing': '1' },
})
```

A published read, a read without the header and an anonymous read get no markers.
A read without `draft=true` is a published read, also of a collection or global without drafts, so send `draft=true` for it too.
Leave the header out of production builds.

A build or a preview function has no browser session, so it signs in as a user of its own.
Use a service user that may read drafts and nothing else.
Any way Payload authenticates a request works:

- Log in once with `POST /api/users/login` (`{ email, password }`) and send the `token` of the answer as `Authorization: JWT <token>` or `Authorization: Bearer <token>`, or as the `payload-token` cookie.
- With `auth.useAPIKey` on the users collection, send `Authorization: users API-Key <key>`.

`enrichment: 'explicit'` does not turn these reads off.
It applies to Local API reads, and the header is already an explicit request.

### 2. Mount it on the page

Load this only in the preview, after the page has rendered:

```ts
import { mountVisualEditing } from '@focus-reactive/payload-plugin-visual-editing/dom'

mountVisualEditing({
  adminOrigin: 'https://cms.example.com',
  framedOnly: true,
  locale: 'en',
  onSave: () => location.reload(),
})
```

| Option | Default | Purpose |
|---|---|---|
| `root` | `document.body` | Element the overlay scans for markers. |
| `available` | `true` | `false` leaves the page alone, for a page read without drafts. |
| `adminOrigin` | the page's origin | Origin of the admin window, with its scheme: `https://cms.example.com`. Required when the admin runs on another origin. A value that is no `http` or `https` URL, such as `cms.example.com`, is ignored: the page then talks to its own origin and asks no `payloadApi`. |
| `framedOnly` | `false` | Only run inside the Live Preview: its iframe or the window it opens (which starts in **Always** unless a mode is stored there, since a browser keeps the storage of a frame apart from the one of a window of its own). Elsewhere it only removes the markers from `root` and `<head>`. |
| `instantPreview` | `true` | Text typed in the admin appears on the page, once the plugin option is on. `false` keeps the page from listening. |
| `locale` | none | Locale of the page, see [What instant preview needs](#what-instant-preview-needs). |
| `inlineEditing` | `false` | Turns on editing on the page in the **Hover** and **Always** modes, see [Editing on the page](#editing-on-the-page). |
| `toggle` | `true` | Shows the Off / Hover / Always toggle. |
| `accentColor`, `accentTextColor` | violet, white | Colour of the frames, the **Edit** badge and the toggle's "on" dot, and of the badge text. Same as on `VisualEditing.Provider`. |
| `adminAccentColor`, `globalAccentColor` | amber, teal | Colour of the frames and the **Edit in admin** badge of a field of the page's own document that opens in the admin (amber), and of a field of another document that opens in the admin (teal). Same as on `VisualEditing.Provider`. |
| `onSave` | none | Called after the admin saves the document, autosave included. |
| `onEdited` | none | Called after an edit made on the page in a tab of its own was saved, see [Where an edit is saved](#where-an-edit-is-saved). |
| `otherDocuments`, `documentBadge`, `documentLabel`, `document` | as for `VisualEditing.Provider` | See [Fields of other documents](#fields-of-other-documents). |
| `rowOperations` | `true` | As for `VisualEditing.Provider`, see [Moving, duplicating and deleting rows](#moving-duplicating-and-deleting-rows). |
| `openAddedRows` | `true` | As for `VisualEditing.Provider`, see [Adding a row](#adding-a-row). |
| `renderRowHtml` | none | `(row) => Promise<string \| null>`. HTML of a row the editor is adding, shown until the preview renders it, see [Showing a new row as the site renders it](#showing-a-new-row-as-the-site-renders-it). |
| `richTextEditor` | none | `() => import('@focus-reactive/payload-plugin-visual-editing/rich-text')`. With it and `inlineEditing`, rich text is edited on the page, see [Editing on the page](#editing-on-the-page). |
| `buildImageUrl` | the URL of the media in the Payload API | `(media, size?) => string \| undefined`. The address a replaced image is shown at on the page, and the address of each thumbnail in the list of media the **Replace image** button opens, for a site that serves its images through its own path or image optimizer, such as `` (media, size) => `/images/${media.filename}?width=${size?.width ?? 1080}` ``. `media` holds the `url`, `width` and `height` of the picked media, and its `id`, `filename` and `alt` when the admin or the API gave them. For a thumbnail, `url` is the thumbnail of the media (its `thumbnailURL`, or its own `url` when it has none) and `size` is `{ width: 320 }`, the width in pixels a thumbnail is wanted at; for the image on the page, `size` is `undefined`. Without it, or when it returns `undefined`, the page shows the `url` of the media, resolved against the origin of `payloadApi`. A site whose media the browser cannot load from the origin of `payloadApi`, such as an admin behind a login, passes it so the thumbnails load too. |
| `payloadApi` | `<adminOrigin>/api` when `adminOrigin` is set | URL of the Payload REST API, where the page asks the `unsaved-rich-text` endpoint for unsaved rich text. Set it when `routes.api` of your Payload config is not `/api` or the API is served from another origin than the admin; an empty string keeps the page from asking. The endpoint is read with a grant, without cookies; a page on another origin than Payload needs its origin in `cors` of the Payload config, see [How the page is allowed to read the unsaved value](#how-the-page-is-allowed-to-read-the-unsaved-value). |
| `renderRichTextValue`, `renderRichText` | none | Unsaved rich text structure, see below. |
| `optimistic` | `true` | With `renderRichTextValue`, render a new structure on the page before the server answers, see [Rendered on the page first](#rendered-on-the-page-first). `false` waits for the server. |
| `previewUrlOf` | none | `(url: URL) => string \| URL \| null \| undefined`, see [Links in the Live Preview](#links-in-the-live-preview). |
| `adminBasePath`, `buildAdminEditUrl` | as for `VisualEditing.Provider` | |

It returns `{ destroy }`.

What to pass depends on what the page should do:

| Goal | Plugin | `mountVisualEditing` and templates |
|---|---|---|
| Click-to-edit | nothing | `adminOrigin`, when the admin runs on another origin |
| Text shows while it is typed | `instantPreview: true` | `adminOrigin`; `onSave`, or a reload of your own after a save |
| Paragraphs, lists and formatting show before the save | `instantPreview: true` | also `richTextAttributes(value)` on the wrapper of the rich text and `renderRichTextValue`, see [Unsaved rich text on a page without React](#unsaved-rich-text-on-a-page-without-react) |

The toggle starts on **Off**, or on **Hover** with `inlineEditing`, as on a React page.
The mode is kept in `localStorage` under `visual-editing`, per origin, so an editor picks **Hover** or **Always** once on each site.

Nothing reloads the page after a save unless you say so.
`onSave` is called each time the editor saves the document, autosave included, and never when the page loads.
`() => location.reload()` is the usual value.
Without `onSave` and without a reload of your own, the page keeps the content it loaded with.
Typed text stays on screen through instant preview, and everything that waits for the save never appears.
A site that already reloads its preview after a save should leave `onSave` out, or it reloads twice.

`onSave` follows `ve:document-saved`, a message the plugin's admin posts as soon as a save of the open document is in, before Payload reports it, and after Payload reports a save of another document, such as one saved in a drawer.
The message names the saved document (`collectionSlug`, `kind`, `docId`) and the locale of the admin.
`onSave` is called for every such message, also for a document saved in a drawer.
Do not use Payload's own `payload-document-event` for this.
Payload also sends it once right after the page reports that it is ready, without a save, and a page that reloads on it reloads once for nothing.

### 3. Mark rich text, uploads and relationships

`withVisualEditingPath(value)` returns the attributes as an object.
Print them on the element in your template.
For a rich text field that should update its structure before the save, print `richTextAttributes(value)` instead.
It adds `data-ve-live-rich-text`, the identity and shape of the saved value.
Both functions run in Node, at build time.

A marked text carries invisible characters.
Where a template turns text into an `id`, an anchor, a CSS selector or a value it compares, clean it first with `stripMarkers(value)`, also exported from `./dom`.
For example: `{{ service.title | stripMarkers | slugify }}`.

```njk
<div {% for name, value in richTextAttributes(page.content) %}{{ name }}="{{ value }}" {% endfor %}>
  {{ page.content | richTextHtml | safe }}
</div>
```

The example relies on Nunjucks escaping what it prints with `autoescape`, which is on by default and in Eleventy.
The value of `data-ve-live-rich-text` is JSON and must reach the page with its quotes escaped.
With autoescape off, or in a template language that does not escape, print the value through its escape filter, here `{{ value | escape }}`.

### Unsaved rich text on a page without React

Text typed inside existing text of a rich text field updates through the markers, as on a React page.
A new paragraph, a list or a bold word needs your renderer.
`./dom` replaces the content of the element that carries `data-ve-live-rich-text` with the HTML of the unsaved value, and puts the saved HTML back when the editor returns to the saved structure.
After a save without a reload, the HTML it shows for the structure the editor saved becomes the saved HTML, so the page shows what was saved when the editor returns to it and renders the structure it loaded with as unsaved.
Choose where that HTML is made:

| | Where the HTML is made | Plugin | `mountVisualEditing` |
|---|---|---|---|
| In Payload | `renderHtml` in the plugin config | `instantPreview: true, renderHtml` | `adminOrigin` (or `payloadApi`) |
| On the site | your function, from the value Payload reads | `instantPreview: true` | `adminOrigin` (or `payloadApi`), `renderRichTextValue` |
| Anywhere | your own call | as you need | `renderRichText` |

```ts
visualEditingPlugin({
  instantPreview: true,
  renderHtml: ({ value }) => toSiteHtml(value),
})

mountVisualEditing({ adminOrigin: 'https://cms.example.com' })
```

`renderHtml` gets the value with the markers of a draft read, the field, the locale and the request.
Render it with the same converter the site uses.
The HTML replaces the saved HTML in place, and markup that differs flickers when the saved render comes back.
For that reason there is no default converter.

`renderRichTextValue(value, signal)` gets the same value on the page and returns HTML, or a promise of it.
`renderRichText(request, signal)` gets the request itself.
Hand it to `readUnsavedRichText` on your own server.

The HTML of `renderHtml`, `renderRichTextValue` and `renderRichText` is written into the element with `innerHTML`, as it is.
The value holds what an editor typed and has not passed the validation of a save.
So the renderer must escape every text it prints and check every URL it writes into an `href` or `src`, as the renderer of the built site must.
Allow `http:`, `https:`, `mailto:` and relative addresses, and refuse `javascript:`.
`convertLexicalToHTML` of Payload 3.90 escapes text and sanitizes the URL of a link.
A converter of your own for a link, an upload or a block has to do both.

`./dom` finds the elements that carry `data-ve-live-rich-text` when `mountVisualEditing` runs.
An element added later, by a client-side navigation or a script, is not live.
Call `destroy()` and `mountVisualEditing` again after the page has replaced its content.
Text typed into existing text needs no new mount, because the overlay follows the page.

#### Rendered on the page first

With `renderRichTextValue`, the page does not wait for Payload.
When the admin posts a new structure, the page builds the value Payload would answer from the posted editor state and data Payload already gave this page, with the same markers and `_meta`, renders it with `renderRichTextValue` and shows it at once.
Payload is asked once the editor pauses, 350 ms after the last structure, and its answer replaces the HTML only when it renders differently.
Enter followed by the first letter of a new paragraph renders twice on the page and asks Payload once.

- **A field of paragraphs, headings, lists and links to URLs** needs nothing else.
  It sends no request until the pause, and needs no `payloadApi` to render on the page.
- **A field with blocks, uploads, relationships or links to documents** needs the saved value of the field, the base, for the fields of saved blocks, uploads and links and for the documents Payload populated.
  The page asks the `unsaved-rich-text` endpoint for it, without a state, once the editor types in that field or changes its structure, and adds every answer Payload gives for a structure to it.
  Until the base arrives, a structure of that field goes through Payload as without this option.
  When it arrives, the structure renders on the page.
  Without `payloadApi` there is no base, and such a field waits for `renderRichText`.
  A base that did not arrive is asked for again.
  A save forgets every base.
  The page asks again when a structure with blocks, uploads, relationships or links to documents needs it.
  A structure without them renders on the page without a base, also after a save.
- **What only Payload knows appears with its answer.**
  A newly inserted upload or relationship is left out until then, a new link to a document links to its id, and a new block shows only its id and type, as it does in Payload's answer before the save.
- **`renderRichTextValue` runs in the browser**, so the converter ships in the bundle of the preview page.
  `convertLexicalToHTML` from `@payloadcms/richtext-lexical/html` bundles for the browser as it is, for example `renderRichTextValue: (data) => convertLexicalToHTML({ data })`.
  It gets a value that did not pass through your Payload hooks.
  It must render the same markup for the same value as the build of the site does, or the page swaps the HTML once Payload answers.
  When it throws for a structure, that structure goes through Payload.
  It may return a promise, and the HTML is shown when it resolves.
- **Pass `optimistic: false`** to wait for Payload for every structure, as 1.2.0 did.
  A page whose `data-ve-live-rich-text` was printed by `richTextAttributes` of 1.2.0 has no `_meta` in it and waits for Payload too.
  Build it again.

`renderHtml` in Payload and your own `renderRichText` cannot render on the page.
They start a call 200 ms after the first new structure, as `LiveRichText` does, and use the read of one field described in [Upgrading from 1.2.0](#upgrading-from-120).

With both `renderRichTextValue` and `renderRichText`, the page renders a structure itself and checks it as `LiveRichText` does with `renderValue` and an action.
While it holds a grant, it checks through the `unsaved-rich-text` endpoint and renders with `renderRichTextValue`.
Otherwise it checks through `renderRichText`.
Pass `payloadApi: ''` to check through `renderRichText` alone.

#### How the page is allowed to read the unsaved value

The admin and the page often run on different origins, so the page cannot send the admin's session cookie.
With `instantPreview` on, the plugin adds two endpoints:

- `POST /api/visual-editing/preview-grant`.
  The admin asks it, with the editor's session, for a grant of the document open in the form.
  It answers only a user of the admin collection whom the `preview` capability admits, with `401` without a session and `403` otherwise.
  It answers `404` with `{ grant: null }` for a document that does not exist or that the user may not read.
  The grant names the user, the session it was given in and the document, expires after ten minutes and is signed with a key derived from the Payload secret.
  The admin posts it to the preview window, only to the origin of the Live Preview URL.
  It posts it once to every page that loads there or asks for it, and again when it has renewed the grant.
  It renews the grant when the editor changes the form and the grant expires within two minutes, never on a timer, so a form left open calls Payload no more.
  After Payload refuses a grant it asks again on a change a minute later at the earliest.
- `POST /api/visual-editing/unsaved-rich-text`.
  The page posts the grant and the request as `application/json`.
  On every request the endpoint loads the user the grant names again.
  It answers `401` unless that user still exists, still holds the session the grant was given in, is still verified where the collection verifies e-mail, and is still admitted by the `preview` capability.
  A logout ends the session.
  It reads the posted state as `readUnsavedRichText` does, with the access of that user and only for the document in the grant.
  A request without `state` gets the saved value of the field, read the same way.
  In both answers a relationship, upload or internal link node is populated only when the saved value of the same field refers to the same document, with the same `relationTo` and id.
  It is never populated when it refers to an auth collection or a collection whose slug starts with `payload-`.
  Every other reference stays an id.
  A reference the editor adds therefore shows on the page after the save.
  `renderHtml` gets a request whose `user` is the user of the grant.
  It waits up to eight seconds for the read, longer than the three seconds `readUnsavedRichText` allows by default, because no router queue waits behind a `fetch`.
  It writes nothing.

A page on another origin than Payload sends that JSON body with a CORS preflight, so list the origin of the site in `cors` of the Payload config.
Payload then answers the preflight and the request for that origin, and for no other.

A grant is a bearer token.
A script on the preview page can read it, as it can read every value the admin posts there.
For ten minutes it lets the holder read the rich text fields of one document, saved or with a posted structure, with the access of the user who opened it, together with the documents the saved rich text of that field already refers to, populated as that user may read them.
It reads no other field of the document and no document the posted state names on its own.
The blocks of a posted state get their fields from the saved document, so what they populate is what the saved document refers to.

## Enrichment modes

`enrichment` decides which reads get markers.

- **`'explicit'`**, the default: only reads that pass `context: { visualEditing: true }`.
- **`'auto'`**: every Local API read with `draft: true` outside the admin base path.
  The plugin cannot tell a preview render from other server code that reads drafts, so jobs, hooks, exports, emails and scripts get markers and `_meta` too, whoever reads their result.
  Use it only when every draft read of the project ends on the preview page.

```ts
const { isEnabled: draft } = await draftMode()

await payload.find({
  collection: 'pages',
  draft,
  context: { visualEditing: draft },
  where: { slug: { equals: slug } },
})
```

In both modes `context.visualEditing` wins when it is set.
`true` marks the read, and `false` leaves it clean.
`true` marks any read it is passed to, also a published one, so pass the draft flag as above and never a constant `true`.

`enrichment` is about Local API reads.
A REST or GraphQL draft read that sends the `x-visual-editing` header with a signed-in user is marked in both modes.

A `beforeChange` hook removes intact markers from every write.
It cannot recognise a marker that a transformation damaged.
If server code reads drafts, changes the text and writes it back, keep `'explicit'` or pass `context: { visualEditing: false }` on those reads.
A translation or a truncation is such a change.

## Options

| Option | Type | Default | Purpose |
|---|---|---|---|
| `access` | `accessPolicy.plugins["visual-editing"]` | required | The plugin's entry of your access policy: the `preview` and `editInline` gates, see [Access](#access). |
| `skipCollections` | `string[]` | `[]` | Collections the plugin does not mark. Payload's internal collections are always skipped. |
| `skipGlobals` | `string[]` | `[]` | Globals the plugin does not mark. |
| `excludeFieldNames` | `string[]` | `[]` | Field names that are never marked and never sent to the preview, in addition to `_status`, `folder`, `slug` and `apiKey`. |
| `excludeValues` | `((value: string) => boolean)[]` | `defaultExcludeValues` | Values that are not marked. Replaces the defaults (`isUrl`, `isSlug`, `isHash`, `isIsoDate`, all exported). |
| `adminBasePath` | `string` | `/admin` | Admin base path. Reads from below it are not marked; the bridge uses it to recognise the open document. A slash at its end is ignored. |
| `enrichment` | `'auto' \| 'explicit'` | `'explicit'` | See [Enrichment modes](#enrichment-modes). |
| `instantPreview` | `boolean` | `false` | See [Instant preview](#instant-preview). |
| `inlineEditing` | `boolean` | `false` | Adds the receivers of edits, of media picks and of rich text edits to the admin and the `field-edit`, `media-options`, `rich-text-value`, `documents`, `block-templates`, `block-template`, `row-options` and `row-operation` endpoints, see [Editing on the page](#editing-on-the-page). Needs `instantPreview`. |
| `rowOperations` | `boolean` | `true` with `inlineEditing` | The admin moves, duplicates and removes the rows of the open form for the page, see [Moving, duplicating and deleting rows](#moving-duplicating-and-deleting-rows). `false` turns it off. |
| `rowVisibilityField` | `string` | none | The name of the checkbox field that hides a block or an array row, such as `_hidden`. Rows that have it get **Hide** and **Show** in their toolbar, see [Hiding and showing a row](#hiding-and-showing-a-row). |
| `blockTemplates` | `({ req, blockSlugs, locale, document, path, templateId? }) => BlockTemplate[] \| Promise<BlockTemplate[]>` | `config.custom.visualEditing.blockTemplates`, else none | Ready-made blocks the picker of a new row offers on a **Presets** tab, see [Templates in the picker](#templates-in-the-picker). Needs `inlineEditing`. |
| `renderHtml` | `({ value, field, locale, req }) => string \| Promise<string>` | none | Renders unsaved rich text to HTML for a page without React, see [Pages without React](#unsaved-rich-text-on-a-page-without-react). |
| `readWholeDocument` | `boolean` | `false` | The `unsaved-rich-text` endpoint reads every field of the document instead of the top-level field that holds the rich text. For `afterRead` hooks that need other fields, see [Upgrading from 1.2.0](#upgrading-from-120). |
| `imageDescriptionField` | `string` | `'alt'` | The `text` or `textarea` field of a media document that describes its image; a field of another type describes nothing. Read through an `upload` field, it carries the marker of that field, so an `<img>` rendered with that `alt` is found as the image of the field. An image replaced on the page shows the picked media's value of this field in its `alt`. |

`LiveRichText` props:

| Prop | Purpose |
|---|---|
| `field`, `shape`, `meta`, `hasReferences` | From `liveRichTextOf(value)`: spread its whole result. `field` and `shape` identify the saved value; `meta` and `hasReferences` are what a render on the page with `renderValue` needs, and without them the field waits for the server. |
| `action` | A Server Action that renders the unsaved state. It is called with the request only. |
| `render` | In place of `action`: `(request, signal) => Promise<ReactNode>`, a call you make yourself. |
| `renderValue` | `(value) => ReactNode`, your rich text renderer as a Client Component. Renders a structure on the page as it arrives, see [Rendering on the page with `renderValue`](#rendering-on-the-page-with-rendervalue). |
| `children` | The saved render. |

`VisualEditing.Provider` props:

| Prop | Default | Purpose |
|---|---|---|
| `available` | `false` | Turns the overlay on. Pass the draft mode flag. |
| `framedOnly` | `false` | Only run inside the Live Preview: its iframe or the window it opens. Elsewhere a draft page only loses its markers. |
| `accentColor` | `#7c3aed` (violet) | Colour of the frames, the **Edit** badge and the toggle's "on" dot. Pick one the site does not use, so the frames never blend into the page; a violet brand might take `#ea580c`. Any CSS colour. |
| `accentTextColor` | `#ffffff` | Text on the **Edit** badge. Use a dark colour with a light `accentColor`. |
| `adminAccentColor` | `#d97706` (amber) | Colour of the frames and the **Edit in admin** badge of a field of the page's own document that a click opens in the admin instead of editing on the page, such as a document without drafts or a field of a form that is not open. With `inlineEditing` off every click opens the admin, and the targets keep `accentColor`. Any CSS colour; also settable as the CSS variable `--ve-accent-admin`. |
| `globalAccentColor` | `#0d9488` (teal) | Colour of the frames and the **Edit in admin** badge of a field of a document that is not the page's own, which opens in the admin unless `otherDocuments` is `'inline'`. The name and the CSS variable `--ve-accent-global` stay from the time only globals were drawn this way. |
| `adminBasePath` | `/admin` | Must match the plugin option. |
| `adminOrigin` | the page's origin | Origin of the admin window, with its scheme: `https://cms.example.com`. A value that is no `http` or `https` URL is ignored: the page then talks to its own origin and asks no `payloadApi`. |
| `instantPreview` | `true` | See [Instant preview](#instant-preview). `false` keeps the page from listening to the admin. |
| `inlineEditing` | `false` | Turns on editing on the page in the **Hover** and **Always** modes, see [Editing on the page](#editing-on-the-page). |
| `onEdited` | none | Called after an edit made on the page in a tab of its own was saved, see [Where an edit is saved](#where-an-edit-is-saved). The latest function passed is the one called. |
| `onSave` | none | Called after the admin saves a document, autosave included, as `onSave` of [`mountVisualEditing`](#pages-without-react) is; a refresh on it starts sooner than one on Payload's `payload-document-event`, see [Requirements](#requirements). The latest function passed is the one called. |
| `richTextEditor` | none | `() => import('@focus-reactive/payload-plugin-visual-editing/rich-text')`. With it and `inlineEditing`, rich text is edited on the page. The latest function passed is the one called. |
| `buildImageUrl` | the URL of the media in the Payload API | `(media, size?) => string \| undefined`. The address a replaced image is shown at on the page, and the address of each thumbnail in the list of media the **Replace image** button opens, for a site that serves its images through its own path or image optimizer, such as `` (media, size) => `/images/${media.filename}?width=${size?.width ?? 1080}` ``. `media` holds the `url`, `width` and `height` of the picked media, and its `id`, `filename` and `alt` when the admin or the API gave them. For a thumbnail, `url` is the thumbnail of the media (its `thumbnailURL`, or its own `url` when it has none) and `size` is `{ width: 320 }`, the width in pixels a thumbnail is wanted at; for the image on the page, `size` is `undefined`. Without it, or when it returns `undefined`, the page shows the `url` of the media, resolved against the origin of `payloadApi`. A site whose media the browser cannot load from the origin of `payloadApi`, such as an admin behind a login, passes it so the thumbnails load too. The latest function passed is the one called. |
| `otherDocuments`, `documentBadge`, `documentLabel`, `document` | `'admin'`, `'others'`, label and title, none | See [Fields of other documents](#fields-of-other-documents). |
| `rowOperations` | `true` | With `inlineEditing`, shows the toolbar that moves, duplicates and deletes a row, see [Moving, duplicating and deleting rows](#moving-duplicating-and-deleting-rows). |
| `openAddedRows` | `true` | Opens a row added without a template in the admin to be filled in, see [Adding a row](#adding-a-row). |
| `renderRow` | none | `(row) => Promise<ReactNode \| null>`, such as a server action. What a row the editor is adding looks like, shown until the preview renders it, see [Showing a new row as the site renders it](#showing-a-new-row-as-the-site-renders-it). |
| `previewUrlOf` | none | `(url: URL) => string \| URL \| null \| undefined`, see [Links in the Live Preview](#links-in-the-live-preview). |
| `buildAdminEditUrl` | built in | Builds the link used when the page was not opened from the admin. A link without an origin opens on `adminOrigin`. It is given the `key` of a field in a row as well; the built-in one passes it to the admin as `veKey`. |
| `payloadApi` | `<adminOrigin>/api` when `adminOrigin` is set | URL of the Payload REST API, such as `https://cms.example.com/api`. With `renderValue` on `LiveRichText`, unsaved rich text is checked through the `unsaved-rich-text` endpoint instead of the action. With `inlineEditing`, a page in a tab of its own saves edits there; without the option it uses `/api` of the page's own origin. |

## Reads with every locale

A draft read with `locale: 'all'` returns localized values keyed by locale, such as `title: { en, de }`.
Each value is marked with the path of its field and its locale, so a click on the German title opens `title` in German when it opens a new admin tab.
The `_meta` of a localized rich text, upload or relationship is on the value of each locale, for example `withVisualEditingPath(page.content.en)`.
Instant preview does not touch these values.

When the clicked document is already open in the admin, the bridge focuses the field in the locale the admin is showing.
It does not switch the admin locale.

## Access

The plugin declares two capabilities, which the project grants in the `plugins["visual-editing"]` entry of its access policy, with no default:

| Capability | What it lets a user of the admin collection do |
|---|---|
| `preview` | Get a preview grant for a document they may read, read its unsaved rich text with that grant, and have `readUnsavedRichText` answer them. |
| `editInline` | Use `field-edit`, `rich-text-value`, `media-options`, `documents` and the endpoints of rows and templates, the endpoints of [editing on the page](#editing-on-the-page). |

A capability is never enough on its own.
Every read runs with `overrideAccess: false` and the user's own access, and every save also needs the user's update access to the document and the field, as in the admin.
A user of another auth collection, such as the customers of a shop, is refused by every endpoint, whatever the gates say.
The plugin owns no collections, so it needs no collection entries of its own.

| Endpoint | Kind | Needs |
|---|---|---|
| `POST /api/visual-editing/preview-grant` | panel | `preview`, read access to the document |
| `POST /api/visual-editing/unsaved-rich-text` | public, opened by a grant | a valid grant whose user still holds its session and `preview` |
| `POST /api/visual-editing/field-edit` | panel | `editInline`, update access to the document and the field |
| `POST /api/visual-editing/rich-text-value` | panel | `editInline`, update access to the document |
| `POST /api/visual-editing/media-options` | panel | `editInline`, update access to the document, read access to the media |
| `POST /api/visual-editing/documents` | panel | `editInline`; lists only documents the user may read |
| `POST /api/visual-editing/row-options` | panel | `editInline`, update access to the document |
| `POST /api/visual-editing/row-operation` | panel | `editInline`, update access to the document and the field |
| `POST /api/visual-editing/block-templates` | panel | `editInline`, update access to the document |
| `POST /api/visual-editing/block-template` | panel, from the origin of the admin alone | `editInline`, update access to the document |

The endpoints are added only with `instantPreview`, and all but the first two only with `inlineEditing` as well.
Every one of them reads only a body sent as `application/json`.

The plugin reads with its own rights in two places, and never returns what it read:

- The preview grant names a user.
  The endpoint loads that user by the id the signed grant holds, to check their session and capability again.
- An edit on the page is written into the stored draft of the top-level field, so the fields of a row the editor cannot read stay as they are.
  The plugin reads that field as it is stored, and saves the result with the editor's access.

## AI agents over MCP

MCP access is off until you grant it in the policy, next to the panel grants:

```ts
plugins: {
  "visual-editing": {
    preview: isEditor,
    editInline: isEditor,
    mcp: { preview: isEditor, editInline: isEditor },
  },
},
```

Over MCP a user never gets more than their panel grant: the `mcp` gate only narrows it, and `mcp: "all"` allows every capability with the panel gates alone.

With `@payloadcms/plugin-mcp` in the project and that grant, the plugin adds these tools to its MCP server.
Each tool acts as the user the MCP API key belongs to, whom the matching `mcp` gate must admit, and who needs the same rights as in the admin: read access to the document and, for an edit, update access to the document and the field.

| Tool | Capability | What it does |
| --- | --- | --- |
| `visual-editing_getPreviewUrl` | `preview` | the admin link of a document and the link of its Live Preview, taken from `admin.livePreview.url` as the admin does; the link opens only for a user signed in to the admin |
| `visual-editing_editField` | `editInline` | changes one text, textarea or upload field in the latest draft, as `POST /api/visual-editing/field-edit` does; the field is addressed by its key, with a row's `id` in place of its index; pass `base`, the value you read, and the tool refuses when the field changed since |
| `visual-editing_getRows` | `editInline` | reads the rows of a blocks or array field, the blocks that can be added and what may be done, as `POST /api/visual-editing/row-options` does; not registered with `rowOperations: false` |
| `visual-editing_changeRows` | `editInline` | moves, duplicates, removes, hides, adds or restores a row, as `POST /api/visual-editing/row-operation` does; not registered with `rowOperations: false` |

The three `editInline` tools exist only with `instantPreview` and `inlineEditing`, like their endpoints.
They write drafts and never publish, and they refuse a collection or global without `versions.drafts`.
They do not edit rich text, and they do not add a row from a block template: for those, an agent uses the collection's own update tool.
`visual-editing_getPreviewUrl` calls the project's `livePreview.url` function with the document as the editor sees it.

The `visual-editing` skill gives agents short instructions: how a field is addressed, how to change a field or rows, and what the tools never do.
The MCP server instructions tell agents to read it with `getSkill` before they use a tool.

Each MCP API key has a switch for every tool and for `getSkill` in **MCP > API Keys**.
Payload turns a new switch on for existing keys, so review the keys after you upgrade.
With database migrations, create a migration after you upgrade: each tool adds a column to `payload-mcp-api-keys`.

## Upgrading from 3.0

No config change is needed.
The badge of a field that a click opens in the admin, framed in amber or teal, now reads **Edit in admin** instead of **Edit**.
A site that styles or finds the badge by its text sees the new label.

## Upgrading from 2.0

No config change is needed. What changes with `inlineEditing` on:

- **In Live Preview the sections and rows of the open document get a toolbar** that moves, duplicates and deletes them, see [Moving, duplicating and deleting rows](#moving-duplicating-and-deleting-rows). Pass `rowOperations: false` to the plugin or to the page to keep the page as it was.
- A row that shows no text of its own gets its toolbar once the page marks its root with `visualEditingRow`.
- **A row gets a + above and below it that adds a row**, from a picker of the blocks of the field or at once in an array, see [Adding a row](#adding-a-row). An empty field gets its first row once the page marks the element of its rows with `visualEditingRows`.
- **A row can be hidden and shown from the page** once the project names the field that hides it with `rowVisibilityField`, see [Hiding and showing a row](#hiding-and-showing-a-row). The element marked with `visualEditingRows` now shows its **+** also for a field whose rows are all hidden and not rendered; the new row then goes to the end of the field.
- **The picker of a new block gets a Presets tab when the project offers templates**, through the `blockTemplates` option or a plugin that provides them, such as `@focus-reactive/payload-plugin-presets` from the version that registers them; see [Templates in the picker](#templates-in-the-picker). Without templates the picker is unchanged.

## Upgrading from 1.x

2.0 moves the plugin onto [`@focus-reactive/payload-plugin-guard`](../payload-plugin-guard/README.md).
[Upgrading to the guard](../../docs/upgrading-to-guard.md) explains the model all the plugins share, with a complete example.
Every access rule is now written by hand in your project's `src/access.policy.ts`, and nothing is open by default.
An entry you leave out stops the boot, and a capability you do not grant is refused for everyone.

### What changes

- Payload and every `@payloadcms/*` package 3.90 or later, with the React and Next versions Payload 3.90 requires, Node 22.22 or later, and `@focus-reactive/payload-plugin-guard` installed next to the plugin.
- `access` is a required option with two capabilities and no default.
- Your preview route must check who asks before it turns draft mode on, and read drafts with `overrideAccess: false` and the user.
  See [setup step 3](#3-add-draft-mode-routes) and [step 5](#5-read-drafts-in-the-frontend-page).
- `enrichment` defaults to `'explicit'`.
  Pass `context: { visualEditing: draft }` on the draft reads of the preview, or set `enrichment: 'auto'` to keep marking every Local API draft read.
- A page on another origin than Payload that reads unsaved rich text needs its origin in `cors` of the Payload config.
  The page posts JSON, which a browser sends with a CORS preflight, and the endpoint no longer answers every origin itself.
- Preview grants from 1.x are no longer accepted.
  The admin asks for a new one when the page loads.
  A grant ends with the session it was given in, and with the `preview` capability of its user.
- `readUnsavedRichText` answers `null` for a user of another auth collection, an API key user, or a user without `preview`.
- The endpoints of editing on the page refuse a user without `editInline` with 403, and a body sent with another `Content-Type` than `application/json` with 415 instead of 400.
  `rich-text-value` and `media-options` also need update access to the document.
- With `inlineEditing`, the fields of a document the editor may read but not update are no longer framed and offer no **Edit**.
  Before, a click opened them in the admin, where they could not be changed.
- With `inlineEditing`, every top-level field of the collections and globals the plugin marks gets a `beforeChange` hook first in its list.
  It acts only during a save of `field-edit`, which now leaves every other stored value as it was instead of writing back what your `afterRead` hooks returned for it.

### Steps

1. Upgrade `payload` and every `@payloadcms/*` package to 3.90 or later, run the server on Node 22.22 or later, and install the guard: `pnpm add @focus-reactive/payload-plugin-guard @focus-reactive/payload-plugin-visual-editing`.
2. Add the plugin's entries to `src/access.policy.ts`, with gates for your own roles.
   If the project has no policy file yet, write it first as the [guide](../../docs/upgrading-to-guard.md#steps) describes.

   ```ts
   // src/access.policy.ts, inside defineAccessPolicy({ ... })
   plugins: {
     "visual-editing": { preview: isEditor, editInline: isEditor },
   },
   ```

   - `preview`: get a preview grant for a document the user may read, read its unsaved rich text with that grant, and have `readUnsavedRichText` answer them.
   - `editInline`: edit text, rich text and images on the page.
     Every save also needs update access to the document and the field.
3. Pass `access: accessPolicy.plugins["visual-editing"]` to `visualEditingPlugin`, and export the config wrapped: `export default withAccessPolicy(accessPolicy, buildConfig({ ... }))`.
4. No database migration is needed, because the plugin owns no collection or global.
5. Test again.
   The preview route without a signed-in admin user or the secret answers 401 and leaves draft mode off.
   `POST /api/visual-editing/field-edit` from a user without `editInline` answers 403.
   Then open Live Preview, type in a rich text field, and edit a text on the page as an editor.

## Upgrading from 1.7.1

Regenerate the import map with `payload generate:importmap`.
The plugin adds the new admin component `FormFocusSync` to the document controls, see [Following the form](#following-the-form).
Without it in the import map the admin fails to resolve the component.
The alternative is `syncScroll: false`, which leaves the component out.
Otherwise no config change is needed.
What changes with `inlineEditing` on:

- **A text that shows only part of its value opens in the admin.**
  The marker of a text value now also says how long the value is, three to five characters more for a value under a thousand characters.
  A click on a piece of a value the template split as it rendered it, such as the last `<span>` of a heading that puts accented words into an `<em>`, or on a value rendered with other text in one string, opens the field in the admin.
  It used to save that piece, or an empty text, as the whole field.
  A value the template changes in length as it renders it is no longer edited on the page.
  Pages rendered before the upgrade carry markers without the length and are edited as before until they render again.
- **A Live Preview page that has not yet heard which document the admin shows decides nothing.**
  Its targets keep the accent and a click opens the admin.
  Nothing is saved inline until the admin reports its form.
  A field of another document opens in the admin whether or not the `documents` endpoint answered.
  Its answer matters only with `otherDocuments: 'inline'`.
- **A page inside Live Preview never calls the API of Payload itself.**
  Its `documents`, `field-edit`, `media-options` and `rich-text-value` calls go through the admin window that frames it, which is signed in on the origin of the API.
  A protected preview deployment answers a cross-site call with a redirect.
  Without an admin window the page calls the API as before.
  Unsaved rich text rendering through `unsaved-rich-text`, which the preview grant authorises, still calls the API from the page.
- **A document with draft autosave reports its save from the stored document.**
  Once the admin holds the draft with a new `updatedAt`, it tells the page the draft was saved, once for each save, whichever of the stored document and Payload's report of the update comes first.
  The status then leaves "In the admin form, not saved yet" even when Payload's background autosave reports no update.
  An autosave the server refused tells the page nothing was saved.
- **A field of another document opens in the admin.**
  The header, the footer, a related document and every global are not part of the page's own document.
  A click opens them in the admin, in a new tab or their drawer, and the Live Preview tab stays.
  Pass `otherDocuments: 'inline'` to edit them on the page as before, saved at once as a draft of that document.
- **A target always shows a normal cursor while the mode is Hover or Always,** whatever cursor the site sets.
  A target edited on the page shows a text cursor, and one that opens in the admin shows a pointer.
  Each target carries `data-ve-mark="inline|admin|global"`, and the page root carries `data-ve-mode="hover|always"`, which is removed when Off.
  A site can switch off its own pointer effects with `html[data-ve-mode] .my-cursor { display: none }`.
- **Targets that open in the admin are drawn in amber for the page's own document and in teal for another document,** so the editor sees before the click where it goes.
  Pass `adminAccentColor` and `globalAccentColor` to change them.
- **Links do not navigate while the mode is Hover or Always.**
  A plain click on a link, such as a menu item, no longer leaves the page, whether a field marks it or not.
  A Cmd, Ctrl, Shift or middle click and buttons work as before.
  In Off the links work again, except in the Live Preview with `instantPreview`.
  There a same-origin link loads the URL `previewUrlOf` returns, and does nothing without it.
  `mailto:`, `tel:` and `download` links pass through, see [Links in the Live Preview](#links-in-the-live-preview).
- **The Edit badge names the document** of a target that is not the document of the open form.
  Pass `documentBadge: 'none'` to keep the badge as it was.
- **A save of another document in Live Preview refreshes the preview through Payload**, as a save in a drawer does.
  The admin reports it, and `onEdited` is not called for it, so the page refreshes once.
- **A link to a field of a row** carries `veKey` beside `veFocus`, and a custom `buildAdminEditUrl` is given the `key`.
- **Replace image in the frame of Live Preview opens the picker of the plugin**, as the pop-up window does, instead of Payload's list drawer in the admin.
  For the document of the open form the picker lists and uploads through the admin and the pick goes into the form, which holds it until the document is saved, as a pick in the drawer did.
  An admin of this version still opens its drawer for a page of an earlier version that asks for it.

## Upgrading from 1.4.0

No config change is needed, and nothing changes for a site that does not turn the new options on.

- **Rich text edited on the page needs two options.**
  It needs `inlineEditing` on the plugin and the page, and `richTextEditor` on `VisualEditing.Provider` or `mountVisualEditing`.
  Only a site that passes `richTextEditor` imports `./rich-text` and needs the [Lexical packages](#the-lexical-packages).
- **Regenerate the import map** when `inlineEditing` is on, because the admin gets a `RichTextEditReceiver`.
- **With both options on, a click into rich text edits it in place** instead of opening the field in the admin.
  The **Edit** badge still opens the field.

## Upgrading from 1.3.0

No config change is needed.
What looks different:

- **A violet accent instead of green.**
  Frames, the badge and the toggle use `accentColor`, violet by default.
  Pass `accentColor` to the provider or `mountVisualEditing` when the site itself is violet, and `accentTextColor` with a light one.
- **Frames instead of outlines.**
  The overlay no longer sets `outline` on the page's elements.
  It draws one rectangle per editable element in a layer above the page.
  A page style that relied on the overlay's inline `outline` has nothing to read any more.
  `[data-ve-target]` is still set on every edit target.
- **The toggle is a light card in the top right corner** instead of a dark bar in the bottom right, so a page that scrolls inside Live Preview cannot push it out of view.
  It can be dragged, and its modes run from Off to Hover to Always.
  Its place is kept in `localStorage` under `visual-editing-toggle-position`.
- **The focused field in the admin** is shown by its own border, which turns blue and pulses, instead of an overlay drawn around the label and the field.

## Upgrading from 1.2.0

Regenerate the import map.
The plugin adds `PreviewPageBridge` to every collection and global with Live Preview, and `OpenFormAnnouncer` to every collection and global it marks, both also with `instantPreview` off.
Without `OpenFormAnnouncer` in the import map a link with `?veFocus` waits 15 seconds before it focuses the field.

- **A click on a page served from another origin than the admin opens the field.**
  The admin used to accept clicks only from its own origin.
  It now also accepts them from the Live Preview window, on the origin of its URL.
- **The page no longer posts a click to any origin.**
  Without `adminOrigin` it posts to its own origin, as instant preview already did.
- **Draft reads over REST and GraphQL can be marked.**
  They are marked only with the `x-visual-editing` header and a signed-in user, see [Pages without React](#pages-without-react).
  Reads that do not send the header are unchanged.
- **With `instantPreview` on, the plugin adds two endpoints** under `/api/visual-editing/`, see [How the page is allowed to read the unsaved value](#how-the-page-is-allowed-to-read-the-unsaved-value).
  A grant issued before a deploy that changes how it is signed is refused once.
  The admin asks for a new one when the page asks again or within four minutes.
- **A draft page without the overlay loses its markers.**
  With the toggle on **Off** and instant preview off, or with `framedOnly` in a normal tab, the page used to keep every marker, and a script that splits text into characters rendered them as empty boxes.
  `VisualEditing.Overlay` and `mountVisualEditing` now remove them from the text, every attribute, the title and `<head>`, and put them back when they unmount.
  A script that reads marked text from the page after that sees clean text.
- **The meta tags of `<head>` lose their markers while the overlay runs**, like the title already did.
- **A structural rich text edit makes one render call, not one per structure.**
  `LiveRichText` and the rich text of `mountVisualEditing` wait 200 ms after a new structure before they start a call.
  Enter followed by typing used to start two calls in a row and showed the new text only after both.
- **A page without React renders a structural edit itself.**
  With `renderRichTextValue`, `mountVisualEditing` shows the new structure as the admin posts it and asks Payload 350 ms after the last one, see [Rendered on the page first](#rendered-on-the-page-first).
  Your `renderRichTextValue` now also runs on every structure, in the browser.
  A page that also passes `renderRichText` is checked through the `unsaved-rich-text` endpoint while it holds a grant, and through `renderRichText` otherwise.
  Print `richTextAttributes` again: its attribute now carries the `_meta` of the value and whether it holds references.
  Pass `optimistic: false` to keep the old behaviour.
- **An unsaved rich text read reads one field, not the whole document.**
  `readUnsavedRichText` and the `unsaved-rich-text` endpoint pass `select` with the top-level field that holds the rich text, so Payload no longer reads and populates every other field of the document for each structural edit.
  Collection and field `afterRead` hooks of your project see only that field during the read.
  A hook that needs another field, such as a slug or a sibling value, should pass `readWholeDocument: true` to `readUnsavedRichText` and set the plugin option `readWholeDocument: true` for the endpoint.
- **`LiveRichText` can render a structural edit on the page.**
  Pass your renderer as `renderValue` from a client module, and `payloadApi` to `VisualEditing.Provider` to check it through the endpoint instead of the action, see [Rendering on the page with `renderValue`](#rendering-on-the-page-with-rendervalue).
  Without `renderValue` nothing changes.
  `liveRichTextOf` now also returns the `_meta` of the value and whether it holds references.
  Spread its whole result into `LiveRichText`.
- **An element whose whole text is one marked field gets that field's `data-ve-*` attributes while the overlay runs.**
  A heading that a script of your site splits into words after the overlay found it stays an edit target and keeps its instant text.
  The overlay then writes the new value as plain text into it, which resets the split until the page reloads.
  The attributes are removed when the overlay unmounts.
  A CSS selector of your site on `[data-ve-path]` now also matches these elements.
- **Markers are about half as long.**
  A marker used to spell out the names of its properties and state the path of a row twice, about 1.6 KB of UTF-8 for a field in a row.
  It now holds the same identity as a short list.
  Upgrade the server and the frontend together.
  The overlay of this version reads both forms, and an overlay of 1.2.0 does not read the new one and leaves it in the text.
  Code of your own that decodes a marker with `vercelStegaDecode` gets the list.
  `stripMarkers` and `vercelStegaClean` work as before.
  A block name the page never shows still costs a marker in every block.
  Add `blockName` to `excludeFieldNames` to leave it out.
- **The client part of instant preview is on by default.**
  `instantPreview` of `VisualEditing.Provider` and `mountVisualEditing` used to be `false`.
  The admin still sends nothing unless the plugin option is on, so a site without the plugin option sees one difference.
  With the toggle on **Off** the overlay runs instead of the marker cleaner, which costs a few milliseconds more on a page with some hundred marked texts.
  Pass `instantPreview={false}` to keep the old behaviour.
- **`payloadApi` is `<adminOrigin>/api` when `adminOrigin` is set.**
  A page that names its admin origin and prints `richTextAttributes` or passes `renderValue` now asks the `unsaved-rich-text` endpoint without being given `payloadApi`.
  Pass `payloadApi` when your API is elsewhere, or an empty string to keep the page from asking.
- **The mode toggle lives in a shadow root.**
  Its element is `[data-ve-toggle]` on `<body>`, and its buttons and styles are inside its shadow root, so styles of the site no longer reach them and the toggle no longer inherits fonts or resets.
  `[data-ve-toggle-root]`, `[data-ve-toggle-btn]` and the `<style id="ve-toggle-styles">` element are gone, so a selector or a test of your own that used them finds nothing.
  Reach a button through `document.querySelector('[data-ve-toggle]').shadowRoot`.
  The buttons are `button[data-mode]` with `role="radio"`.
- **`isSlug` and `isHash` exclude less, so more values are marked.**
  `isSlug` now needs a letter.
  `8-10` and `10-20-30` are marked, and `top-10` and `a-1` still are not.
  `isHash` now needs a value without white space.
  `#1 in the ranking` is marked, and `#demo` and `#` still are not.
  A project that passes its own `excludeValues` with these two gets the new behaviour.
  Write your own predicate to keep the old one.
- **All peers are optional, and `react` and `react-dom` accept `^18.2.0` again.**
  The Payload app still needs `payload`, `@payloadcms/ui` and React 19.
  A site that installs the package only for `./dom` gets none of them, and a site that keeps React 18 for something else can install it.

## Upgrading from 1.1.1

No config change is needed.
Regenerate the import map when you turn `instantPreview` on, because it adds `InstantPreviewBroadcaster` and `OpenFormAnnouncer`.

In the peer dependencies, `react` is narrowed from `^18 || ^19` to `^19`, `react-dom ^19` is a new peer, and `next` is no longer a peer.
A project on React 18 could not run the admin of Payload 3 anyway, because `@payloadcms/ui` 3.79 requires React 19.

Globals:

- **A Local API draft read of a global is marked at every `depth`.**
  The plugin used to take the draft flag of a global read from `req.query`, so `payload.findGlobal({ slug, draft: true })` was marked only when a populated relationship happened to set the flag.
  It now takes it from the `draft` argument of the read, through a `beforeOperation` hook that replaces the `beforeRead` hook globals had.
- **A published read is never marked by another read.**
  Only the read's own request can mark it, with `draft: true` through the Local API, or with `context: { visualEditing: true }`, which marks any read.
  Whether a read is marked is decided for that operation alone.
  A read inside it cannot mark it, such as a population or a read in an access function or a hook, also of the same collection or global, also one that fails.
  A read beside it on the same `req`, or a `context` object shared between calls, cannot mark it either.
  Version reads of collections and globals are not marked unless they pass `context: { visualEditing: true }`.
  A Local API read of a global without `draft: true` is not marked even inside a request whose URL has `?draft=true`.
- **One case leaves a draft read unmarked.**
  It is a draft and a published read of the same global that run at the same time on one `req`.
  Both come back without markers.
  Read them one after the other, or on separate requests, to get the markers of the draft read.
- **Collections get two hooks less.**
  Markers and `_meta` of a collection read are written in one `afterOperation` hook.
  The plugin no longer adds `beforeOperation` and `afterRead` hooks to collections.
  A collection `afterRead` hook that a later plugin or config adds after this one no longer sees the `_meta` of a draft read.

Markers:

- **Populated documents carry one marker per text.**
  Text below the top level of a populated document, in groups, array rows and blocks, and all text of a document in a `hasMany` field, used to carry two markers in one string.
  The first was its own, which the overlay read, and the second had a path through the outer document, such as `related.list.0.label`.
  The second one is gone and those strings are shorter.
  Click-to-edit behaves as before.
- **Populated documents of skipped collections are not marked.**
  Some of their text used to be marked as a field of the outer document, such as `author.links.0.label` on the page, a path that does not exist there.
  The `_meta` on the populated document, which addresses the relationship field, is still there.
- **Any document nested in a skipped one loses its `_meta`.**
  When a page populates a skipped author that populates a page, an upload or any other document, the nested document used to carry a `_meta` with a path of the outer page, such as `author.favourite`.
  It has none now, so `withVisualEditingPath` returns `{}` for it.
  Text of a marked collection is still marked as its own.
- **`hasMany` relationships and uploads.**
  Each populated document now has a `_meta` that addresses the field, such as `gallery`.
  There was none, so `withVisualEditingPath(page.gallery[0])` used to return `{}`.
- **Fields with several `relationTo`.**
  The `_meta` on the `value` of an upload had the path `image.value`, which the admin could not focus.
  It is `image` now.
  The `value` of a relationship had no `_meta` and has one now.
  Every entry of a `hasMany` field is a `{ relationTo, value }` object and carries the `_meta` of the field at every `depth`, also at `depth: 0`, where `value` is an id.
- **Fields the editor cannot reach.**
  Fields with `hidden: true` or `admin.disabled` are no longer marked.
  `admin.hidden` and `admin.readOnly` already were not.
  A string that its own group, row or block does not make editable used to get the marker of a text field with the same name further up, so `internal.label` opened `label`.
  Such a string is text in a hidden, read-only or excluded group, text in a block the config does not know, or the value of a `select`.
  It has no marker now.
  A field named `apiKey` is no longer marked.
- **Blocks declared through `blockReferences`.**
  Their text had no marker, or the marker of a top-level field of the same name.
  It is now marked with its own path, such as `sections.0.quote`, at every level of nesting.
- **Version reads that pass `context: { visualEditing: true }`.**
  The version of a collection version read is now marked like a document read of its parent.
  Text in rows and blocks gets markers, rich text, relationship and upload values get a `_meta`, and every marker states the id of the parent document.
  Before, only its top-level text was marked, without a document id on SQL adapters.
- **`blockName`.**
  Still marked, except for a block with `admin.disableBlockName`.
  A click now focuses the name input in the block header.
- **Reads with `locale: 'all'`.**
  A localized text at the top level had no marker, and rows of a localized array lost their index, as in `list.label`.
  Localized values are now marked at every depth with the path of a single-locale read plus `locale`.
  The `_meta` of a localized rich text, upload or relationship moved from the object that holds the locales to the value of each locale and states `locale`.
  `withVisualEditingPath` writes it as `data-ve-locale`.
- **Otherwise unchanged while `instantPreview` is off.**
  With the option on:
  - Fields inside array rows and blocks also state a `key`, the path with row ids instead of indexes.
    For a rich text field in a row it is on the `_meta`, and `withVisualEditingPath` writes it as `data-ve-key`.
  - The text nodes of rich text carry markers, see [Markers in rich text](#markers-in-rich-text).
    Check code that reads rich text from draft reads and clean it with `stripMarkers`.
  - Upgrade the server and the frontend together.
    An overlay of 1.1.1 or earlier does not know these markers and leaves them in the text of the page, where they end up in copied text.

  - The plugin adds the key `"@focus-reactive/payload-plugin-visual-editing/schemaCache"` to `config.custom`, next to your own keys.
    `readUnsavedRichText` reads it from there, so it must survive a later plugin or config that replaces `custom`.
    Such a plugin or config must spread the `custom` it gets.
    Without the key `readUnsavedRichText` reads nothing and logs one warning.
    With the option off, `config.custom` is left as it is.
  - Collections and globals get one more `beforeRead` hook.
    It does nothing unless `readUnsavedRichText` made the read.
    Structural edits of rich text reach the preview before the save only where you add [`LiveRichText`](#unsaved-rich-text-structure).
    Every other page behaves as before.

Overlay:

- **Edit targets follow the page.**
  A target is bound again when React renders another field or document into the same element.
  An element that leaves the overlay, or a wrapper that loses its `data-ve-*` attributes, loses its frame and badge.
- **Click-to-edit after a row move, with `instantPreview`.**
  Between a move in the form and the refresh, a click opens the row that was clicked, not the row that now has its index.
  A rich text wrapper does the same through its `data-ve-key`.
  For this the plugin adds an `OpenFormAnnouncer` to the document controls of every collection and global it marks, with or without Live Preview.
  It renders nothing and tells the bridge which row ids the open form has.
  It is now added with `instantPreview` off as well, because a link with `?veFocus` waits for it.

## Caveats

- **Click-to-edit works across origins only from the Live Preview.**
  The admin accepts a click from its own origin, and from the Live Preview iframe or the window it opens, on the origin of the Live Preview URL.
  Pass `adminOrigin` to the page.
  A page on another origin that has no admin window behind it, such as one opened from a bookmark, opens the field in a new admin tab.
  A click posted from any other window on another origin is ignored.
- **`target="_blank"` must not carry `noopener`** when you open the frontend from the admin in a new tab.
  The overlay talks to `window.opener`.
  The Live Preview iframe is not affected.
- **`slug` is never marked.**
  Zero-width characters in a slug end up in URLs.
- **A value that starts to match `excludeValues`**, such as a heading that becomes `hello-world`, is rendered without a marker.
  The overlay stops patching that text node and does not write an earlier value back.
  Click-to-edit and instant preview return with the next marked render.
- **Do not transform marked text on the server and write it back**, see [Enrichment modes](#enrichment-modes).

## FAQ

### How do I add click-to-edit to Payload Live Preview?

Follow [Quick start](#quick-start).
Install the plugin and the guard, grant `preview` and `editInline` in your access policy and register `visualEditingPlugin`.
Read drafts with `context: { visualEditing: draft }`, and wrap the frontend layout in `VisualEditing.Provider` and `VisualEditing.Overlay`.
Then open Live Preview, set the toggle to **Hover** or **Always** and click a framed element.

### Can the Live Preview show my changes before I save?

Yes, with `instantPreview: true`.
Text typed in `text`, `textarea` and `email` fields, and text typed inside existing rich text, appears on the same keystroke.
Structural rich text edits need [`LiveRichText`](#unsaved-rich-text-structure).
Other field types wait for the save, see [What waits for the save](#what-waits-for-the-save).

### Does it work without React, for example with Vue, Svelte or a static site generator?

Yes.
The page reads drafts over REST or GraphQL with the `x-visual-editing` header and mounts `mountVisualEditing` from `@focus-reactive/payload-plugin-visual-editing/dom`.
See [Pages without React](#pages-without-react).

### Can editors edit text directly on the page?

Yes, with `inlineEditing: true` on the plugin and `inlineEditing` on the page.
Text, images and, when the site passes `richTextEditor`, rich text are edited in place and saved into the draft.
See [Editing on the page](#editing-on-the-page).

### Do the markers end up in my published content?

No.
Only draft reads that ask for markers get them, and published reads have none.
A `beforeChange` hook removes intact markers from every write.
Do not transform marked text on the server and write it back, see [Enrichment modes](#enrichment-modes).

### Can I click a header or footer that comes from a global?

Yes.
A global or another document read in the same preview with markers is framed in teal and by default opens in the admin.
With `otherDocuments: 'inline'` it is edited on the page and saved as a draft of that document.
See [Fields of other documents](#fields-of-other-documents).

## Contributing

See [`CLAUDE.md`](./CLAUDE.md) for where things are, the rules that are easy to break and how to test.

## Ideal CMS and more plugins

This plugin is maintained by [FocusReactive](https://focusreactive.com/) in the [payload-plugins repository](https://github.com/focusreactive/payload-plugins), together with other plugins for Payload CMS.
[Ideal CMS](https://focusreactive.com/ideal-cms/) is a Payload CMS starter that comes with most of these plugins set up.
Create a project with `npx create-ideal-cms my-app`.

## License

MIT
