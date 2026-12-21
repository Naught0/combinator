import { useEffect, useState } from "react";
import { HoverableCard } from "./HoverableCard";
import { replaceManaSymbols } from "./manaFontMap";
import { useAlwaysExpandSteps } from "./hooks/useStepsExpanded";
import { cn } from "./lib/utils";
import { filledTemplates, TemplateSlot, templateLabel } from "./TemplateSlot";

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
  if (combos.length === 0) return null;

  return (
    <div
      className={cn(
        "overflow-x-auto rounded-xl border border-zinc-700 bg-zinc-900",
        className,
      )}
    >
      <table className="w-full min-w-[650px] table-fixed">
        <thead className="sticky top-0 z-10 bg-zinc-950">
          <tr className="border-b border-zinc-700 text-left font-serif text-sm font-bold uppercase text-zinc-300">
            {["Cards", "Prerequisites", "Results", "Steps"].map((h) => (
              <th key={h} className="px-2 py-3">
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
  const [isOpen, setIsOpen] = useState(alwaysExpandSteps);

  useEffect(() => {
    setIsOpen(alwaysExpandSteps);
  }, [alwaysExpandSteps]);

  const deckCards = combo.uses
    .map((comboCard) => cards.find((c) => c.name === comboCard.card?.name))
    .filter((c) => !!c);

  // Split on sentence boundaries only, so "1.5" or "St. Elmo" stay intact
  const splitSentences = (text?: string | null) =>
    (text ?? "").split(/\.(?:\s+|$)/).filter((t) => t.trim().length > 0);
  const prerequisites = splitSentences(combo.otherPrerequisites);
  const steps = splitSentences(combo.description);

  return (
    <tr className="border-b border-zinc-700 bg-zinc-800 transition-colors odd:bg-zinc-800/70 hover:bg-zinc-700/50">
      <td className="px-2 py-3 align-top">
        <div className="flex flex-wrap gap-2">
          <ul className="grid gap-1.5">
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
            {filledTemplates(combo, missingSlot).map((t) => (
              <li key={`template-${t.template.id}`}>
                <TemplateSlot
                  name={templateLabel(t)}
                  className="text-xs sm:text-sm"
                />
              </li>
            ))}
          </ul>
        </div>
      </td>
      <td className="px-2 py-3 align-top">
        <ul className="list space text-xs sm:text-sm">
          {prerequisites.map((p, idx) => (
            <li key={idx}>{replaceManaSymbols(p)}</li>
          ))}
        </ul>
      </td>
      <td className="px-2 py-3 align-top">
        <ul className="list space text-xs sm:text-sm">
          {combo.produces.map((produces) => (
            <li key={produces.feature.id}>{produces.feature.name}</li>
          ))}
        </ul>
      </td>
      <td className="px-2 py-3 align-top">
        <details
          open={isOpen}
          onToggle={(e) => setIsOpen(e.currentTarget.open)}
        >
          <summary className="cursor-pointer rounded border border-zinc-600 px-2 py-1 text-sm hover:border-zinc-400">
            {steps.length} steps
          </summary>
          <ol className="list space mt-2 text-xs sm:text-sm">
            {steps.map((s, idx) => (
              <li key={idx}>{replaceManaSymbols(s)}</li>
            ))}
          </ol>
        </details>
      </td>
    </tr>
  );
}
