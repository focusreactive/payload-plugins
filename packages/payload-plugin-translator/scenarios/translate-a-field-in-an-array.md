# Translate fields inside an array row and inside nested blocks

## Stand

apps/dev — as set up by the skill.

## Start

- Playgrounds → Scenario E05, in English, has in its Deep Nest block: Items → Item 02 Label
  `Item two label (en)`; Nested → Inner Inner Text `Inner text — one block deep (en)`; and in that
  Inner block, Leaves → Leaf Deep Text `Deep text — three blocks deep (en)`.
- In Français, the Title, the Label fields of Item 01 and Item 02, Inner Text and Deep Text are
  empty.

## Steps

1. Open Playgrounds → Scenario E05 and switch the locale to Français.
2. In the Deep Nest block, under Items → Item 02, above the Label field, press "EN → FR"
   ("Translate Label from English into Français").
3. Under Nested → Inner, above the Inner Text field, press "EN → FR"
   ("Translate Inner Text from English into Français").
4. Under Leaves → Leaf, above the Deep Text field, press "EN → FR"
   ("Translate Deep Text from English into Français").
5. Wait until each of the three controls offers "Undo" and "Again".
6. Press "Save Draft", and reload the page. ("Publish changes" is refused here: the French Title is
   required and empty.)

## Expect

- Item 02 Label reads `fr:Item two label (en)`.
- Item 01 Label is still empty.
- Inner Text reads `fr:Inner text — one block deep (en)`.
- Deep Text reads `fr:Deep text — three blocks deep (en)`.
