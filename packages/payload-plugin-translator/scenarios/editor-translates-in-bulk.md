# An editor translates a page from the Pages list

## Stand

apps/dev — as set up by the skill, signed in as `editor@example.com` / `dev123456`: an editor,
who may translate in bulk. Queued translations wait for "Run now" or "Cancel"; the list has no
"Run now", so the run is started from the page's own translations panel.

## Start

- Signed in as `editor@example.com`.
- Pages → "Scenario H03", in English: in the panel "Open translations", Deutsch, Français and
  Español read `Not translated`.
- On the Pages list, "Translate" above the rows carries no count.

## Steps

1. Open Pages and switch the locale to English.
2. In "Search by Title", type `Scenario H03`. Wait until the list reads `1-1 of 1`.
3. Tick the row "Scenario H03" and press "Translate · 1" above the list.
4. Press "Translate · 3" in the drawer "Translate 1 page".
5. Leave the drawer open and read its row "Scenario H03". Then open "Scenario H03", press the
   translations button in the document header, and press "Run now". Wait until the panel reads `Every locale is up to date`.
6. Switch the locale to Français and reload the page.

## Expect

- After step 3, the drawer is titled `Translate 1 page`, reads `1 page · 3 locales` and
  `1 selected — 1 on this page`, and lists only `Scenario H03`.
- After step 4, the drawer is still open, titled `Translate 1 page`, and still lists `Scenario H03`
  with a ring mark and the word `Queued`. The drawer reads `0 pages · 3 locales` and "Translate"
  cannot be pressed. The list behind it reads `Cancel queued and running (1)` above the rows.
- After step 5, the panel reads `Every locale is up to date`.
- In Français, the Title field reads `fr:Scenario H03` and the Seo Title field reads
  `fr:Scenario H03 SEO`.
