## Task — a rebuild sits beside Translate

Design: canvas "Translator admin — 1.0", page "1.0 — first release", boards
"Document panel — every locale state", "… translate anew, needs a decision", "Collection panel —
the selection".

### Problem

- Controls in a locale row have different heights: the plugin `Button` is 32px, the "…" trigger is
  about 24×28 (`shared/ui/MoreMenu/styles.module.scss`).
- Primary buttons do not line up across rows: a row without "…" puts its button at the edge.
- "Translate anew" hides in "…" next to "Translate" and its name does not say how it differs. The
  only difference is that a rebuild removes blocks that exist only in the target locale.
- Help popovers use the whole help text as the trigger's accessible name.

### Decisions

1. **The rebuild is the second half of a split button glued to the row's translate action**
   (Translate / Translate again / Update | ▾), with one menu item "Rebuild from <source>…" that opens
   the existing confirmation. Rejected: a toggle (a sticky destructive mode turns the next ordinary
   click into a deletion); a per-list choice in the field tree (needs a server change and removes the
   quick path the owner wants).
2. **Built on the plugin's own `Button` and the existing Radix popover menu, not on
   `@payloadcms/ui` `Button` with `SubMenuPopupContent`.** The other controls in the row are the
   plugin's `Button`, so heights match by construction; component tests mock `@payloadcms/ui`
   wholesale, so a Payload button would be untestable there. `MoreMenu` gains the trigger look as a
   prop — its second caller is the arrow.
3. **Row actions sit flush with the row's right padding.** A grid that reserved width for an absent
   arrow or "…" left a wide empty margin and made a split button stick out past its neighbours;
   aligning every row's last control to the same right edge reads as one column.
4. **No standalone "…" on a row.** The behind row's "Hide until the source changes" joins the
   rebuild in the arrow menu, as Payload's Publish ▾ groups its secondary actions.
5. **An up-to-date row shows no actions.** Consequence: a rebuild of an up-to-date locale is not
   offered anywhere until the field tree gets a rebuild mode; switching to "Translate again | ▾" is
   one case in `RowControls`.
6. **Wire and scope names stay `anew` / `rebuild`**; only words a person reads change. Bulk panel:
   "Rebuild from the source locale" (checkbox and unlinked-lists answer), confirm "Rebuild".
7. **Help popovers get a short accessible name** ("About …"); each help text is one sentence.
8. **The shared `Confirm` keeps its "Keep" back label** — it serves the bulk panel too; the canvas
   says "Back", the difference is cosmetic and out of scope.
9. **No new dependency**: the menu stays a Radix popover with buttons; a menu-pattern widget
   (arrow-key navigation) is a follow-up.

10. **The field tree's footer sticks to the bottom of the panel's scroll area** while its tree is on
    screen, so "Translate · N" stays in reach in a long tree. A top rule separates it always; a
    shadow appears only while it is stuck, reported by an `IntersectionObserver` rooted at the
    scroll area (thresholds 0 and 1). Rejected: moving the button into the locale row (needs the
    picked state lifted across two features and the row itself pinned); a scroll-driven CSS
    animation (not supported in Firefox).
11. **Locale rows are divided by `--theme-elevation-150`**, the rows divider, so two expanded
    locales no longer run together: the old divider matched the expanded row's background.

12. **An open row translates from under its tree only.** The row's own buttons step aside while
    its tree is open, and the arrow menu moves to the button under the tree, so one place starts a
    translation at a time. The rebuild confirmation stays in the row, whichever arrow asked for it.
    An up-to-date row, silent when closed, reaches the rebuild this way.
13. **The panel names the run every start waits on.** One run at a time per document is the
    server's rule; while one is queued or running, a line under the header names its locales.
    A tooltip on the disabled buttons was rejected: browsers show none on a disabled button.
14. **The split button is a shared component** (`shared/ui/SplitButton`), light in a row and
    filled under a tree — two callers. Each half greys out on its own: the menu does not depend on
    the picked fields, so an empty pick must not make it look disabled.
15. **The field tree draws its levels.** A thin `--theme-elevation-150` line runs from the middle
    of a parent's checkbox (from the start of its name when there are no checkboxes) down along its
    children; the indent stays 1.25rem. A top-level branch is set apart by 0.5rem, and a group's
    name is 600. Elbows before every row and collapsing by the line were rejected: the first adds a
    mark per row beside the checkbox and the counts, the second is a new feature, not a style.

### Acceptance criteria

1. In the running admin, every control in a locale row measures 32px tall and "…" measures 32×32.
   Check: browser, computed sizes.
2. In the running admin, the last control of every row ends at the same right edge, on the row's
   padding.
   Check: browser, bounding boxes.
3. A written-by-hand, translated or behind row renders "<action> | ▾"; ▾ opens one item
   "Rebuild from English…"; choosing it shows the confirmation with "Rebuild Deutsch"; confirming
   sends `rebuild: true`. Check: component test.
4. No user-facing string contains "anew". Check: grep over `src/client` excluding tests and
   identifiers.
5. An up-to-date row renders no buttons. Check: component test.
6. Every `InfoPopover` trigger name is at most 40 characters. Check: grep of call sites.
7. Tests, check-types, lint and build pass. Check: their commands.

### Risk

Low: client-only change in one plugin, covered by component tests; no wire or server change.
