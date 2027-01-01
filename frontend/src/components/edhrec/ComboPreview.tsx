import { useMemo, useState } from "react";
import { ComboTitle } from "@/Combo";
import { ComboDialog, MaximizeIcon } from "@/ComboDialog";
import { useComboPieces } from "@/hooks/useComboPieces";
import type { ComboNav } from "@/hooks/useComboDialog";
import { comboName } from "@/util/comboInsights";

function PreviewDialog({
  combo,
  cardName,
  cards,
  nav,
  onClose,
}: {
  combo: AlmostIncluded;
  cardName: string;
  cards: DeckCard[];
  nav?: ComboNav;
  onClose: () => void;
}) {
  const pieces = useComboPieces({ combo, cards, missingCard: cardName });
  return (
    <ComboDialog
      combo={combo}
      title={
        <ComboTitle
          missingCard={cardName}
          deckCards={pieces.deckCards}
          templates={pieces.templates}
          hoverable={false}
          inDialog
        />
      }
      cards={pieces.cardStackCards}
      templates={pieces.dialogTemplates}
      onClose={onClose}
      nav={nav}
    />
  );
}

/** How many combos a card would complete; opens them to step through. */
export function ComboPreview({
  cardName,
  combos,
  cards,
}: {
  /** The card the deck is missing */
  cardName: string;
  combos: AlmostIncluded[];
  cards: DeckCard[];
}) {
  const [index, setIndex] = useState<number | null>(null);
  const names = useMemo(() => combos.map(comboName), [combos]);
  const total = combos.length;
  const combo = index === null ? undefined : combos[index];
  const label = `+${total} ${total === 1 ? "combo" : "combos"}`;
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`${label} with ${cardName}`}
        onClick={() => setIndex(0)}
        className="inline-flex min-h-7 items-center gap-1.5 rounded-full bg-matisse-600 px-2.5 py-0.5 text-xs font-semibold text-zinc-50 transition-colors hover:bg-matisse-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300"
      >
        {label}
        <MaximizeIcon className="size-3" />
      </button>
      {combo && index !== null && (
        <PreviewDialog
          // A fresh dialog for each, so it starts scrolled to the top
          key={combo.id}
          combo={combo}
          cardName={cardName}
          cards={cards}
          onClose={() => setIndex(null)}
          nav={
            total > 1
              ? {
                  index,
                  total,
                  names,
                  onSelect: setIndex,
                  onPrev: () => setIndex((index - 1 + total) % total),
                  onNext: () => setIndex((index + 1) % total),
                }
              : undefined
          }
        />
      )}
    </>
  );
}
