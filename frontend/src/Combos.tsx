import { Combo } from "./Combo";
import { Layout } from "./layout";
import { MasonryLayout } from "./MasonryLayout";
import {
  useExpandAll,
  useLayout,
  useShowImages,
} from "./hooks/useListControls";
import { Hyperlink } from "./Hyperlink";
import { ComboTable } from "./ComboTable";
import { ComboNavProvider } from "./ComboDialog";

export function Combos({
  noCombos,
  filtering,
  noFilteredCombos,
  deckData,
  filteredCombos,
}: {
  noCombos: boolean;
  /** Whether a search or picked cards narrow the combos down */
  filtering: boolean;
  noFilteredCombos: boolean;
  deckData: DeckData;
  filteredCombos: AlmostIncluded[];
}) {
  const { expandAll } = useExpandAll();
  const { showImages } = useShowImages();
  const { layout } = useLayout();

  return (
    <div className="flex flex-col gap-3">
      {noCombos && (
        <h1 className="text-2xl">
          Pro Tip: Try adding some{" "}
          <Hyperlink href="https://commanderspellbook.com/">combos</Hyperlink>{" "}
          to your list
        </h1>
      )}
      {filtering && !noCombos && noFilteredCombos && (
        <h1 className="mt-6 text-2xl">No combos matching search</h1>
      )}
      {filteredCombos && layout === Layout.GRID && (
        <ComboNavProvider combos={filteredCombos}>
          <MasonryLayout
            items={filteredCombos.map((c) => (
              <Combo
                showImages={showImages}
                initialExpanded={expandAll}
                cards={deckData.cards ?? []}
                key={c.id}
                combo={c}
              />
            ))}
          />
        </ComboNavProvider>
      )}
      {filteredCombos && layout === Layout.LIST && (
        <ComboTable combos={filteredCombos} cards={deckData.cards} />
      )}
    </div>
  );
}
