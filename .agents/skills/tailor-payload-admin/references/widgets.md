# Choosing the widgets

Decide what each dashboard should tell people before you think about how it looks. Otherwise you end up filling a grid with attractive widgets nobody needs.

## Make the list

Go through the jobs in the findings. Where a number, a trend, a list or a shortcut would help, add a row to `docs/admin-widgets.md`:

| Column | What to write |
|---|---|
| Title | What the editor will read, such as "New quote requests" |
| Question | What it answers, with the ID of the finding: "Which request has waited longest? (P1)" |
| Kind | The kit's widget kind that fits the question. The kit's README lists them under "Dashboard" |
| Data | The collection, fields and filter |
| When empty | What the editor reads when there's nothing to show |
| Roles | Who may see it, and who has it from the start |

Check every field against the schema. A typo won't always fail: you may get an empty widget, a wrong total or a misleading label. If the data a question needs isn't stored anywhere, leave the widget out and tell the lead which field is missing.

Start with one of the kit's own kinds. If it looks right but needs different data, give it your own query. Write a new widget only when neither works. The README explains how to do both, and what changes with very large collections.

## Leave out

- Decoration: clocks, greetings, charts that answer no question.
- Links that are already in the sidebar.
- Numbers nobody can do anything about.

Record what you left out and why, so it isn't suggested again.

## Arrange each dashboard

- Start with the role's most frequent job. That may be a list of what's waiting, upcoming events or unfinished drafts. Start with numbers only if numbers are what this person looks for first.
- Keep it short, usually six to nine widgets, with what matters most visible without scrolling. The rest can be available for people to switch on themselves.
- Make each row fill the full width, using the widget widths Payload offers.
- If people approve content and the project uses the workflows plugin, give them that plugin's widget.

Two clients should rarely end up with the same dashboard. If yours looks like the kit's example or an earlier project, go back to the jobs.
