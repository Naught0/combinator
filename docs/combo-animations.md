# Combo animations

Every combo has a play button on its card, in the list and in its
dialog. The button opens a board that goes through the combo step by step, with
the written step above the cards. It opens on the prerequisites and results, and
ends on the results. Each press of Next makes one change; nothing plays by itself. Only combos with a card that starts in the
command zone have no button, since the board has no place for it.

Everything lives in `frontend/src/ComboAnimation`. The server only returns the
combo and its cards, as it does for the rest of the site.

## How it works

1. `generate.ts` reads the combo's written steps and prerequisites and writes
   its animation: a list of moves, in the format below. `wording.ts` holds the
   words Commander Spellbook uses.
2. `frames.ts` plays the moves and keeps a snapshot of the board after each one:
   where every card is, floating mana, life, storm count and phases. It refuses
   moves that aren't possible, such as casting a card from the wrong zone.
3. `layout.ts` works out where each card goes for a snapshot. It is arithmetic
   only, so nothing on the page has to be measured while a combo plays.
4. `Board.tsx` and `Card.tsx` draw the snapshot on one playmat. Cards move with
   CSS transitions, and a dashed outline marks where each one came from.
5. `usePlayback.ts` holds the current snapshot and what each button does.

The button is part of the page. Everything else is loaded when someone first
opens an animation.

### In full or in part

A combo plays in full if every word of its steps is understood and every move
works on the board. Its loop is played twice, and has to end up where it began.

Otherwise it goes through the steps once. Steps that can be read still tap,
move and create cards. In the others, keywords such as "sacrificing", "exiling"
and "returning" still move the cards they name, unless the sentence says it might
not happen ("if", "instead"). The other cards they name are marked. If a later
step says a card is somewhere else by then, it moves there. If a step sacrifices
"a creature" and there is none, the combo starts with one.

To teach it a new wording, add a rule to `generate.ts` and a case to
`tests/generate.test.ts`. `writeAnimation` throws an error with the words that
weren't understood.

## Animation files

A few combos leave too much out of their steps to be read in full, and have an
animation written by hand in `data/`. It replaces the generated one, in the same
format. A file only holds what Commander Spellbook and Scryfall can't tell us. Names,
images, rules text, written steps, results and starting zones come from the
combo and card data the page already has.

```json
{
  "steps": [
    [
      { "do": "activate", "card": "4050" },
      { "do": "sacrifice", "card": "2577", "with": true },
      { "do": "mana", "card": "4050", "add": "{B}", "with": true }
    ],
    [
      { "do": "cast", "card": "2577", "from": "graveyard", "pay": "{B}" },
      { "do": "resolve", "card": "2577", "to": "battlefield" }
    ],
    { "repeat": { "from": 1, "times": 2, "note": "Repeats without limit" } }
  ],
  "objects": [
    { "id": "zombie", "name": "Any other Zombie", "zone": "battlefield" }
  ]
}
```

- `steps` has one entry per written step, in the same order.
- `card` is a Commander Spellbook card id, or the id of something the file adds,
  such as a token or an ability on the stack.
- `with` plays an action together with the one before it. `auto` marks one
  that follows from the action before it. It still takes its own press, except
  for a token that ceases to exist, which goes along with the next one.
- Loops play two rounds.

Every field and action is described in `frontend/src/types/comboAnimation.d.ts`.

### The file name

Files are named `<combo id>.<fingerprint>.json`. The fingerprint is a hash of the
combo's steps, prerequisites and mana. When Commander Spellbook rewords a combo,
the fingerprint no longer matches and the generated animation is used, so a file
never plays next to steps it wasn't made for. Check the file against the new
wording, then rename it.

This prints the name for a combo (Node 22.18 or later, from `frontend`):

```sh
node --input-type=module -e '
import { hashList } from "./src/util/hash.ts";
const id = process.argv[1];
const c = await (await fetch(`https://backend.commanderspellbook.com/variants/${id}/`)).json();
const prerequisites = `${c.notablePrerequisites ?? ""}\n${c.easyPrerequisites ?? ""}`;
console.log(`${id}.${hashList([c.description, prerequisites, c.manaNeeded])}.json`);
' 2577-4050
```

## Adding a file

1. Add its file to `data/`.
2. Add the combo to `tests/fixtures/combos.json`, as `POST /api/combo` returns
   it, and any new cards to `tests/fixtures/cards.json`.
3. Run `pnpm test -u` and read the new snapshot. It lists every move in words.

## Tests

- `pnpm test` in `frontend` plays every animation and checks the board, playback
  and dialog.
- `uv run pytest tests/test_animations.py` in `server` checks the combo and card
  data the animations depend on.
