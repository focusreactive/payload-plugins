# Writing and organising the admin

Someone who has never seen this admin should be able to open any screen and understand it without asking a developer. If you'd have to explain a word to the client's marketing manager, choose another one.

Use the sections on edit forms, lists and messages for proposals in the prototype. Build those changes only once they're approved.

## Use the client's words

Look for them in this order: the navigation of their website, their brief, their old CMS, then calls. Their word wins, even if ours is more accurate.

- If they say "case study", there's one entry called "Case studies". Don't split it into "Projects" and "Testimonials".
- Use one word for one thing everywhere. If it's "heading" on one form, it isn't "title" on the next.
- If you had to use a different word from theirs, record why in `docs/admin-experience.md`.

## Name fields clearly

Payload makes labels from field names, so `ctaUrl` becomes "Cta Url". Check them all and set better ones:

| Field | Label |
|---|---|
| `metaDescription` | Search description |
| `isActive`, `enabled` | Show on the site |
| `sortOrder` | Order in the list |
| `body`, `content` | What it holds: Article, Answer, Description |
| `items`, `data`, `value` | What it holds |
| `locale` | Language |
| `slug` | Slug (editors know this one) |

- Write abbreviations in capitals (URL, SEO, PDF) and units in full ("Floor area (square feet)").
- Name a field after what the visitor sees, not where it sits in the template.
- Number labels only when the editor can see that order on the page. "Image 1" tells them nothing.
- Collections, groups and sections all get readable names in the same style.

Common marketing words such as CTA and hero are fine. Developer words are not: reference, object, array, boolean, block, schema, query, locale, ID.

If a form still has an "Add Block" button, suggest a clearer singular label for that field together with your other proposals for the form.

## Organise the sidebar

The kit's sidebar has a rail of areas and one panel that shows the picked area. Each group you configure is an area. The kit adds Home itself, with the dashboard, everything that waits for someone, and each person's own pinned links and recent documents.

- Aim for four to eight areas per role. A small admin may need fewer. With more, people have to read the rail instead of recognising the icons.
- Group links by the kind of work, not by how the config is split: what you publish, what you build pages from, what comes in, what you rarely change. If a role works through incoming requests or orders, that area comes first.
- Put what each role uses most at the top, on the rail and in each area. The first two links someone sees are pinned on their Home until they choose their own.
- Name an area with one or two short words: "Events", "Leads", "Media". The caption has two short lines and the rest is cut.
- Put each thing in one place. Don't list a collection in two areas, and don't add an area for things people can pin or find under recent documents.
- Give work that waits for someone its own entry with a count, so that nobody has to filter a list to find it.
- Settings that exist only once open directly, without a list in between. This works for Payload globals.
- Give every area and every link an icon that says what it is. Two areas must never share one, because people find them by it. Take them from the set the kit ships.
- Show each role only what it uses.

## Organise edit forms

- Use tabs when a form has more than about eight fields. Follow the order of the work: the content first, then how it's found, then how it behaves. Don't make a tab for a single field.
- Put search engine fields in their own "SEO & Search" tab, with the same fields on every page type: title, description, sharing image and whether to hide the page from search engines. Payload's SEO plugin calls the tab "SEO", so rename it after the plugin has run.
- Put what visitors read on the left. Settings such as slug, language, category, author and date go on the right. Payload ignores that position for fields inside a tab, so keep them outside the tabs.
- Hide fields that don't apply.
- Offer named choices such as "Light blue" where the page needs a technical value. Nobody should type `#c9e0f0` or paste HTML.
- Remove fields that nothing uses. Check the site, the seed and the admin config first.

## Describe the fields

Give every field an editor types into a description. It says what the field does and doesn't repeat its name:

| Instead of | Write |
|---|---|
| The meta description | The grey text under the title in search results. Aim for 150 characters. |
| The slug | The page's URL. Use "home" for the homepage. |

Where it helps, mention the limit, what happens if it's left empty, or an example.

An empty widget says what will appear there: "Quote requests will appear here as they come in", not "No data".

An error message says what to do: "Pick the page this links to", not "Required". Use a warning if the editor may decide otherwise.

## Make lists easy to scan

- Every row needs a title that tells it apart from the others. A list of IDs or "Untitled" doesn't help anyone.
- Repeating items in a form start closed, each showing its own title.
