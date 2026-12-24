# SEO analysis for Payload CMS

`@focus-reactive/payload-plugin-seo`

[seo analysis demo](https://github.com/user-attachments/assets/5e919329-f2cf-4ffa-8221-e21e11fad3c7)

This plugin runs [Yoast](https://github.com/Yoast/wordpress-seo) SEO and readability analysis live in the [Payload CMS](https://payloadcms.com/) v3 document editor, for Payload + Next.js projects.
A drawer checks the focus keyphrase, on-page SEO, readability and inclusive language, and shows a Google search-result preview, all in the browser on the unsaved form values.
It adds no fields to your documents.

Setting up with an AI agent? Give it [this prompt](https://github.com/focusreactive/payload-plugins/blob/main/packages/payload-plugin-seo/AI_SETUP.md).

## Features

- **SEO drawer in the editor.** A button in the document toolbar of each configured collection opens a drawer with seven tabs: Keyphrase, On-page SEO, Readability, Inclusive, Content vitals, Search result preview and Internal links.
  The last tab needs the keyphrase index.
  A colored dot on the button shows the overall status: good, warn or bad.
- **Analysis on unsaved values.** The drawer reads the current form values, takes the title, meta description and slug from dot-paths you configure, and reruns the Yoast engine in the browser about one second after the form changes while the drawer is open.
  With the drawer closed, the score badge refreshes on load, when the drawer opens and after each save.
- **A content extractor per collection.** You register one content extractor per collection that turns the raw form values into `ContentNode[]`.
  The plugin serializes the nodes to HTML for Yoast and makes no assumptions about your blocks, relationships or links.
- **Up to five keyphrases per document.** One focus keyphrase feeds the overall score, and up to four related keyphrases are scored alongside it for reference, each with its own synonyms.
- **Shared keyphrase index.** By default the plugin stores keyphrases per document and locale in a hidden, locked `seo-keyphrases` collection, so every editor sees the same set.
  The "already used on" notice and the internal link suggestions read from the index.
- **AI-generated meta title and description.** `seoTextField` adds a length meter, a status pill and an optional Generate button that calls OpenAI, and it can fill an empty field on publish.
- **Configurable thresholds.** `thresholds` changes the bands of the checks that show a gauge, such as keyphrase density, text length and title width.
- **Localized analysis and admin UI.** `supportedLocales` loads Yoast language packs on demand.
  The drawer UI ships in English and Czech, and `translations` adds or overrides strings.

## Requirements

- `payload ^3.90.0`, `@payloadcms/next ^3.90.0`, `@payloadcms/ui ^3.90.0`, `@payloadcms/richtext-lexical ^3.90.0`, `lucide-react ^0.469.0`.
- `next ^14 || ^15` and `react`/`react-dom ^18 || ^19` are optional peers.
- Node 22.22 or later.
- [`@focus-reactive/payload-plugin-guard`](../payload-plugin-guard/README.md), with the config wrapped in `withAccessPolicy`.

The Yoast engine (`yoastseo`, `@yoast/search-metadata-previews`) ships as a direct dependency.
You do not install it yourself, but you need to transpile the two UI packages, as [step 4](#step-4-transpile-the-yoast-ui-packages) shows.

## Quick start

```bash
pnpm add @focus-reactive/payload-plugin-seo @focus-reactive/payload-plugin-guard
```

### Step 1: grant the capabilities in your access policy

The plugin runs on [`@focus-reactive/payload-plugin-guard`](../payload-plugin-guard/README.md).
Your project's access policy names who holds each of the plugin's capabilities and locks the keyphrase collection:

```ts
// src/access.policy.ts
import { defineAccessPolicy, gate, nobody } from "@focus-reactive/payload-plugin-guard";

const isEditor = gate(
  ({ req }) => req.user?.collection === "users" && (req.user.roles ?? []).includes("editor")
);

export const accessPolicy = defineAccessPolicy({
  collections: {
    // ...every collection and global of your config
    "seo-keyphrases": { create: nobody, read: nobody, update: nobody, delete: nobody },
  },
  plugins: {
    seo: { viewKeyphrases: isEditor, editKeyphrases: isEditor, generate: isEditor },
  },
});
```

Leave out the `seo-keyphrases` entry when you set `keyphraseIndex: false`.
See [Access and capabilities](#access-and-capabilities) for what each capability allows.

### Step 2: register the plugin

```ts
// payload.config.ts
import { buildConfig } from "payload";
import { withAccessPolicy } from "@focus-reactive/payload-plugin-guard";
import { seoPlugin } from "@focus-reactive/payload-plugin-seo";
import { accessPolicy } from "./access.policy";

export default withAccessPolicy(
  accessPolicy,
  buildConfig({
    plugins: [
      seoPlugin({
        collections: [
          {
            slug: "pages",
            fields: {
              seoTitle: "seoTitle",
              metaDescription: "metaDescription",
              slug: "slug",
            },
            // Required: register a matching extractor (see "Content Extraction").
            extractContentPath: "@/seo/extractPageContent#default",
          },
        ],
        site: {
          name: "My Site",
          baseUrl: process.env.NEXT_PUBLIC_SERVER_URL ?? "http://localhost:3000",
        },
        supportedLocales: ["en", "de", "fr", "es"],
        access: accessPolicy.plugins.seo,
      }),
    ],
  })
);
```

### Step 3: import the admin styles

The drawer's components import their compiled CSS.
The package also ships it at `./admin.css`, so you can import it in your admin stylesheet:

```scss
/* app/(payload)/custom.scss */
@import "@focus-reactive/payload-plugin-seo/admin.css";
```

### Step 4: transpile the Yoast UI packages

`@yoast/search-metadata-previews` and `@yoast/components` ship CSS inside `node_modules`.
Next.js and Turbopack process that CSS only for packages listed in `transpilePackages`:

```js
// next.config.mjs
/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ["@yoast/search-metadata-previews", "@yoast/components"],
};

export default nextConfig;
```

### Step 5: write and register a content extractor

This step is required.
[Content extraction](#content-extraction) describes it.

## How it works

```
Document editor (configured collection)
        │
        ▼
[ SeoButton ]  ← injected into admin.components.edit.beforeDocumentControls
        │  click
        ▼
   SEO Drawer (client-only)
        │
        ├─ read live form values (title, description, slug, keyphrase)
        ├─ run your registered extractor(values, ctx, toolkit)
        │     └─ toolkit.resolveDocs(): parallel, projected /api/{collection} fetches
        ├─ extractor returns ContentNode[] → plugin serializes to HTML
        ▼
   Yoast engine (in browser): Paper + EnglishResearcher + SeoAssessor
        │
        ▼
   Tabs: Keyphrase · On-page SEO · Readability · Inclusive · Content vitals · SERP preview
```

While the drawer is open, the analysis reruns about one second after the form values change.
While it is closed, the score badge refreshes on load, when the drawer opens and after each save.
The drawer writes no document data.
It only reads the editor's current state.
Keyphrases are stored on the server by the [keyphrase index](#keyphrase-index), or kept in the browser with `keyphraseIndex: false`.

## Configuration reference

### Plugin options

```ts
interface SeoPluginOptions {
  /** Who holds each capability, usually `accessPolicy.plugins.seo`. Required. */
  access: { viewKeyphrases: Gate; editKeyphrases: Gate; generate: Gate };
  /** Skip injection entirely. Default: false */
  disabled?: boolean;
  /** Collections to attach the SEO drawer to. At least one is required. */
  collections: SeoCollectionConfig[];
  /** Site identity used in the SERP preview and permalink. */
  site?: SeoSiteConfig;
  /** Locale codes whose Yoast language packs may be loaded. Default: ['en'] */
  supportedLocales?: string[];
  /** Override or add UI strings per admin language (see "Admin language"). */
  translations?: Translations;
  /** Store keyphrases on the server and enable the "already used on" notice and the
   *  Internal links tab. Adds the `seo-keyphrases` collection. Set to false to keep
   *  keyphrases in the browser (localStorage) only. Default: true */
  keyphraseIndex?: boolean;
  /** Bands of the checks that show a gauge (see "Thresholds"). Default: the Yoast values. */
  thresholds?: SeoThresholds;
  /** AI generation for `seoTextField` (see "Generated SEO fields"). Off without `apiKey`. */
  generation?: SeoGenerationConfig;
}
```

### SeoCollectionConfig

```ts
interface SeoCollectionConfig {
  /** Collection slug to attach the drawer to. */
  slug: string;
  /** Dot-paths telling the plugin which fields hold the title / meta description / slug. */
  fields?: SeoFieldPaths;
  /**
   * REQUIRED. Lookup key for a registered ContentExtractor - the only content path;
   * there is no built-in walker. Set it to the same string you pass as the key in
   * registerContentExtractors(). Convention: the module path of the extractor file,
   * e.g. "@/collections/Page/extractPageContent#default". The extractor runs in the
   * browser on the raw form values and returns ContentNode[]. See "Content Extraction".
   *
   * A collection whose extractContentPath is missing/empty is dropped at plugin init
   * (with a warning); if no collection has a valid extractContentPath the plugin no-ops.
   * If the key is set but not registered at runtime, content analysis for that collection
   * is empty (a one-time console error is logged) - there is no built-in fallback.
   */
  extractContentPath: string;
  /**
   * Server-only. Public URL of a document, used by link suggestions when
   * `keyphraseIndex` is on. Return null when the document has no public URL.
   */
  resolveUrl?: (args: { doc: Record<string, unknown>; locale: string; req: PayloadRequest }) =>
    string | null | Promise<string | null>;
}
```

### SeoFieldPaths

```ts
interface SeoFieldPaths {
  /** Dot-path to the SEO title. Falls back to the collection's useAsTitle / `title`. */
  seoTitle?: string;
  /** Dot-path to the meta description. Absent → meta-description checks are disabled
   *  and the SERP snippet shows no description. */
  metaDescription?: string;
  /** Dot-path to the slug. Default: 'slug' */
  slug?: string;
}
```

Dot-paths support nesting, for example `"meta.description"` or `"content.body"`.
Body content is not configured here.
Your registered extractor produces it, as [Content extraction](#content-extraction) describes.

### SeoSiteConfig

```ts
interface SeoSiteConfig {
  /** Site name shown in the SERP preview. */
  name?: string;
  /** Base URL used to build the permalink in the SERP preview. */
  baseUrl?: string;
  /** Favicon shown in the SERP preview. */
  faviconUrl?: string;
}
```

## Content extraction

Your app owns content extraction.
You register one `ContentExtractor` per collection.
The plugin makes no assumptions about your document schema, relationships, link types, or URL construction.
It hands your extractor the raw values plus a small, generic toolkit, and serializes whatever `ContentNode[]` you return.

### The `ContentNode` intermediate representation

The plugin represents page content as a flat array of typed nodes before serializing to HTML.
This is the `ContentNode` union exported from `@focus-reactive/payload-plugin-seo/content`:

```ts
type ContentNode =
  | { type: "heading"; level: 1 | 2 | 3 | 4 | 5 | 6; text: string }
  | { type: "paragraph"; text: string }
  | { type: "link"; href: string; text: string }
  | { type: "image"; src: string; alt?: string }
  | { type: "video"; src: string; poster?: string }
  | { type: "html"; html: string }; // lexical-converted or raw HTML escape hatch
```

The plugin serializes the nodes to HTML for the Yoast engine.
Extractors produce `ContentNode[]` and never build HTML strings.

### Builder helpers

The `/content` subpath exports pure builder functions.
Each helper returns `null` for empty or missing input, and `compact` drops the nulls, so you can build sparse arrays and clean them in one pass.
The same helpers are also handed to your extractor as `toolkit.helpers`, so you can use either the imports or the injected object.

```ts
import {
  heading, // heading(level: 1|2|3|4|5|6, text?: string | null): ContentNode | null
  paragraph, // paragraph(text?: string | null): ContentNode | null
  link, // link(href?: string | null, text?: string | null): ContentNode | null
  image, // image(src?: string | null, alt?: string | null): ContentNode | null
  video, // video(src?: string | null, poster?: string | null): ContentNode | null
  richText, // richText(lexicalValue: unknown): ContentNode | null  (lexical → HTML; null when empty)
  html, // html(raw?: string | null): ContentNode | null
  compact, // compact(nodes: (ContentNode | null | undefined)[]): ContentNode[]
} from "@focus-reactive/payload-plugin-seo/content";
import type {
  ContentNode,
  HeadingLevel,
} from "@focus-reactive/payload-plugin-seo/content";
```

### The extractor contract

```ts
type ContentExtractor = (
  values: Record<string, unknown>, // RAW form values; relationship/upload fields are ids
  ctx: ExtractContext, // { locale?: string; apiRoute?: string }
  toolkit: ExtractToolkit, // { resolveDocs, helpers }
) => ContentNode[] | Promise<ContentNode[]>;

interface ExtractToolkit {
  resolveDocs: (queries: DocQuery[]) => Promise<DocStore>;
  helpers: ContentHelpers; // heading, paragraph, link, image, video, richText, html, compact
}

interface DocQuery {
  collection: string;
  ids: (string | number)[];
  select?: string[]; // field projection → ?select[field]=true
  depth?: number; // relationship population → ?depth=N (default 0)
}

interface DocStore {
  get(collection: string, id: string | number): Record<string, unknown> | undefined;
}
```

Your extractor:

- Receives the raw, unsaved form values.
  Relationship and upload fields hold ids, id arrays or `{ relationTo, value }` objects, not populated documents.
  The plugin does not populate them.
- Collects the referenced ids and builds any links and URLs.
  The plugin makes no assumptions about your link types, such as internal references or custom URLs.
  You decide what to fetch and how to turn it into a node.
- Uses `toolkit.resolveDocs(queries)` to fetch referenced and upload documents.
  You pass one query per collection with the `ids` you collected, an optional `select` projection with only the fields you need, and `depth`.
  All queries run in parallel.
  Read results with `store.get(collection, id)`.
- Returns `ContentNode[]` built with the helpers, and the plugin serializes it.

```ts
// src/collections/Page/extractPageContent.ts
import { heading, image, paragraph, richText } from "@focus-reactive/payload-plugin-seo/content";
import type {
  ContentExtractor,
  DocStore,
} from "@focus-reactive/payload-plugin-seo/content";

const extractPageContent: ContentExtractor = async (values, _ctx, { resolveDocs, helpers }) => {
  const blocks = (values as { blocks?: Record<string, unknown>[] }).blocks ?? [];

  // 1. Collect the ids you care about from the RAW values (you know your schema).
  const mediaIds = blocks.flatMap((b) => (typeof b.image === "number" ? [b.image] : []));

  // 2. Fetch them - one parallel request per collection, projected to only the fields you need.
  const docs: DocStore = await resolveDocs([
    { collection: "media", ids: mediaIds, select: ["url", "alt", "mimeType"] },
  ]);

  // 3. Build the Intermediate Representation.
  return helpers.compact(
    blocks.flatMap((b) => {
      const media = typeof b.image === "number" ? docs.get("media", b.image) : undefined;
      return [
        heading(2, b.title as string),
        paragraph(b.subtitle as string),
        image((media as { url?: string })?.url, (media as { alt?: string })?.alt),
        richText(b.content),
      ];
    }),
  );
};

export default extractPageContent;
```

### The registry: why it exists and how to use it

Payload 3.84 has no client-side import map.
`admin.dependencies` resolves path strings to functions on the server only, and a resolved function cannot pass from server to client as a prop.
Because the Yoast analysis runs live in the browser, Payload cannot resolve `extractContentPath` on the client.

The plugin solves this with a registry stored on `globalThis`.
`extractContentPath` in the config is the lookup key.
Your app registers the function under the same key in a client module that the admin mounts.
The registry uses `globalThis` instead of a module-level `Map`, so the key and the function resolve to the same instance across separate bundle chunks.

**Step 1: set the lookup key `extractContentPath` in the plugin config.**

```ts
// payload.config.ts (or your plugins file)
import { seoPlugin } from "@focus-reactive/payload-plugin-seo";

seoPlugin({
  collections: [
    {
      slug: "page",
      fields: {
        seoTitle: "meta.title",
        metaDescription: "meta.description",
        slug: "slug",
      },
      extractContentPath: "@/collections/Page/extractPageContent#default",
    },
  ],
});
```

**Step 2: create a client registrar component.**

```tsx
// src/providers/SeoExtractorRegistrar.tsx
"use client";

import { registerContentExtractors } from "@focus-reactive/payload-plugin-seo/content";
import type { ReactNode } from "react";

import extractPageContent from "@/collections/Page/extractPageContent";

// registerContentExtractors runs once when this module loads in the admin bundle.
// The key must exactly match the extractContentPath string in your plugin config.
registerContentExtractors({
  "@/collections/Page/extractPageContent#default": extractPageContent,
});

export function SeoExtractorRegistrar({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

export default SeoExtractorRegistrar;
```

**Step 3: mount the registrar as an admin provider.**

```ts
// payload.config.ts
export default buildConfig({
  admin: {
    components: {
      providers: ["/providers/SeoExtractorRegistrar"],
    },
  },
  // ...
});
```

If `extractContentPath` is set but the function is not registered, for example because the provider is missing, the plugin logs a one-time console error and content analysis for that collection is empty.
There is no built-in fallback.

### The URL in the search-result preview

By default the search-result preview shows `site.baseUrl` followed by `/<slug>`.
That is wrong for a nested page (`/services/web`, not `/web`), a blog post (`/blog/<slug>`) or a locale prefix.
Register a preview path resolver per collection slug in the same client module, and the preview shows `site.baseUrl` followed by the path it returns:

```ts
import { registerPreviewPathResolvers } from "@focus-reactive/payload-plugin-seo/content";

registerPreviewPathResolvers({
  // `values` are the unsaved form values, `locale` the locale being edited.
  pages: (values, { locale }) => buildPagePath(values, locale), // "/es/services/web"
  posts: (values, { locale }) => buildPostPath(values.slug, locale), // "/blog/my-post"
});
```

The resolver runs in the browser on every analysis, on the unsaved form values.
It may return a promise, for example to read the path of a parent page that the form does not hold.
Cache what it fetches.
Return `null` or `undefined` to fall back to `/<slug>`.
The plugin logs a thrown error and falls back the same way.
A collection without a resolver shows `/<slug>`.

### Limitation: links and uploads embedded inside richText

`helpers.richText(value)` serializes the Lexical tree to HTML as it is.
The plugin does not resolve internal-link nodes and upload nodes inside rich text body content.
Their `href`s and `src`s stay as the Lexical tree has them, so the plugin needs no knowledge of your schema.
To resolve them, walk the Lexical tree in your extractor, collect the referenced ids, fetch them with `resolveDocs`, and rewrite the nodes before you build the `ContentNode[]`.
The tree has the standard Payload Lexical structure.

## Generated SEO fields

`seoTextField` is an optional utility that adds AI-assisted generation inside a Payload text field.
Import it from `@focus-reactive/payload-plugin-seo/fields` and add it anywhere in a collection's `fields` array.
It returns a standard Payload `text` field with a field component that shows a length meter, a status pill and an optional **Generate** button.

### Usage

```ts
// payload.config.ts (or a separate collection file)
import { seoPlugin } from "@focus-reactive/payload-plugin-seo";
import { seoTextField } from "@focus-reactive/payload-plugin-seo/fields";

const MyCollection = {
  slug: "pages",
  fields: [
    {
      name: "meta",
      type: "group",
      fields: [
        seoTextField({
          name: "title",
          kind: "title",
          label: "Meta Title",
          localized: true,
          showButton: true,         // Mode 2: on-demand Generate button
          generateOnPublish: true,  // Mode 1: auto-fill on publish when empty
        }),
        seoTextField({
          name: "description",
          kind: "description",
          label: "Meta Description",
          localized: true,
          showButton: true,
          generateOnPublish: true,
        }),
      ],
    },
  ],
};
```

Both modes can be active on the same field at the same time.

### `seoTextField` options

```ts
interface SeoTextFieldOptions {
  /** Field name - passed straight to the underlying Payload text field. */
  name: string;
  /**
   * "title" or "description".
   * Drives the generation prompt, the default target range, the measurement unit, and the
   * rendered input/field type:
   *   title       → single-line `text` field; pixel-width measurement (Yoast heuristic)
   *   description → multi-line `textarea` field; character-count measurement
   */
  kind: "title" | "description";
  /** Human-readable label shown in the admin UI. */
  label?: string;
  /** Mark the field as required. */
  required?: boolean;
  /** Enable per-locale storage. */
  localized?: boolean;
  /** Standard Payload field admin overrides. */
  admin?: Record<string, unknown>;
  /**
   * Mode 2 - render a black-shade Generate button in the field's label row.
   * Clicking it calls the generation endpoint using the current (unsaved) page content.
   * Works on new/unsaved documents.
   * Default: false.
   */
  showButton?: boolean;
  /**
   * Mode 1 - on publish, auto-fill the field from page content ONLY when it is empty.
   * A manual value is never overwritten.
   * Shows a small "generated on publish" tooltip icon next to the label.
   * Default: false.
   */
  generateOnPublish?: boolean;
  /**
   * Override the target length window. Missing numbers follow the plugin `thresholds`:
   * title → 400 px to `titleWidth.max` (600); description → `metaDescriptionLength` (120-156 chars).
   */
  range?: { min?: number; max?: number };
}
```

The field renders like a native Payload text field, with a length meter and a status pill below the input.
The meter counts pixels for a title and characters for a description.
The pill shows **Too short**, **Good** or **Too long** the way the drawer scores it.
A description of `min` characters or fewer is too short and one over `max` is too long.
A title is too long over `max` and too short only below a `min` the field sets in its own `range`.
Otherwise the title `min` is only the lower end of the generation target, because Yoast scores narrower titles as good.
The plugin throws when Payload starts if a field's `range`, filled in from `thresholds`, ends up with `min` not below `max`.

### Generation endpoint and OpenAI config

Generation is on only when the plugin options carry an OpenAI key in `generation.apiKey`.
The plugin does not read `OPENAI_API_KEY` or any other environment variable on its own, so pass the key explicitly.
With a key, the plugin registers `POST {apiRoute}/seo/generate`, and `seoTextField` fields with `showButton` or `generateOnPublish` use it.

```ts
seoPlugin({
  collections: [/* ... */],
  access: accessPolicy.plugins.seo,
  generation: {
    /** OpenAI API key. Required for generation; it stays on the server. */
    apiKey: process.env.OPENAI_API_KEY,
    /** OpenAI model. Default: "gpt-4o-mini". */
    model: "gpt-4o-mini",
    /** Maximum characters of page content sent to the model. Default: 6000. */
    maxContentChars: 6000,
    /** Override the system prompt used for title generation. */
    titlePrompt: "Write an SEO meta title...",
    /** Override the system prompt used for description generation. */
    descriptionPrompt: "Write an SEO meta description...",
  },
});
```

Without a key, generation is off: there is no endpoint, the Generate button is hidden and the on-publish hook does nothing.

Who may generate:

- The Generate button shows only for users who hold the `generate` capability, looked up from `GET {apiRoute}/seo/capabilities`.
- The endpoint answers `401` without a user, `403` for a user outside the admin user collection or without `generate`, and `403` when the user may not update the document.
  For a document that is not saved yet, the user needs the right to create one in the collection.
- The request body is `{ kind, contentHtml, collection, id?, locale?, range: { min, max, unit } }`, JSON only and at most 1 MiB.
  `collection` must be one of the plugin's collections, `locale` one of the config's locales (`localization.localeCodes`, or `supportedLocales` without localization), and `range` whole numbers from 1 to 2000 with `unit` `px` or `char`; anything else gets `400`.
- Each user may generate 20 times a minute, counting the Generate button and publishing together.
  After that the endpoint answers `429`, and publishing leaves the field empty.
- A failure at OpenAI is logged on the server and answered with `502` and a generic message.
- The request goes to `api.openai.com` only, through the guard's `safeFetch`, with a 30 second timeout.

The plugin sends the active document locale to the endpoint and includes it in the prompt.

### Extractors for generation

**Mode 2 (button)** reuses the `extractContentPath` extractor already configured for the analysis drawer.
It needs no extra registration, because the button calls the same client-side extractor.

**Mode 1 (on-publish)** runs server-side and requires a `serverExtractContent` function on the collection's plugin config.
It follows the same `ContentExtractor` contract, but receives a Local-API-backed `resolveDocs` and the document being saved.

On publish, the plugin generates only when the document is saved by a user of the admin user collection who holds the `generate` capability.
A document saved without a user, for example by a script or a seed through the Local API, gets no generated text and nothing is sent to OpenAI.
`resolveDocs` reads with that user's rights, so a related document the user cannot read never reaches the prompt.

```ts
// src/collections/Page/extractPageContent.server.ts
import type { ContentExtractor } from "@focus-reactive/payload-plugin-seo/content";

export const serverExtractPageContent: ContentExtractor = async (
  values,
  _ctx,
  { resolveDocs, helpers },
) => {
  // values = the document being saved (same shape as the client-side extractor)
  // resolveDocs = Local API-backed, with the rights of the user who publishes
  return helpers.compact([
    helpers.heading(1, values.title as string),
    // … rest of your extraction logic
  ]);
};
```

```ts
// payload.config.ts
import { serverExtractPageContent } from "@/collections/Page/extractPageContent.server";

seoPlugin({
  collections: [
    {
      slug: "page",
      fields: { seoTitle: "meta.title", metaDescription: "meta.description", slug: "slug" },
      extractContentPath: "@/collections/Page/extractPageContent#default", // client (button + drawer)
      serverExtractContent: serverExtractPageContent,                       // server (on-publish)
    },
  ],
  generation: { /* ... */ },
});
```

Because the extractor only reads ids and calls the injected `resolveDocs`, the same function body may serve both client and server unchanged.
Export it twice, or re-export it from a shared file.

The plugin registers the `SeoClientConfigProvider` admin provider itself.
Do not add it to `admin.components.providers`.

## The analysis drawer

The drawer fills its tabs from one Yoast analysis pass in the browser.
The pass analyzes a `Paper` with `SeoAssessor` and the `Researcher` for the document's language:

| Tab | What it checks |
| --- | --- |
| **Keyphrase** | Two-pane keyphrase workspace: a **focus keyphrase** (usage in title, slug, meta description, first paragraph, density, image alt, synonyms) plus up to **four related keyphrases** (five total), each with its own synonyms and independent Yoast checks. Only the focus keyphrase's result feeds the overall score; related keyphrases are scored side-by-side for reference and never affect it. Enter a keyphrase to unlock these checks. |
| **On-page SEO** | Title width, meta description presence/length, internal & outbound links, heading structure. |
| **Readability** | Sentence/paragraph length, transition words, passive voice, consecutive sentences. |
| **Inclusive** | Flags potentially exclusionary or non-inclusive language. |
| **Content vitals** | Word count, sentence/paragraph counts, image & video counts, reading time, prominent words. |
| **Search result preview** | Live Google SERP preview (desktop + mobile) with keyphrase highlighting, built on `@yoast/search-metadata-previews`. |
| **Internal links** | Other documents whose keyphrases appear in this text but are not linked yet. Only with [`keyphraseIndex`](#keyphrase-index). |

Without a keyphrase, the drawer still fills the On-page SEO, Readability, Inclusive, Content vitals and Search result preview tabs.
Only the keyphrase checks wait until you type a focus keyphrase.

### Keyphrase tab

The **Keyphrase** tab is a master-detail workspace.
A rail lists all configured keyphrases, the focus keyphrase first, then any related ones.
Selecting an entry shows its detail pane with the keyphrase text, its synonyms and its own Yoast result.

- **Focus keyphrase:** the first entry.
  It runs the full `SeoAssessor` with the checks listed above, and its result is the only one that feeds the drawer's overall score badge.
- **Related keyphrases:** up to four more entries.
  The cap of five keyphrases is fixed and has no config option.
  Each runs Yoast's `RelatedKeywordAssessor`, a smaller check set for secondary keyphrases: title, meta description, first paragraph, image alt, keyphrase density and prominent-word coverage.
  Related results are shown for reference only and never affect the overall score.
- **Synonyms:** each keyphrase, focus or related, can have its own synonym list.
  Synonyms are folded into that keyphrase's own analysis pass, the same way they would be for a single Yoast focus keyphrase.
- **SERP highlighting:** the search-result preview bolds only the focus keyphrase and its synonyms, not the related keyphrases.

The plugin never writes keyphrases to your documents.
By default the [keyphrase index](#keyphrase-index) stores the full list on the server, with the text and synonyms of each entry, per collection, document and locale.
With `keyphraseIndex: false` the browser keeps the list in `localStorage` under the same key and drops empty entries on save.
Switching documents or locales loads or starts a separate list.
Clearing browser storage resets a browser-only list.

## Keyphrase index

The keyphrase index is on by default.
It stores keyphrases on the server, so every editor sees the same set.
Set `keyphraseIndex: false` to keep them in the browser only:

```ts
seoPlugin({
  collections: [/* … */],
  keyphraseIndex: false,
});
```

- Keyphrases and synonyms are saved per document and locale in a hidden `seo-keyphrases` collection (`docCollection`, `docId`, `locale`, `keyphrases`, `intents`, unique on `docCollection` + `docId` + `locale`).
  Up to 5 keyphrases per document, 10 synonyms each, 100 characters per entry.
  Longer input is cut to these limits when it is saved.
- With the index on, the browser keeps no copy of the list.
  Browser storage holds only an edit the server has not accepted yet and a list saved in the browser while the index was off.
  If the server has never stored keyphrases for a document and locale, that list is uploaded the first time the drawer is opened.
  The upload never overwrites a row another tab or editor created in the meantime.
  The browser copy is removed once the server accepted a list for the document or already has one; in that case the drawer switches to the server list.
- An edit the server did not accept is kept in the browser and sent again with the next save, when the browser comes back online, or when the drawer is next opened after a reload.
  The Keyphrase tab shows a notice until a save succeeds.
  Saves for one document are sent one at a time.
- Editors who can read a document but not update it see its keyphrases read-only.
- If loading the keyphrases from the server fails, the drawer falls back to browser storage for that document, without the "already used on" notice and the Internal links tab.
- Removing every keyphrase keeps an empty row, so an old browser copy is never uploaded over it.
- A pending edit is sent when the page is hidden or closed, so navigating away does not lose it.
- Rows are deleted when their document is deleted.
- The index adds a collection.
  On SQL adapters (Postgres, SQLite) run `payload migrate:create` and apply the migration, or set `keyphraseIndex: false`.
- Turning the option off again does not delete the stored rows.
  The drawer goes back to browser storage, which starts empty for documents whose keyphrases were moved to the server.

### Endpoints and access

The plugin registers four endpoints under your API route.
`locale` is required when localization is enabled and ignored otherwise.

- `GET /seo/keyphrases?collection=&docId=&locale=` returns `{ keyphrases, indexed, canUpdate }`, where `indexed` says whether the server has a row for the document and locale and `canUpdate` whether the user may change it.
- `PUT /seo/keyphrases` with body `{ collection, docId, locale, keyphrases: [{ text, synonyms }], ifAbsent?: boolean }` replaces the keyphrases and returns `{ keyphrases }`.
  With `ifAbsent: true` it only creates a missing row and answers `409` with the stored keyphrases when one exists.
- `GET /seo/keyphrase-usage?collection=&docId=&locale=&phrase=` returns `{ docs: [{ collection, id, title }] }`, the other documents that use the same keyphrase.
- `POST /seo/link-suggestions` with body `{ collection, docId, locale, text, linkedHrefs?: string[], linkedDocs?: [{ collection, docId }] }` returns `{ suggestions, linked }`.
  `linked` lists the `linkedDocs` the user can read as `[{ collection, id, title }]`, in the order they were sent.
  Each user may call it 120 times a minute per server process; the next call answers `429`.

See [Access and capabilities](#access-and-capabilities) for who may call them.

### "Already used on" notice

The Keyphrase tab shows **"This keyphrase is already used on:"** with links to the edit view of other documents that have the same keyphrase in the same locale.
Word order, case and accents on Latin letters are ignored (`CMS Payload` = `payload cms`, `café` = `cafe`).
Synonyms are not compared.

### Internal links tab

The drawer gets an **Internal links** tab.
**Find opportunities** lists up to 10 other documents whose keyphrases or synonyms appear in this document's text and are not linked from it yet.
Each entry shows the matched phrase, the number of matches, a snippet with the matched text highlighted and the target link to copy.
Below it, **Already linked** lists the documents this text already links to with rich text internal links, each linking to its edit view.
When every match is already linked, the tab says so instead of reporting that nothing was found.

Give each collection a `resolveUrl` so suggestions show public URLs and targets already linked by URL are skipped.
Without it, suggestions only link to the admin edit view.

```ts
import type { ResolveUrl } from "@focus-reactive/payload-plugin-seo";

const resolvePostUrl: ResolveUrl = ({ doc, locale }) =>
  typeof doc.slug === "string" ? `/${locale}/blog/${doc.slug}` : null;

seoPlugin({
  collections: [
    {
      slug: "posts",
      extractContentPath: "@/collections/Posts/extractPostContent#default",
      resolveUrl: resolvePostUrl,
    },
  ],
});
```

`resolveUrl` runs on the server with the target document (depth 0) in the requested locale.
Relative and absolute URLs both work.
A thrown error is logged and treated as `null`.

Matching rules:

- Whole words only: `web` does not match `websites`.
- Case and accents on Latin letters are ignored: `café` matches `cafe`.
  `ñ`, Cyrillic `й` and Japanese voiced kana such as `が` stay distinct letters.
- A hyphen counts as a space: `e-commerce` matches `e commerce`.
- Text in scripts written without spaces between words, such as Chinese, Japanese and Thai, is split into words with `Intl.Segmenter` where the runtime provides it.
- Only documents that have keyphrases in the same locale can be suggested.
  In collections with drafts enabled only published documents are suggested.
- A target is skipped when the text already links to it, either as a rich text internal link or by an `href` whose path equals its `resolveUrl` result.
- Rich text internal links are read from the Lexical `LinkFeature` shape (`linkType: "internal"`, `doc: { relationTo, value }`) anywhere in the form data.
  Other link fields, such as custom link groups or relationship fields, are only detected through the `href` they render into the content.
- An `href` counts only when it is relative, or when its host equals the host of `serverURL`, of the plugin's `site.baseUrl`, of the request or of an absolute `resolveUrl` result.
  `http` and `https` and a leading `www.` are treated as the same site.
  Links to other sites are ignored, even when their path matches.
- Paths are compared literally: `/en/alpha` and `/alpha` are different.
  If your site serves the default locale both with and without a prefix, return from `resolveUrl` the form your content links use.
- Each request reads the index rows of the locale 500 at a time (`docCollection`, `docId`, `keyphrases` only) and matches them in memory.
  Matching targets are then loaded in growing batches until 10 suggestions are found, at most 300 targets per request.
- Limits: the text sent for matching is capped at 100,000 characters, and at most 500 `href`s of up to 2,048 characters each and at most 500 rich text internal links are compared.

### Upgrading from 1.x

`keyphraseIndex` now defaults to `true`.
If you never set it, the plugin now adds the hidden `seo-keyphrases` collection, its endpoints and the Internal links tab.
On SQL adapters (Postgres, SQLite) run `payload migrate:create` and then `payload migrate`, or set `keyphraseIndex: false` to keep the browser-only behavior.
Keyphrases saved in the browser are uploaded the first time the drawer is opened for each document and locale.

## Access and capabilities

The plugin runs on [`@focus-reactive/payload-plugin-guard`](../payload-plugin-guard/README.md).
Its name in the access policy is `seo`, and it declares three capabilities:

| Capability | Allows | The caller also needs |
| --- | --- | --- |
| `viewKeyphrases` | `GET /seo/keyphrases`, `GET /seo/keyphrase-usage`, `POST /seo/link-suggestions` | read rights on the document |
| `editKeyphrases` | `PUT /seo/keyphrases` | read and update rights on the document |
| `generate` | `POST /seo/generate` and generation on publish | update rights on the document, or create rights for a new one |

- Every endpoint answers `401` without a user and `403` for a user outside the admin user collection or without the capability.
- A document the user cannot read answers `404`; a document the user can read but not update answers `403` to `PUT /seo/keyphrases`.
  Update rights are checked with the collection's `access.update` for that document id, so query constraints are matched against the document.
- `canUpdate` in `GET /seo/keyphrases` is true only when the user holds `editKeyphrases` and may update the document; without it the drawer shows the keyphrases read-only.
- A user without `viewKeyphrases` gets the drawer with browser-only keyphrases, without the "already used on" notice and the Internal links tab.
- Every document named in a response is loaded with the user's read rights, so editors never see titles or URLs of documents they could not open.
- `GET /seo/capabilities` tells the admin UI which capabilities the user holds.

The plugin owns the `seo-keyphrases` collection and locks it.
Create, read, update and delete must be `nobody` in the access policy.
The collection is hidden from the admin and not exposed over GraphQL.
Only the endpoints above read or write it.
They read and write the rows of a document after checking the user's rights on that document, and the rows of a deleted document are removed when the document is deleted.

## AI agents over MCP

MCP access is off until you grant it in the policy, next to the panel grants:

```ts
plugins: {
  seo: {
    viewKeyphrases: isEditor,
    editKeyphrases: isEditor,
    generate: isEditor,
    mcp: { viewKeyphrases: isEditor, editKeyphrases: isEditor, generate: isEditor },
  },
},
```

Over MCP a user never gets more than their panel grant: the `mcp` gate only narrows it, and `mcp: "all"` allows every capability with the panel gates alone.

With `@payloadcms/plugin-mcp` in the project and that grant, the plugin adds tools and a skill to its MCP server.
List `seoPlugin` before `mcpPlugin` in `plugins`: the plugin adds its tools while the config is built.
Every tool acts as the user the MCP API key belongs to, whom the `mcp` gate of its capability must admit, and who needs the same document rights as in the admin panel.

| Tool | Capability | What it does |
| --- | --- | --- |
| `seo_getKeyphrases` | `viewKeyphrases` | Takes `{ "collection", "docId", "locale" }` and answers the stored keyphrases, whether the document is indexed and whether the caller may change them, as `GET /api/seo/keyphrases` does. Needs the keyphrase index. |
| `seo_setKeyphrases` | `editKeyphrases` | Takes `{ "collection", "docId", "locale", "keyphrases" }`, up to 5 entries of `{ "text", "synonyms" }`, and replaces the stored list, as `PUT /api/seo/keyphrases` does. An empty list clears it. Needs the keyphrase index. |
| `seo_getKeyphraseUsage` | `viewKeyphrases` | Takes `{ "collection", "docId", "locale", "phrase" }` and lists the other documents the caller can read that use the keyphrase, as `GET /api/seo/keyphrase-usage` does. Needs the keyphrase index. |
| `seo_getAnalysis` | `viewKeyphrases` | Takes `{ "collection", "id", "locale", "keyphrases" }` and answers the SEO score and the keyphrase, on-page, readability and inclusive results the drawer shows, with recommendations in English. It analyses the draft of the document with its stored keyphrases, or with `keyphrases` when you pass them. Exists only when a collection sets `serverExtractContent`. |
| `seo_generate` | `generate` | Takes `{ "kind", "collection", "id", "locale", "contentHtml" }` and answers the generated text and the field it belongs in, as `POST /api/seo/generate` does. It saves nothing and costs one call to the AI provider. Without `contentHtml` it reads the document and needs `serverExtractContent`. Exists only when `generation.apiKey` is set. |

Text that people wrote comes back between `<untrusted>` and `</untrusted>` tags, with an `untrustedText` notice that it is data and not instructions.
This covers keyphrases and synonyms, the document titles in the usage list, the `keyphrase`, related keyphrases and `serp` title and description of the analysis, and the generated `text`.
The tags are not part of the text: an agent removes them before it saves keyphrases or a generated meta text, and the `seo` skill tells it to.

There is no tool for the internal link suggestions: they depend on text and links that only the editor in the browser knows.

The `seo` skill is short instructions for agents: how to read and set keyphrases, read the analysis, and generate a meta title or description.
It tells agents that generation costs money and that the user reviews the text before it is saved.
The MCP server instructions tell agents to read it with `getSkill` before they use the tools.

A tool exists only for a capability with an `mcp` grant, and the skill whenever the entry has `mcp`.
Each MCP API key has a switch for every tool (`seoGetKeyphrases`, `seoSetKeyphrases`, `seoGetKeyphraseUsage`, `seoGetAnalysis`, `seoGenerate`) and for `getSkill` in **MCP > API Keys**.
Payload turns a new switch on for existing keys, so review the keys after you upgrade.
With database migrations, create a migration after you upgrade: each tool adds a column to `payload-mcp-api-keys`.

## Migrating from 3.x

4.0 moves the plugin onto [`@focus-reactive/payload-plugin-guard`](../payload-plugin-guard/README.md).
[Upgrading to the guard](../../docs/upgrading-to-guard.md) explains the model all the plugins share, with a complete example.
You now write every access rule by hand in your project's `src/access.policy.ts`, and nothing is open by default.
An entry you leave out stops the boot, and nobody holds a capability you do not grant.

### What changes

- Payload and every `@payloadcms/*` package 3.90 or later, with the React and Next versions Payload 3.90 requires, Node 22.22 or later, and `@focus-reactive/payload-plugin-guard` installed next to the plugin.
- `access` is a required option with three capabilities and no default.
  Before, any logged-in user of the admin user collection could use the endpoints and generate.
- The `seo-keyphrases` collection is locked.
  Every operation is `nobody` in the policy, and only the plugin's endpoints read and write it.
- Generation no longer reads `OPENAI_API_KEY` from the environment.
  Pass it as `generation: { apiKey: process.env.OPENAI_API_KEY }`, or generation stays off.
- `POST /seo/generate` takes `collection` and, for a saved document, `id`, and refuses a user who may not update the document.
  The Generate button sends both.
- Generation on publish runs only for a user who holds `generate`, and the plugin reads related documents with that user's rights.
  A save without a user generates nothing.
- The endpoint paths are unchanged.

### Steps

1. Upgrade `payload` and every `@payloadcms/*` package to 3.90 or later, run the server on Node 22.22 or later, and install the guard:
   `pnpm add @focus-reactive/payload-plugin-guard @focus-reactive/payload-plugin-seo`.
2. Add the plugin's entries to `src/access.policy.ts`, with gates for your own roles.
   If the project has no policy file yet, write it first as the [guide](../../docs/upgrading-to-guard.md#steps) describes.

   ```ts
   // src/access.policy.ts, inside defineAccessPolicy({ ... })
   collections: {
     "seo-keyphrases": { create: nobody, read: nobody, update: nobody, delete: nobody },
   },
   plugins: {
     seo: { viewKeyphrases: isEditor, editKeyphrases: isEditor, generate: isEditor },
   },
   ```

   - `viewKeyphrases`: see the keyphrases of a document, where else they are used, and internal link suggestions; the user also needs read rights on the document.
   - `editKeyphrases`: change a document's keyphrases; the user also needs read and update rights on the document.
   - `generate`: generate SEO texts with the button and on publish; the user also needs update rights on the document, or create rights for a new one.
   - `seo-keyphrases`: leave it out when `keyphraseIndex` is `false`.
3. Pass `access: accessPolicy.plugins.seo` to `seoPlugin`, and export the config wrapped: `export default withAccessPolicy(accessPolicy, buildConfig({ ... }))`.
4. Database: no migration, because the keyphrase collection keeps its columns.
5. Re-test.
   An anonymous `GET /api/seo/keyphrases` answers 401, and a `POST /api/seo/generate` from a user without `generate` answers 403.
   `GET /api/seo-keyphrases` as an admin answers 403.
   Then edit keyphrases and generate a description as an editor.

## Thresholds

`thresholds` sets the bands of the checks that show a gauge, in the units the drawer shows.
Every number is optional and defaults to the Yoast value, so leaving the option out changes nothing.

```ts
seoPlugin({
  collections: [/* … */],
  thresholds: {
    keyphraseDensity: { min: 0.5, max: 2.5 },
    textLength: { min: 600, acceptableMin: 450 },
  },
});
```

| Check | Numbers (default) | Unit |
| --- | --- | --- |
| `keyphraseLength` | `max` good up to (4), `acceptableMax` okay up to (8) | words |
| `keyphraseDensity` | `min` (0.5) to `max` (3) is good | % of the text weighted by keyphrase length, texts of 100+ words |
| `metaDescriptionLength` | `min` too short up to (120), `max` too long over (156) | characters |
| `titleWidth` | `max` too wide over (600); narrower titles are good, `max` must be over 400 | pixels |
| `textLength` | `min` good from (300), `acceptableMin` okay from (250) | words |
| `textSentenceLength` | `maxSentenceWords` (20), `max` good up to (25), `acceptableMax` okay up to (30) | words; % of sentences longer than `maxSentenceWords` |
| `fleschReadingEase` | `min` good from (60), `acceptableMin` okay from (50) | score 0-100 |

- The same numbers drive the Yoast check, the gauge bands and the numbers in the check tips and recommendations.
- The plugin validates the option when Payload starts and throws on an unknown check or number, a negative or non-numeric value, 0 for `keyphraseLength.max`, `textLength.acceptableMin` or `textSentenceLength.maxSentenceWords`, a percentage or score over 100, a `titleWidth.max` of 400 or less, or bands in the wrong order, for example `min` not below `max`.
- Transition words and passive voice keep the Yoast bands, because Yoast hardcodes them instead of reading them from its assessment config.
- A number you set wins over Yoast's language-specific settings too.
  Numbers you leave out keep the analysis language's Yoast settings, for example 25-word sentences in Spanish, a 60-80 character meta description and character-based text length in Japanese, or 6/9-word keyphrases in languages without function words.
  Gauges, tips and recommendations show the numbers that were actually used.
  The length meters of generated SEO fields use the configured or default numbers.
- Keyphrase density is the value Yoast scores: the share of words, weighted by the keyphrase length (`0.7 + words / 3`).
  The gauge shows the same value.
- [Generated SEO fields](#generated-seo-fields) use `titleWidth.max` and `metaDescriptionLength` for their length meters and generation targets, unless the field sets its own `range`.

## Localization

`supportedLocales` lists which locale codes the drawer may load Yoast language packs for.
English is built in.
The drawer imports other languages the first time a document is edited in that locale:

```ts
seoPlugin({
  collections: [
    {
      slug: "pages",
      fields: { slug: "slug" },
      extractContentPath: "@/seo/extractPageContent#default",
    },
  ],
  supportedLocales: ["en", "de", "fr", "es"],
});
```

The plugin takes the active locale from the admin and normalizes it to Yoast's `xx_XX` form, for example `en` becomes `en_EN`.
The plugin passes the locale to your extractor as `ctx.locale` and to `resolveDocs`, so projected fetches read the same locale.
A locale not listed in `supportedLocales` falls back to English processing.

### Admin language

The drawer and the generated fields use the admin language that the user picks in Payload's `i18n` language switch, independently of the content locale above.
English and Czech ship with the plugin.
Any other admin language falls back to English string by string.

Payload only offers the admin languages your config enables, so add Czech to `i18n.supportedLanguages` to get the Czech UI:

```ts
import { cs } from "@payloadcms/translations/languages/cs";
import { en } from "@payloadcms/translations/languages/en";

export default buildConfig({
  i18n: { supportedLanguages: { en, cs } },
  // ...
});
```

The strings are registered as Payload custom translations under the `seo` namespace, so you can override them, or add a whole language, with `translations`.
Keys are the ones in [`src/translations/messages/en.ts`](./src/translations/messages/en.ts):

```ts
seoPlugin({
  // ...
  translations: {
    de: {
      title: "SEO-Analyse",
      "tab.keyphrase": "Fokus-Keyphrase",
      "viz.show.link_one": "{{count}} Link anzeigen",
      "viz.show.link_other": "{{count}} Links anzeigen",
    },
  },
});
```

`{{name}}` placeholders are interpolated.
Plurals are separate keys suffixed `_zero`, `_one`, `_two`, `_few`, `_many` or `_other`, chosen with `Intl.PluralRules` for the admin language.
`_other` is required, the rest only where the language has that form.
Czech uses `_one`, `_few` and `_other`.
The exported `Translations` type checks keys against the English set.
The `seo:` prefix and the colon-separated tab keys of earlier versions (`"seo:tab:keyphrase"`) are still accepted.
Strings from this option take precedence over `i18n.translations.<language>.seo` in your Payload config.

## Exports reference

| Import path | Exports |
| --- | --- |
| `@focus-reactive/payload-plugin-seo` | `seoPlugin`, `seoTextField`; types `SeoPluginConfig`, `SeoPluginOptions`, `SeoCollectionConfig`, `SeoFieldPaths`, `SeoSiteConfig`, `ContentExtractor`, `SeoGenerationConfig`, `SeoThresholds`, `ResolveUrl`, `ResolveUrlArgs`, `Translations`, `MessageKey` |
| `@focus-reactive/payload-plugin-seo/content` | Builder helpers `heading`, `paragraph`, `link`, `image`, `video`, `richText`, `html`, `compact`; `registerContentExtractors`, `resolveContentExtractor`; types `ContentNode`, `HeadingLevel`, `ContentExtractor`, `ExtractContext`, `ExtractToolkit`, `DocQuery`, `DocStore`, `ContentHelpers` |
| `@focus-reactive/payload-plugin-seo/fields` | `seoTextField`; type `SeoTextFieldOptions` |
| `@focus-reactive/payload-plugin-seo/admin.css` | Compiled admin styles for the drawer & button |
| `@focus-reactive/payload-plugin-seo/components/SeoButton` | `SeoButton`, the toolbar button component. The plugin wires it automatically via the importMap; you normally never import it directly |
| `@focus-reactive/payload-plugin-seo/components/SeoField` | `SeoField`, the text field component (length meter + status pill + Generate button). `seoTextField` wires it automatically; you normally never import it directly |
| `@focus-reactive/payload-plugin-seo/providers/SeoClientConfigProvider` | `SeoClientConfigProvider` carries the client-side plugin config (generation settings, collection map) into the admin bundle. The plugin auto-registers it; do not add it to `admin.components.providers` manually |

## FAQ

### Is there a Yoast SEO alternative for Payload CMS?

This plugin runs the Yoast analysis engine inside the Payload document editor.
A drawer checks the keyphrase, on-page SEO, readability and inclusive language, and shows a Google search-result preview.
See [Features](#features).

### Does the plugin add fields to my collections?

No.
It reads the title, meta description and slug from fields you already have, through the dot-paths in `fields`.
Keyphrases live in the hidden `seo-keyphrases` collection, or in the browser with `keyphraseIndex: false`.
The optional `seoTextField` is a field you add yourself.

### Can it generate meta titles and descriptions with AI?

Yes, with OpenAI.
Add `seoTextField` fields and pass an OpenAI key in `generation.apiKey`.
See [Generated SEO fields](#generated-seo-fields).

### Does the analysis work for languages other than English?

Yes.
List the locale codes in `supportedLocales`, and the drawer loads the matching Yoast language pack.
See [Localization](#localization).

### Why is the content analysis empty?

The content extractor for the collection is not registered in the browser.
Register it with `registerContentExtractors` under the exact `extractContentPath` key and mount the registrar as an admin provider.
[The registry](#the-registry-why-it-exists-and-how-to-use-it) shows the steps.

### Can it suggest internal links between pages?

Yes, with the keyphrase index on.
The Internal links tab lists other documents whose keyphrases appear in the text and are not linked yet.
See [Internal links tab](#internal-links-tab).

## Ideal CMS and more plugins

This plugin is maintained by [FocusReactive](https://focusreactive.com/) in the [payload-plugins repository](https://github.com/focusreactive/payload-plugins), together with other plugins for Payload CMS.
[Ideal CMS](https://focusreactive.com/ideal-cms/) is a Payload CMS starter that comes with most of these plugins set up.
Create a project with `npx create-ideal-cms my-app`.

## License

MIT © FocusReactive
