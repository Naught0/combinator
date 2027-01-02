import { useMemo } from "react";
import { cardNameToImageSrc } from "../services/scryfall";
import { filledTemplates } from "../templates";

/** A combo's pieces: the deck cards it uses, those plus the card being
 * added (for images), and the template slots still to fill. The dialog shows
 * the whole combo, so a template being added is one of its pieces there. */
export function useComboPieces({
  combo,
  cards,
  missingCard,
  missingIsTemplate = false,
  missingSlot,
}: {
  combo: AlmostIncluded;
  cards: DeckCard[];
  missingCard?: string;
  missingIsTemplate?: boolean;
  missingSlot?: number;
}) {
  const deckCards = useMemo(
    () =>
      combo.uses
        .map((comboCard) => cards.find((c) => c.name === comboCard.card?.name))
        .filter((c): c is DeckCard => !!c),
    [combo.uses, cards],
  );

  const cardStackCards = useMemo(
    () =>
      [
        missingCard && !missingIsTemplate
          ? {
              id: "missing-card",
              image: cardNameToImageSrc(missingCard),
              name: missingCard ?? "",
              oracle_text: "",
              type: "",
            }
          : null,
        ...deckCards,
      ].filter((c): c is DeckCard => !!c),
    [missingCard, missingIsTemplate, deckCards],
  );

  const templates = useMemo(
    () => filledTemplates(combo, missingSlot),
    [combo, missingSlot],
  );

  const dialogTemplates = useMemo(
    () => (missingIsTemplate ? filledTemplates(combo) : templates),
    [combo, missingIsTemplate, templates],
  );

  return { deckCards, cardStackCards, templates, dialogTemplates };
}
