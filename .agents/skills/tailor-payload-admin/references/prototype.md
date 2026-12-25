# The prototype

The prototype is one HTML page that lets the lead see and click through the new admin before you build it. Keep it for reference afterwards, but build the real admin from scratch.

## Prepare

1. **Sample data.** If the database is too empty for the charts and lists to make sense, write realistic data to `docs/admin-demo-data.json`. Use the project's real fields, product names and page titles, but invent the people and companies. Store dates as a number of days before or after today, and cover the last 180 days so that comparisons with the previous period work. Step 4 loads the same file, so the finished admin will match what was approved.
2. **Brand.** Take the colours, fonts, corners and shadows from the code of the client's website. Fill in every colour the kit's theme requires, in light and dark. If the site lacks one, derive it from the site's own colours. Leave out the optional ones for the charts: the kit derives matching chart lines from the rest. The sidebar has no colours of its own, it uses the page's. Get the logo in a version for a light background and one for a dark background, and check that it reads at 32 pixels high.
3. **Direction.** Use the `frontend-design` skill to describe in a few lines what should make this admin feel like this client's. Keep the colours calm, because people look at this all day. The brand shows in the accent, the logo, the fonts and the client's own words. Don't colour the sidebar, and don't give one card another background than the cards beside it: each pulls the eye away from the work.

## What to show

- **The whole admin around the content:** the sidebar with its real areas, open and collapsed, the top bar, and the light and dark themes. Search finds records, and Create opens a form with the collection's real fields.
- **The sidebar as the kit builds it:** a rail of areas, each an icon with a caption, and one panel beside it with the links of the picked area. Home comes first, with the logo, the dashboard, what waits for someone, pinned links and recent documents. Let the lead click every area, and show the areas each role gets. Don't draw another kind of sidebar, and don't add lists, lines or labels to this one.
- **A dashboard for each role,** with a date range that really changes the numbers.
- **The settings window,** where the lead can switch between roles and choose the widgets each one starts with. It also holds the site settings that leave the sidebar, such as accounts and redirects. Show what a widget looks like while it loads, when it's empty, when access is denied and when it fails.
- **One list and one edit form, restyled.** Choose the ones people use most, and show the filter chips, statuses and field layout you plan to build.
- **The current admin next to the new one,** for each role and for the login page. Use screenshots if it runs.
- **The reason for each change,** in one sentence with the ID of the finding: "New requests are at the top of the sidebar, because today they wait until someone filters the list (P1)." If you can't write that sentence, remove the change. Branding and the rules in [admin-rules.md](admin-rules.md), such as an icon for every area of the sidebar, need no finding: leave them in and skip the sentence.
- **Two options where both make sense,** with the trade-off in a line each.
- **What you won't build,** and why.

Use the client's real labels and content, so that the lead can recognise them.

Show only what can be built, and show it the way the kit builds it. Take the sizes, spacing and states from the kit's own CSS files (in its `dist` folder, or `src` on GitHub) and the icons from the [Lucide](https://lucide.dev) set it ships. Shapes drawn from memory come out subtly wrong. If the kit doesn't offer something, mark it as custom work. Also mark the controls that exist only for the review, such as the role switcher.

## Before you share it

- Look at every screen at 1280, 1440 and 1920 pixels, in both themes. Fix cut-off labels, broken icons, uneven cards and text that's hard to read (contrast below 4.5:1).
- Follow the left and right edges of the cards down each dashboard. They must fall on the same few lines in every row, including the dividers inside a band of numbers.
- Imagine it with another client's logo. If it would work just as well, it's too generic, so go back to the findings.
- Make sure it contains no real names, email addresses or quotes.

If you can publish a private page from this session, do that and share the link. Otherwise save it as `docs/admin-prototype.html`. Tell the lead which you did, and record it in `docs/admin-experience.md`.
