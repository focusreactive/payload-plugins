# Widget catalog

*Loaded at step 3, before any design work, and again at step 4 to write `dashboard.widgets`. The catalog decides what the dashboards say; the prototype only decides how it looks.*

## Contents

- Catalog first
- One row per widget
- Pick the kind
- Cut what does not earn a place
- Default dashboards
- Done

## Catalog first

Write the catalog before the visual direction and before any HTML, because a dashboard designed first fills its grid with widgets that look good and answer nothing.
Write it to `docs/admin-widgets.md` in the client repo, beside the memory file, so step 4 builds from the same rows the session owner approved.

## One row per widget

Start from the findings' Jobs table: every recurring job that needs a number, a trend, a list or a starting point gets a candidate row. Each row holds:

| Column | What goes in it |
|---|---|
| Widget | The editor's title, in the client's words ([`admin-rules.md`](admin-rules.md)): "New quote requests", never "Work queue". |
| Question | The one question it answers or the job it starts ("Which new request has waited longest?"), with the finding's ID. |
| Kind | One kit kind from the table below, or "client" when no kind fits. |
| Fields | The exact collection, date field, group field, sum field and filter, each checked against the schema in the project's config (`src/collections/*`, `payload-types.ts`). |
| Empty text | What fills the widget once there is data ("Quote requests will appear here as they come in"), per [`admin-rules.md`](admin-rules.md). |
| Roles | Who may see it, and who gets it by default. |

Check every field name against the schema before writing the row, because a guessed field (`status` where the schema says `_status`, `product` where it is `items.product`) builds a widget that is always empty.
A field the question needs and the schema lacks (an acquisition source, a first-reply time) cuts the row and goes under "Not built" with the missing field named, because the kit counts what is stored and invents nothing.

## Pick the kind

Pick by the shape of the question, not by the look:

| The question | Kind |
|---|---|
| How many, and up or down against the previous period? | `metric` (several side by side: `metrics`, a band of `metric` keys) |
| When does it rise or fall? | `timeSeries` (`mark: "line"` or `"columns"`; `tone: "feature"` for the one dark chart card) |
| How does a total split by status, type or country? | `breakdown` (`form: "segmented"` for parts of one whole, `"bars"` otherwise; `top` plus `rest` for long tails) |
| Which items come up most? | `rankedList` (with `image` when the items have photos) |
| Which records, newest or oldest first? | `recordList` |
| What waits for someone, oldest first? | `queue` (a named `queues` entry) |
| What is missing or broken (no alt text, no description)? | `contentHealth` |
| What can I start? | `quickActions` |
| What is featured on the site? | `photoCard` |
| On which days and hours does it peak? | `heatmap` |
| What changed lately, what publishes next, what has gone untouched? | `recent`, `scheduled`, `stale` |

- A question no kind answers with the kit's own query uses a kind with `load` (the project's query, the kit's look and states), and only then `custom` (implementation.md, Client widgets), because a kind keeps the frame, the four states and the chart table for free.
- The kit groups and sums on stored fields only, through the viewer's access. A join through a relation to another collection's field (units by product category) needs `load`.
- The kit reads at most 10 000 records per window. Above that a count still works, but a sum shows "Too many records to chart here"; give that widget `load` with the project's own query.

## Cut what does not earn a place

Cut a row that:

- decorates: a clock, a greeting, a quote of the day, a chart with no question behind it;
- repeats the sidebar: a list of links to collections, a "Go to" panel, because the sidebar is always open on desktop and search reaches every record;
- answers a question nobody in the findings asks;
- counts something an editor cannot act on or open.

Say what was cut and why in the memory file's Rejected table, so a later run does not propose it again.

## Default dashboards

- Keep each role's default lean: one screen and a little scroll at 1440 wide, about six to nine widgets, because a crowded first screen leaves the editor nothing to focus on. Every other row the role may see is "Available": off by default, and one switch away in the settings modal.
- Get variety from kinds, not count: nine metric tiles do not read as a designed dashboard. A chart or a band of metrics earns its place like any other row; a dashboard without either is fine.
- Lay each role out in rows on a 12-column grid, then map spans to Payload's widths, because Payload's dashboard has no other widths: 3 is `x-small`, 4 `small`, 6 `medium`, 8 `large`, 9 `x-large`, 12 `full`. A row of 7 + 5 becomes 8 + 4. Make every row add up to 12, so cards in a row line up.
- The first row answers the role's most frequent job in the Jobs table: what waits for an answer, what is coming up, what is half-written, or how the numbers moved. Open with a `metrics` band only for a role whose first question is a number.
- A role that approves content gets the workflows plugin's widget when it is installed (implementation.md, The options).

## Done

Done when every row has all six columns, every field is checked against the schema, every role's default fits one screen at 1440, and the catalog is in `docs/admin-widgets.md`.
