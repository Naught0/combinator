import { hashList } from "@/util/hash";

/**
 * Files are named <combo id>.<fingerprint>.json. Each becomes its own chunk, so
 * the main bundle only holds the list of names.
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

/**
 * The loader for a combo's animation, if it has one. A combo that Commander
 * Spellbook has reworded since it was animated has none until it is reviewed.
 */
export function findAnimation(combo: AlmostIncluded) {
  const animation = animations.get(combo.id);
  if (!animation) return;
  const { description, otherPrerequisites, manaNeeded } = combo;
  const fingerprint = hashList([description, otherPrerequisites, manaNeeded]);
  return fingerprint === animation.fingerprint ? animation.load : undefined;
}
