# Combo animations

A combo with an animation file gets a "Play animation" button on its card, in
the list and in its dialog. The button opens a board that plays the combo move
by move. Combos without a file look the same as before.

Everything lives in `frontend/src/ComboAnimation`. The server only returns the
combo and its cards, as it does for the rest of the site.

## How it works

1. `animations.ts` looks for a file named after the combo in `data/`.
2. `frames.ts` plays the file's actions and keeps a snapshot of the board after
   each one: where every card is, floating mana, life, storm count and phases.
3. `layout.ts` works out where each card goes for a snapshot. It is arithmetic
   only, so nothing on the page has to be measured while a combo plays.
4. `Board.tsx` and `Card.tsx` draw the snapshot. Cards move with CSS transitions.
5. `usePlayback.ts` holds the current snapshot, the speed and what each button does.

The button is part of the page. The board is loaded when someone first opens an
animation, and each combo's file only when that combo is opened.

## Animation files

A file only holds what Commander Spellbook and Scryfall can't tell us. Names,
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
- `with` plays an action together with the one before it. `auto` plays it right
  after, without another press.
- Loops play two rounds.

Every field and action is described in `frontend/src/types/comboAnimation.d.ts`.

### The file name

Files are named `<combo id>.<fingerprint>.json`. The fingerprint is a hash of the
combo's steps, prerequisites and mana. When Commander Spellbook rewords a combo,
the fingerprint no longer matches and the button disappears, so an animation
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

## Adding a combo

1. Add its file to `data/`.
2. Add the combo to `tests/fixtures/combos.json`, as `POST /api/combo` returns
   it, and any new cards to `tests/fixtures/cards.json`.
3. Run `pnpm test -u` and read the new snapshot. It lists every move in words.

## Tests

- `pnpm test` in `frontend` plays every animation and checks the board, playback
  and dialog.
- `uv run pytest tests/test_animations.py` in `server` checks the combo and card
  data the animations depend on.
