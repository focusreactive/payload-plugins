# A user without the bulk right has no Translate above the list

## Stand

apps/dev — as set up by the skill, signed in as `dev@example.com` / `dev123456`: a user with no
role, who may translate one document but not translate in bulk. An editor sees "Cancel queued"
and "Translate" between the search bar and the rows of the same list. Nothing is queued.

## Start

- Signed in as `dev@example.com`.

## Steps

1. Open Articles and switch the locale to English.
2. Tick the first row of the list.
3. Untick it again.

## Expect

- After step 1, there is no "Translate" and no "Cancel queued" button between the search bar and
  the rows.
- After step 2, the header reads `1 selected` with Payload's own "Edit" and "Delete", and still
  no "Translate" button appears.
- The Translations column still shows its locale chips (`de`, `fr`, `es`) on every row.
