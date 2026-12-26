import type { Frame, Zone } from "../frames";
import { buildFrames, ZONES } from "../frames";
import { generateAnimation } from "../generate";
import cardData from "./fixtures/cards.json";
import comboData from "./fixtures/combos.json";

/** The animated combos as Combinator's server returns them, and their cards */
export const combos = comboData as unknown as AlmostIncluded[];
export const cards: DeckCard[] = cardData;

/** Animation files by the combo id in their name */
export const files = new Map(
  Object.entries(
    import.meta.glob<ComboAnimation>("../data/*.json", {
      eager: true,
      import: "default",
    }),
  ).map(([path, animation]) => [
    path.replace(/^.*\/|\..*$/g, "").split(".")[0],
    animation,
  ]),
);

export function getCombo(id: string) {
  const combo = combos.find((c) => c.id === id);
  const animation = combo && (files.get(id) ?? generateAnimation(combo, cards));
  if (!combo || !animation) throw new Error(`No animated combo ${id}`);
  return { combo, animation, frames: buildFrames(combo, animation, cards) };
}

/** The frames that play from one press */
export const pressed = (frames: Frame[], move: number) =>
  frames.filter((f) => f.move === move);

export const zoneOf = (frame: Frame, id: string): Zone | undefined =>
  ZONES.find((z) => frame.zones[z].includes(id));

/** Names per combo, for readable test titles */
export const titles = combos.map(
  (c) => [c.uses.map((u) => u.card?.name).join(" + "), c.id] as const,
);
