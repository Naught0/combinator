import { hashList } from "@/util/hash";
import { generateAnimation } from "./generate";

/**
 * Animations written by hand, for combos whose steps leave too much out to be
 * read in full. Files are named <combo id>.<fingerprint>.json, and each becomes
 * its own chunk.
 */
const files = import.meta.glob<ComboAnimation>("./data/*.json", {
  import: "default",
});

const animations = new Map(
  Object.entries(files).map(([path, load]) => {
    const [, id, fingerprint] = /([^/.]+)\.([^/.]+)\.json$/.exec(path) ?? [];
    return [id, { fingerprint, load }];
  }),
);

/** The file for a combo, unless Commander Spellbook has reworded it since */
function findFile(combo: AlmostIncluded) {
  const animation = animations.get(combo.id);
  if (!animation) return;
  const { description, otherPrerequisites, manaNeeded } = combo;
  const fingerprint = hashList([description, otherPrerequisites, manaNeeded]);
  return fingerprint === animation.fingerprint ? animation.load : undefined;
}

/** The combo's file, or else an animation written from its steps */
export async function loadAnimation(combo: AlmostIncluded, cards: DeckCard[]) {
  return (await findFile(combo)?.()) ?? generateAnimation(combo, cards);
}
