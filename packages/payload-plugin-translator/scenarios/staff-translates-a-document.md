# A user with only the translate right translates a page

## Stand

apps/dev — as set up by the skill, signed in as `dev@example.com` / `dev123456`: a user with no
role, who may translate but not translate in bulk, publish or act on other users' runs.

## Start

- Signed in as `dev@example.com`.
- Pages → "Scenario H01", in English: in the panel "Open translations", Français reads
  `Not translated`.
- In Français, the Title field of "Scenario H01" is empty.

## Steps

1. Open Pages → "Scenario H01" and switch the locale to English.
2. Press the translations button in the document header ("Open translations").
3. Untick Deutsch and Español, so only Français is ticked, and press "Translate Français".
4. The panel reads `Queued: Français`. Press "Run now".
5. Wait until Français reads `Up to date`.
6. Switch the locale to Français and reload the page.

## Expect

- After step 2, the panel offers `Translate 3 locales`: the user may translate.
- In the panel, Français reads `Up to date`; Deutsch and Español read `Not translated`.
- In Français, the Title field reads `fr:Scenario H01` and the Seo Title field reads
  `fr:Scenario H01 SEO`.
- In English, the Title field still reads `Scenario H01`.
