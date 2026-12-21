import { replaceManaSymbols } from "./manaFontMap";
import * as button from "./components/ui/button";
import { CardStack } from "./CardStack";
import { memo, useEffect, useMemo, useState } from "react";
import {
  faCaretDown,
  faCaretRight,
  faPlus,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { HoverableCard } from "./HoverableCard";
import { cardNameToImageSrc } from "./services/scryfall";
import { cn } from "./lib/utils";
import { filledTemplates, TemplateSlot, templateLabel } from "./TemplateSlot";

interface props {
  combo: AlmostIncluded;
  initialExpanded?: boolean;
  cards: DeckCard[];
  showImages?: boolean;
  missingCard?: string;
  missingIsTemplate?: boolean;
  /** Id of the template slot the missing card fills, if any */
  missingSlot?: number;
  className?: string;
}

function ComboCardHeading({
  card,
  isHoverable,
}: {
  card: Partial<DeckCard> & { name: string };
  isHoverable?: boolean;
}) {
  const className = "font-serif text-xl font-bold";
  return isHoverable ? (
    <HoverableCard
      cardName={card.name}
      image={card.image}
      className={className}
    />
  ) : (
    <p className={className}>{card.name}</p>
  );
}

export const Combo = memo(function Combo({
  combo,
  initialExpanded,
  cards,
  showImages = true,
  missingCard,
  missingIsTemplate = false,
  missingSlot,
  className,
}: props) {
  const [expanded, setExpanded] = useState(initialExpanded);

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

  useEffect(() => {
    setExpanded(initialExpanded);
  }, [initialExpanded]);

  return (
    <div
      className={cn(
        "z-10 flex flex-grow flex-col gap-3 rounded-xl border border-zinc-700 bg-zinc-800 p-6 text-sm shadow-md shadow-black/20 sm:min-w-80 sm:text-base",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-center gap-2 md:justify-start">
        {missingCard &&
          (missingIsTemplate ? (
            <TemplateSlot
              name={missingCard}
              className="font-serif text-xl font-bold"
            />
          ) : (
            <ComboCardHeading
              card={{ name: missingCard }}
              isHoverable={!showImages}
            />
          ))}
        {deckCards.map((c, idx) => (
          <div
            className="inline-flex items-center gap-2 whitespace-nowrap"
            key={c.id}
          >
            {(idx !== 0 || !!missingCard) && (
              <FontAwesomeIcon
                icon={faPlus}
                className="text-zinc-400"
                onClick={() => setExpanded(!expanded)}
              />
            )}
            <ComboCardHeading key={c.id} card={c} isHoverable={!showImages} />
          </div>
        ))}
        {filledTemplates(combo, missingSlot).map((t, idx) => (
          <div
            className="inline-flex items-center gap-2"
            key={`template-${t.template.id}`}
          >
            {(idx !== 0 || !!missingCard || deckCards.length > 0) && (
              <FontAwesomeIcon icon={faPlus} className="text-zinc-400" />
            )}
            <TemplateSlot name={templateLabel(t)} className="text-base" />
          </div>
        ))}
      </div>
      <div
        className={`flex flex-col flex-wrap items-center justify-start gap-3 md:flex-col md:items-start`}
      >
        {showImages && <CardStack cards={cardStackCards} />}
        <div className="flex w-full flex-col items-start gap-3">
          <div>
            <p className="font-bold">Effects</p>
            <ul className="list text-sm">
              {combo.produces.map((produces) => (
                <li key={produces.feature.id}>{produces.feature.name}</li>
              ))}
            </ul>
          </div>
        </div>

        <button.Button
          className="inline-flex w-full items-center border border-zinc-500"
          onClick={() => setExpanded((prev) => !prev)}
          size="sm"
          variant="ghost"
        >
          <FontAwesomeIcon icon={expanded ? faCaretDown : faCaretRight} />
          {expanded ? "Hide steps" : "Show steps"}
        </button.Button>
      </div>
      {expanded && (
        <div className="flex flex-row flex-wrap justify-start rounded-b-md border-t border-t-zinc-600 py-3">
          <div className="grid gap-2">
            {!!combo.otherPrerequisites?.trim() && (
              <div className="flex flex-1 basis-5/12 flex-col sm:min-w-72">
                <p className="font-bold">Prerequisites</p>
                <ul className="list text-sm">
                  {combo.otherPrerequisites
                    .split(".")
                    .filter((p) => p.trim())
                    .map((p, idx) => (
                      <li key={`combo-${combo.id}-${p}-${idx}`}>
                        {replaceManaSymbols(p)}
                      </li>
                    ))}
                </ul>
              </div>
            )}
            <div className="flex flex-1 basis-5/12 flex-col sm:min-w-72">
              <p className="font-bold">Steps</p>
              <ol className="list text-sm">
                {combo.description
                  .split(".")
                  .filter((t) => t.trim().length > 0)
                  .map((s, idx) => (
                    <li key={`${combo.id}-${idx}`}>{replaceManaSymbols(s)}</li>
                  ))}
              </ol>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
