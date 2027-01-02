import { manaSymbolsToText } from "../manaFontMap";
import { filledTemplates, templateLabel } from "../templates";
import { cardKey } from "./commander";

/** A card and the combos it's a piece of. */
export interface ComboCard {
  name: string;
  combos: AlmostIncluded[];
}

const byComboCount = (a: ComboCard, b: ComboCard) =>
  b.combos.length - a.combos.length || a.name.localeCompare(b.name);

function collect(
  combos: AlmostIncluded[],
  pick: (names: string[]) => string[],
) {
  const cards = new Map<string, ComboCard>();
  for (const combo of combos) {
    const names = combo.uses.flatMap((u) => (u.card ? [u.card.name] : []));
    for (const name of pick([...new Set(names)])) {
      const key = cardKey(name);
      const card = cards.get(key);
      if (card) card.combos.push(combo);
      else cards.set(key, { name, combos: [combo] });
    }
  }
  return cards;
}

/** A combo by its pieces, as plain text: "Kiki-Jiki + Zealous Conscripts" */
export const comboName = (combo: AlmostIncluded) =>
  [
    ...combo.uses.flatMap((u) => (u.card ? [u.card.name] : [])),
    ...filledTemplates(combo).map((t) => manaSymbolsToText(templateLabel(t))),
  ].join(" + ");

export interface DeckComboInsights {
  /** The deck's cards by how many of its combos need them, most first */
  pieces: ComboCard[];
  /** Cards that would complete combos, most first */
  completers: ComboCard[];
  /** Keys of the deck's cards in any combo it has or is one card short of */
  involved: Set<string>;
}

export function getComboInsights(
  cards: DeckCard[],
  included: AlmostIncluded[],
  almostIncluded: AlmostIncluded[],
): DeckComboInsights {
  const deck = new Set(cards.map((c) => cardKey(c.name)));
  const has = (name: string) => deck.has(cardKey(name));
  const pieces = collect(included, (names) => names.filter(has));
  const nearly = collect(almostIncluded, (names) => names.filter(has));
  // Short of a "any card like X" slot rather than a named card: nothing to pick
  const completers = collect(almostIncluded, (names) => {
    const missing = names.filter((n) => !has(n));
    return missing.length === 1 ? missing : [];
  });
  return {
    pieces: [...pieces.values()].sort(byComboCount),
    completers: [...completers.values()].sort(byComboCount),
    involved: new Set([...pieces.keys(), ...nearly.keys()]),
  };
}

/** What a set of combos gets you, the most common and most decisive first. */
export function comboResults(combos: AlmostIncluded[]) {
  const counts = new Map<string, number>();
  for (const { feature } of combos.flatMap((c) => c.produces))
    counts.set(feature.name, (counts.get(feature.name) ?? 0) + 1);
  const decisive = (name: string) =>
    /^win the game/i.test(name) ? 2 : /^infinite/i.test(name) ? 1 : 0;
  return [...counts]
    .sort(([a, m], [b, n]) => decisive(b) - decisive(a) || n - m)
    .map(([name]) => name);
}
