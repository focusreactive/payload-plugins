# Admin rules

*Loaded at every step that names or places something an editor sees: findings (the client's words), the prototype, the implementation and the agent check. Carried over from the sales team's editor-native schema rules (the admin-shaping part), rewritten for Payload and this skill.*

## Contents

- The bar
- The client's vocabulary
- Naming
- The sidebar
- Edit views: grouping, the right column, SEO
- Descriptions
- Row titles and collapsed lists
- Validation messages
- What never appears in the admin

The sidebar, dashboard, search and Create rules apply to what this skill builds now. The edit-view and list rules (grouping, right column, SEO, descriptions, row titles, validation) are proposed in the prototype and built only after the session owner approves them (SKILL.md, Rules, Scope).

## The bar

An editor who has never seen this admin opens any screen and can say what every entry, widget and field does, without asking anyone and without learning a word from a developer.
Read every label and description out loud as if to the client's marketing manager: any word that needs a developer to explain it is a defect.

## The client's vocabulary

Take every name from the client's own surfaces, in this order of authority: their site navigation, their brief or RFP, their old CMS, then the call notes. Their word wins over ours, including when ours is more accurate, because they are the ones who have to find the thing again.

- Never name a thing for its storage shape (`contentBlock`, `itemList`, `entry`): the client calls it an insight, a service, a location.
- Never split or merge against their model: if they say "case study", one "Case studies" entry, not "Projects" plus "Testimonials".
- When our name and theirs had to differ, record the mapping and the reason in `docs/admin-experience.md`.

## Naming

The stored name is the developer's; the label is the editor's. Payload derives a label from the slug, so check what it derived: `seo` becomes "Seo", `ctaUrl` becomes "Cta Url".

| Instead of | The editor reads | Why |
|---|---|---|
| `metaDescription` | Search description | Nobody outside the trade says meta |
| `isActive`, `enabled` | Show on the site | States the consequence, not the flag |
| `sortOrder` | Order in the list | A number with no unit is a guess |
| `body`, `content` | Article, Answer, Description | Say which body |
| `slug` | Slug | Every CMS editor knows the word; "Address" reads as a street address |
| `items`, `data`, `value` | the thing they hold | A container name tells the editor nothing |
| `locale`, `i18n` | Language | |

- Write an initialism in capitals and spell out a unit: URL, SEO, OG, PDF, ID, "Floor area (square feet)", never "Url", "Seo" or "Sqft", because the client reads a derived "Image Url" as a typo. Set an explicit `label` on every such field.
- No digit in a label unless the editor can see that position on the page (`headingLine1` where the design breaks the headline; never `image1`).
- Name a field for what the visitor gets, never for where it sits in the template.
- Use one word per concept across the whole admin: heading or title, never both, because two words make an editor infer a difference that is not there.
- Every collection, global, sidebar group and section has a readable Title Case name, never a slug shown beside a name with spaces, because a sidebar that mixes the two reads as half-finished.

## The sidebar

The sidebar is the first thing anyone sees, and a config-order dump of types is the loudest signal that nobody designed the admin.

- **Order by how often an editor touches it**, from the Jobs table, not alphabetically and not by type: `sidebar.sections` and their groups in that order.
- **Split it with titled dividers into jobs**: what you publish, what you build pages from, what you set once a quarter. Each is a section with a `title`; a client with a pipeline (quotes, orders, applications) gets that pipeline as the first section for the roles that work it.
- **Pin a singleton as a document, never as a one-row list**: a `{ global }` entry, because a list of one asks for two clicks and a search for the missing second row.
- **A workflow queue is a top-level destination, not a filter**: a `{ queue }` entry with `count: true`, because a queue an editor must know how to filter for is not a workflow.
- **Give every entry an icon**, or at least every group, because a column of identical glyphs reads as a column of the same thing.
- **Each role sees only what it uses**: `roles` on the section, group or entry, from the Roles table.

## Edit views: grouping, the right column, SEO

| Condition | Do this |
|---|---|
| A document has more than 8 top-level fields | Split them into tabs |
| A document is routed and has SEO | SEO is its own tab, never inline |
| A field applies only when another field has one value | Hide it the rest of the time (`admin.condition`) |
| A tab would hold one field | Do not make the tab |

- Name the SEO tab "SEO & Search" on every routed type, with the same fields on every one (Search title, Search description, OG image with its alternative text, Hide from search engines), because two page types asking different SEO questions read as two systems. Payload's SEO plugin names its tab "SEO", so rename it in a config step that runs after the plugin.
- The right column (`admin.position: 'sidebar'`) holds what sets where and how the page shows: slug, language, brand, category, author, date, any on/off switch. The left holds what the visitor reads, and sections never go right. A field inside a tab ignores `position`, so right-column fields sit at the top level after the tabs.
- Order the tabs by when the work happens: what the page says, then how it is found, then how it behaves.

## Descriptions

Every field an editor can type into carries a description that states the consequence, never the field name again.

| Weak | Load-bearing |
|---|---|
| "The meta description" | "The grey text under the title in search results and link previews. Aim for 150 characters." |
| "The slug" | "The page's URL. Use home for the homepage." |

Include, wherever it applies: the limit in characters or count, what empty does, and one example of a real value when the format is not obvious.
The same holds for a dashboard widget: its title says what the editor does with it ("New quote requests"), not what it is ("Work queue").
A widget's empty text says what fills it and, where the editor can act, how: "Quote requests will appear here as they come in", "No page drafts. Start a page or edit an existing one". Never "No data", because an empty widget that names its source reads as waiting, not broken.

## Row titles and collapsed lists

- Every collection sets `admin.useAsTitle` to a field that tells two rows apart, because a list of IDs or "Untitled" is a defect.
- Every array and blocks field opens collapsed (`admin.initCollapsed: true`) and shows its own title on the collapsed row (`admin.components.RowLabel`), so a document opens as its row titles rather than a wall of open forms.

## Validation messages

A validation message tells a stuck person what to do: "Pick the page this links to" beats "Required". Use a warning for a house guideline the editor may overrule, and an error only for what breaks the page.

## What never appears in the admin

- An editor never reads a word they would have to be taught: reference, ref, key, id, object, array, boolean, node, block, portable text, locale, schema, payload, GROQ, query, field type. Marketing vocabulary is fine: CTA, hero, above the fold.
- No internal identifier appears where the editor cannot act on it.
- Payload's own form still says "Block" ("Add Block") on a blocks field until the edit views are tailored. Rename what the config controls (collection, field and block labels) and leave that string, because changing it is edit-view work (SKILL.md, Rules, Scope); name it as a known gap in the hand-over.
- No field holds code (SVG, HTML, CSS, JSON in a text box), because markup reads as a developer tool; a logo is an uploaded file.
- A setting the page needs as a value is a choice of named options ("Light blue", "Landscape"), never a typed value (`#c9e0f0`, "3 / 2"), because a typed value reads as code and one typo breaks the page with no message.
- Remove any field that neither the site nor the admin reads, after searching the renderer, the seed and the admin config for it, because an editor who fills in a field and sees nothing change reads the CMS as broken; an internal title the admin lists documents by and a workflow status both stay.
