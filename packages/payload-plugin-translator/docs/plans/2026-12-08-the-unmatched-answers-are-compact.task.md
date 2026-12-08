## Task — the answers for blocks that don't match are compact

### Task restatement

In the document panel's field tree, a list whose blocks in the translation do not match the
original's asks the editor what to do with them. Today the two answers are long sentences stacked
one under the other, and once one is chosen a block diagram ("For example": Original / Translation
now / After) opens in the flow under the consequence line, so the list's question takes a lot of
height, worst at the third nesting level of a 360px panel. This task makes it compact:

- The answers are named "Add after them" and "Replace them". The consequence line under them stays
  as it is: it names what is added or replaced and that blocks made by hand are lost.
- The two answers sit in one row and wrap to the next line when there is no room; they are never
  cut and never overflow.
- The diagram leaves the flow and opens from an info icon at the end of the consequence line, named
  "Example of the result"; its content is the same diagram.
- The "Doesn't match" tag and the tag legend say why the blocks wait: "made by hand, so translation
  skips them until you choose what to do with them."

Risk: **low**. One shared control (`ChoiceGroup`) changes, and it has one caller; the words live in
one model file; the panel suite pins the behaviour. The layout part is visible only in a browser.

### What already exists

- Platform: `flex-wrap: wrap` on a flex row wraps items that do not fit; a `<label>` wrapping its
  radio keeps the name and the hit area together.
- Project: `shared/ui/InfoPopover` is the panel's way to disclose detail behind an icon (already
  used in the same tree for "added whole" and "own blocks"); `shared/ui/ChoiceGroup` renders the
  radios and the consequence line; `entities/translation/ui/BlockExample` is the diagram.
- Verdict: nothing new is built; the change reuses all three.

### Decisions

1. **Row layout lives inside `ChoiceGroup`, with no layout prop.** The radios become a wrapping
   row in the control's own stylesheet. Lost: a `direction` option on the control — `ChoiceGroup`
   has one caller, so the other value of such an option would have no caller and would be
   speculative code; a style override from the caller lost because a control's layout belongs to
   the control. A future caller that needs a column adds the option then.
2. **The consequence line carries the info icon.** `ChoiceGroup`'s `consequence` becomes a React
   node and its `children` slot goes away; the caller passes the sentence followed by the
   `InfoPopover`, so the icon sits at the end of the same line. Lost: rendering `children` inside
   the consequence paragraph — it ties an unnamed slot to one position; a separate prop for "the
   thing after the consequence" — one more prop for what a node already expresses.
3. **The diagram keeps its look and stays hidden from screen readers.** The words of the
   consequence line already say what happens; the diagram only shows it. Lost: exposing the
   diagram to screen readers — struck-through blocks read as present.
4. **The words stay in `model/unmatchedBlockWords.ts`**, the one place the tag, the legend and the
   answers already take their text from.

### Acceptance Criteria

| # | Criterion | How it is checked |
|---|---|---|
| AC1 | The answers read "Add after them" and "Replace them" | `unmatchedBlockWords.test.ts`; panel test reads the radio labels |
| AC2 | The consequence line is unchanged: "2 English blocks are translated and added after these 3. Expect repeats." / "These 3 blocks are replaced by the 2 translated English blocks. Blocks made by hand are lost." | existing tests in `unmatchedBlockWords.test.ts` and the panel test stay green unchanged |
| AC3 | Once an answer is chosen, no diagram is in the flow; an "Example of the result" button sits inside the consequence line, and activating it shows the diagram ("For example", Original / Translation now / After) | panel test in `TranslateDocument.test.tsx` |
| AC4 | With no answer chosen there is neither a consequence line nor the example button | panel test |
| AC5 | The tag's name reads "3 Don't match: made by hand, so translation skips them until you choose what to do with them." and the legend entry "Made by hand, so translation skips them until you choose what to do with them." | `unmatchedBlockWords.test.ts`; panel legend and row tests |
| AC6 | The two radios sit side by side when there is room and wrap without cutting or sideways overflow at a 360px panel, at the third nesting level of the tree | browser, sandbox blocks-lab 4 / 5 in German, measured box positions and `scrollWidth` vs `clientWidth` |
| AC7 | The package suite, `check-types` and `lint` pass | `bun run test` in the package, `bun run check-types` and `bun run lint` at the root, exit codes |
| AC8 | The README is updated only if it quotes a changed string | `grep` of the README for the old strings |

### Pre-flight

- AC1 — `grep -c "Add after them" model/unmatchedBlockWords.ts` → 0 · change (fails now).
- AC2 — existing consequence tests green on the untouched tree · invariant.
- AC3 — `UnlinkedListAnswers.tsx:36` renders `BlockExample` in the flow · change (fails now).
- AC4 — panel test already asserts no consequence before an answer · invariant.
- AC5 — `grep -c "translation skips them"` → 0 · change (fails now).
- AC6 — `ChoiceGroup/styles.module.scss:10` `.choices` is `flex-direction: column` · change (fails now).
- AC7 — run on the untouched tree before editing · invariant.
- AC8 — README has no match for the old strings · invariant (no edit expected).

### Risk notes

- The popover renders in a portal; tests read it from the document, not from the panel.
- A popover whose content is hidden from screen readers opens empty for them; the consequence
  line, which precedes the trigger, carries the meaning in words.
- `InfoPopover` content is capped at 280px wide; the "After" row of five blocks must fit or wrap.

### Open questions

None.

### Decisions by the owner

2026-12-08 — approved by the owner: build as written.
