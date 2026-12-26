import { useEffect, useState } from "react";
import { HoverableCard } from "./HoverableCard";
import { replaceManaSymbols } from "./manaFontMap";
import { useAlwaysExpandSteps } from "./hooks/useStepsExpanded";
import { cn } from "./lib/utils";
import { TemplateSlot } from "./TemplateSlot";
import { templateLabel } from "./templates";
import { useShowListImages } from "./hooks/useListControls";
import { ComboTitle } from "./Combo";
import { useComboPieces } from "./hooks/useComboPieces";
import { ComboDialog, ComboNavProvider, MaximizeIcon } from "./ComboDialog";
import { useComboDialog } from "./hooks/useComboDialog";
import { FindableCardName } from "./CardImage";
import { PlayAnimationButton } from "./ComboAnimation";

export function ComboTable({
  combos,
  cards,
  missingCard,
  missingIsTemplate,
  missingSlots,
  className,
}: {
  combos: AlmostIncluded[];
  cards: DeckCard[];
  missingCard?: string;
  missingIsTemplate?: boolean;
  missingSlots?: Map<string, number>;
  className?: string;
}) {
  const { showListImages } = useShowListImages();
  if (combos.length === 0) return null;

  return (
    <ComboNavProvider combos={combos}>
      <div
        className={cn(
          "overflow-x-auto rounded-xl border border-zinc-700 bg-zinc-900",
          className,
        )}
      >
        <table
          className={cn(
            "w-full table-fixed",
            showListImages ? "min-w-[820px]" : "min-w-[650px]",
          )}
        >
          <thead className="sticky top-0 z-10 bg-zinc-950">
            <tr className="border-b border-zinc-700 text-left font-serif text-sm font-bold uppercase text-zinc-300">
              {["Cards", "Prerequisites", "Steps", "Results"].map((h) => (
                <th
                  key={h}
                  className={cn(
                    "px-2 py-3",
                    // Room for the fanned card images
                    h === "Cards" && showListImages && "w-[300px] px-3",
                  )}
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {combos.map((combo) => (
              <ComboListItem
                key={combo.id}
                combo={combo}
                cards={cards}
                missingCard={missingCard}
                missingIsTemplate={missingIsTemplate}
                missingSlot={missingSlots?.get(combo.id)}
              />
            ))}
          </tbody>
        </table>
      </div>
    </ComboNavProvider>
  );
}

export function ComboListItem({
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
  const { alwaysExpandSteps } = useAlwaysExpandSteps();
  const { showListImages } = useShowListImages();
  const [isOpen, setIsOpen] = useState(alwaysExpandSteps);
  const dialog = useComboDialog(combo.id);

  useEffect(() => {
    setIsOpen(alwaysExpandSteps);
  }, [alwaysExpandSteps]);

  const { deckCards, cardStackCards, templates, dialogTemplates } =
    useComboPieces({
      combo,
      cards,
      missingCard,
      missingIsTemplate,
      missingSlot,
    });

  // Split on sentence boundaries only, so "1.5" or "St. Elmo" stay intact
  const splitSentences = (text?: string | null) =>
    (text ?? "").split(/\.(?:\s+|$)/).filter((t) => t.trim().length > 0);
  const prerequisites = splitSentences(combo.otherPrerequisites);
  const steps = splitSentences(combo.description);

  return (
    <tr className="border-b border-zinc-700 bg-zinc-800 transition-colors odd:bg-zinc-800/70 hover:bg-zinc-700/50">
      <td className={cn("px-2 py-3 align-top", showListImages && "px-3 py-4")}>
        <div className="flex flex-col gap-2.5">
          {showListImages && cardStackCards.length > 0 && (
            <CardFan cards={cardStackCards} onOpen={dialog.openDialog} />
          )}
          <ul className="grid list-none gap-1.5">
            {missingCard && (
              <li key={missingCard}>
                {missingIsTemplate ? (
                  <TemplateSlot
                    name={missingCard}
                    className="text-xs sm:text-sm"
                  />
                ) : (
                  <HoverableCard
                    cardName={missingCard}
                    className="text-xs text-hit-pink-200 decoration-hit-pink-200 sm:text-sm"
                  />
                )}
              </li>
            )}
            {deckCards.map((c) => (
              <li key={c.id}>
                <HoverableCard
                  cardName={c.name}
                  image={c.image}
                  className="inline-flex items-center text-xs text-zinc-100 sm:text-sm"
                />
              </li>
            ))}
            {templates.map((t) => (
              <li key={`template-${t.template.id}`}>
                <TemplateSlot
                  name={templateLabel(t)}
                  className="text-xs sm:text-sm"
                />
              </li>
            ))}
          </ul>
        </div>
        {dialog.open && (
          <ComboDialog
            combo={combo}
            title={
              <ComboTitle
                missingCard={missingCard}
                missingIsTemplate={missingIsTemplate}
                deckCards={deckCards}
                templates={templates}
                hoverable={false}
                inDialog
              />
            }
            cards={cardStackCards}
            templates={dialogTemplates}
            onClose={dialog.closeDialog}
            nav={dialog.nav}
          />
        )}
      </td>
      <td className="px-2 py-3 align-top">
        <ul className="grid list-none gap-1.5 text-xs sm:text-sm">
          {prerequisites.map((p, idx) => (
            <li key={idx}>{replaceManaSymbols(p)}</li>
          ))}
        </ul>
      </td>
      <td className="px-2 py-3 align-top">
        <div className="flex items-start gap-1">
          <details
            className="min-w-0 flex-1"
            open={isOpen}
            onToggle={(e) => setIsOpen(e.currentTarget.open)}
          >
            <summary className="cursor-pointer rounded border border-zinc-600 px-2 py-1 text-sm hover:border-zinc-400">
              {steps.length} steps
            </summary>
            <ol className="mt-2.5 grid list-none gap-2 text-xs sm:text-sm">
              {steps.map((s, idx) => (
                <li key={idx} className="flex gap-1.5">
                  <span className="shrink-0 tabular-nums text-zinc-500">
                    {idx + 1}.
                  </span>
                  <span className="min-w-0">{replaceManaSymbols(s)}</span>
                </li>
              ))}
            </ol>
          </details>
          <PlayAnimationButton
            combo={combo}
            cards={cards}
            className="h-8 w-8 text-sm"
          />
        </div>
      </td>
      <td className="px-2 py-3 align-top">
        {/* Flowing text, a dot after each result but the last. The dot is
            joined to its result by a no-break space, so a line can only break
            after a dot, never before one. */}
        <ul className="list-none text-xs leading-relaxed text-zinc-300 sm:text-sm">
          {combo.produces.map((produces, idx) => (
            <li key={produces.feature.id} className="inline">
              {produces.feature.name}
              {idx < combo.produces.length - 1 && (
                <>
                  {"\u00a0"}
                  <span
                    aria-hidden
                    className="mx-1.5 text-[1.2em] leading-none text-zinc-500"
                  >
                    •
                  </span>{" "}
                </>
              )}
            </li>
          ))}
        </ul>
      </td>
    </tr>
  );
}

/** The combo's cards fanned out like a hand: tilted around the middle card,
 * the outer ones dipping lower, overlapping more the more there are so they
 * always fit the column. The hovered one rises to the top. Clicking opens
 * the combo. */
function CardFan({ cards, onOpen }: { cards: DeckCard[]; onOpen: () => void }) {
  const middle = (cards.length - 1) / 2;
  return (
    <button
      type="button"
      aria-label="Expand combo"
      onClick={onOpen}
      // Room for the tilted corners and the dip of the outer cards
      className="flex w-full cursor-zoom-in px-2 pb-3 pt-2"
    >
      {cards.map((c, idx) => {
        const offset = idx - middle;
        const last = idx === cards.length - 1;
        return (
          // Every card but the last shrinks to share the room left over, at
          // most about half a card, and its image spills onto the next one
          <div
            key={c.id}
            className={cn(
              "relative origin-bottom transition-transform duration-150 hover:z-[5] hover:-translate-y-3",
              last ? "w-[104px] flex-none" : "min-w-0 max-w-[46px] flex-1",
            )}
            style={{
              rotate: `${offset * 7}deg`,
              translate: `0 ${offset * offset * 4}px`,
            }}
          >
            <img
              src={c.image}
              alt={c.name}
              loading="lazy"
              className="aspect-[5/7] w-[104px] max-w-none rounded-md bg-zinc-900 object-cover shadow-lg shadow-black/60 ring-1 ring-black/60"
            />
            <FindableCardName name={c.name} />
          </div>
        );
      })}
    </button>
  );
}
