import { useMemo, useState } from "react";

const toLegalityKey = (format: string) =>
  format.replace(/_(\w)/g, (_, c: string) => c.toUpperCase());

export const useFilteredCombos = ({
  deckData,
  combos,
  format,
  showIllegal = false,
}: {
  deckData: DeckData;
  combos: AlmostIncluded[];
  format?: string | null;
  showIllegal?: boolean;
}) => {
  const [filter, setFilter] = useState("");
  const filteredCombos = useMemo(() => {
    const f = filter.toLowerCase();
    const legalityKey =
      format && !showIllegal ? toLegalityKey(format) : undefined;
    return combos.filter((c) => {
      if (legalityKey && c.legalities?.[legalityKey] === false) return false;
      const inMeta = [c.description, c.otherPrerequisites].some((s) =>
        s.toLowerCase().includes(f),
      );
      const inCards = c.uses.some((u) =>
        u.card?.name.toLowerCase().includes(f),
      );
      const inProduces = c.produces.some((p) =>
        p.feature.name?.toLowerCase().includes(f),
      );

      return inMeta || inCards || inProduces;
    });
  }, [filter, combos, format, showIllegal]);

  const groupedByMissing = useMemo(() => {
    if (!deckData?.cards || !filteredCombos) return;

    const deckCards = deckData.cards.map((c) => c.name);
    const comboCards = filteredCombos.flatMap((c) =>
      c.uses.map((u) => u.card?.name).filter((u) => !!u),
    );
    const missingCards = comboCards.filter((c) => !deckCards.includes(c ?? ""));
    const grouped: Record<string, AlmostIncluded[]> = {};
    for (const card of missingCards) {
      if (!card) continue;
      grouped[card] = filteredCombos.filter((combo) =>
        combo.uses.map((c) => c.card?.name).includes(card),
      );
    }
    return grouped;
  }, [filteredCombos, deckData]);

  return { filteredCombos, groupedByMissing, setFilter, filter };
};
