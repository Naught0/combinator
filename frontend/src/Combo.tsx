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
import { TemplateSlot } from "./TemplateSlot";
import { filledTemplates, templateLabel } from "./templates";
import { ComboDialog, ComboSteps, OpenComboButton } from "./ComboDialog";
import { useComboDialog } from "./hooks/useComboDialog";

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
  className = "font-serif text-xl font-bold",
}: {
  card: Partial<DeckCard> & { name: string };
  isHoverable?: boolean;
  className?: string;
}) {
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

/** Card names joined with plus signs, shared by the combo card and the
 * dialog; names get hover previews only when hoverable. The dialog's is
 * smaller on small screens. */
export function ComboTitle({
  missingCard,
  missingIsTemplate = false,
  deckCards,
  templates,
  hoverable,
  inDialog = false,
}: {
  missingCard?: string;
  missingIsTemplate?: boolean;
  deckCards: DeckCard[];
  templates: ReturnType<typeof filledTemplates>;
  hoverable: boolean;
  inDialog?: boolean;
}) {
  const nameClass = inDialog
    ? "font-serif text-base font-bold leading-tight text-white sm:text-lg lg:text-2xl"
    : undefined;
  const templateClass = inDialog ? "text-xs sm:text-sm" : "text-base";
  return (
    <>
      {missingCard &&
        (missingIsTemplate ? (
          <TemplateSlot
            name={missingCard}
            className={nameClass ?? "font-serif text-xl font-bold"}
          />
        ) : (
          <ComboCardHeading
            card={{ name: missingCard }}
            isHoverable={hoverable}
            className={nameClass}
          />
        ))}
      {deckCards.map((c, idx) => (
        <div className="inline-flex min-w-0 items-center gap-2" key={c.id}>
          {(idx !== 0 || !!missingCard) && (
            <FontAwesomeIcon icon={faPlus} className="text-zinc-400" />
          )}
          <ComboCardHeading
            card={c}
            isHoverable={hoverable}
            className={nameClass}
          />
        </div>
      ))}
      {templates.map((t, idx) => (
        <div
          className="inline-flex items-center gap-2"
          key={`template-${t.template.id}`}
        >
          {(idx !== 0 || !!missingCard || deckCards.length > 0) && (
            <FontAwesomeIcon icon={faPlus} className="text-zinc-400" />
          )}
          <TemplateSlot name={templateLabel(t)} className={templateClass} />
        </div>
      ))}
    </>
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
  useEffect(() => {
    setExpanded(initialExpanded);
  }, [initialExpanded]);
  const dialog = useComboDialog(combo.id);

  const pieces = useComboPieces({
    combo,
    cards,
    missingCard,
    missingIsTemplate,
    missingSlot,
  });
  const titleProps = {
    missingCard,
    missingIsTemplate,
    deckCards: pieces.deckCards,
    templates: pieces.templates,
  };

  return (
    <div
      className={cn(
        "z-10 flex flex-grow flex-col gap-3 rounded-xl border border-zinc-700 bg-zinc-800 p-6 text-sm shadow-md shadow-black/20 sm:min-w-80 sm:text-base",
        className,
      )}
    >
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
          <ComboTitle {...titleProps} hoverable={!showImages} />
        </div>
        {/* Stays top-right however the title wraps */}
        <OpenComboButton className="-mr-2 -mt-1" onClick={dialog.openDialog} />
      </div>
      <div
        className={`flex flex-col flex-wrap items-center justify-start gap-3 md:flex-col md:items-start`}
      >
        {showImages && <CardStack cards={pieces.cardStackCards} />}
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
          aria-expanded={expanded}
          onClick={() => setExpanded((prev) => !prev)}
          size="sm"
          variant="ghost"
        >
          <FontAwesomeIcon icon={expanded ? faCaretDown : faCaretRight} />
          {expanded ? "Hide steps" : "Show steps"}
        </button.Button>
      </div>
      {expanded && (
        <div className="flex flex-col gap-4 border-t border-t-zinc-600 pt-4 text-sm">
          <ComboSteps combo={combo} />
        </div>
      )}
      {dialog.open && (
        <ComboDialog
          combo={combo}
          title={<ComboTitle {...titleProps} hoverable={false} inDialog />}
          cards={pieces.cardStackCards}
          templates={pieces.dialogTemplates}
          onClose={dialog.closeDialog}
          nav={dialog.nav}
        />
      )}
    </div>
  );
});
