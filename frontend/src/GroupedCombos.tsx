import { useMemo } from "react";
import { CollapsibleGroup } from "./CollapsibleGroup";
import { useLayout } from "./hooks/useListControls";
import type { MissingGroup } from "./hooks/useComboData";

export function GroupedCombos({
  data,
  cards,
}: {
  data: MissingGroup[];
  cards: DeckCard[];
}) {
  const { layout } = useLayout();
  const sortedEntries = useMemo(
    () => [...data].sort((a, b) => b.combos.length - a.combos.length),
    [data],
  );

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      {sortedEntries.map(({ name, isTemplate, combos, missingSlots }) => (
        <CollapsibleGroup
          key={`${isTemplate ? "template" : "card"}:${name}`}
          cardName={name}
          isTemplate={isTemplate}
          combos={combos}
          missingSlots={missingSlots}
          cards={cards}
          layout={layout}
        />
      ))}
    </div>
  );
}
