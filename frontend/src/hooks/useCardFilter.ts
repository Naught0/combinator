import { createContext, useCallback, useMemo, useState } from "react";
import { cardKey } from "../util/commander";

/** The cards picked to filter combos by, and how to pick or drop one. Null
 * where combos can't be filtered, so card names there aren't buttons. */
export const CardFilterContext = createContext<{
  picked: string[];
  toggle: (name: string) => void;
} | null>(null);

const usesCard = (combo: AlmostIncluded, name: string) =>
  combo.uses.some((u) => u.card?.name === name);

/** Narrows combos down to those that use every picked card */
export function useCardFilter(cards: DeckCard[]) {
  const [names, setNames] = useState<string[]>([]);
  // A card that left the deck stops filtering
  const picked = useMemo(
    () =>
      names.filter((n) => cards.some((c) => cardKey(c.name) === cardKey(n))),
    [names, cards],
  );
  const toggle = useCallback(
    (name: string) =>
      setNames((prev) =>
        prev.includes(name) ? prev.filter((n) => n !== name) : [...prev, name],
      ),
    [],
  );
  const clear = useCallback(() => setNames([]), []);
  const context = useMemo(() => ({ picked, toggle }), [picked, toggle]);
  return { picked, toggle, clear, context };
}

export const withCards = (combos: AlmostIncluded[], names: string[]) =>
  names.length
    ? combos.filter((c) => names.every((n) => usesCard(c, n)))
    : combos;
