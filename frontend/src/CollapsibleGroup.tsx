import { useContext, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faChevronDown } from "@fortawesome/free-solid-svg-icons";
import { Combo } from "./Combo";
import { HoverableCard } from "./HoverableCard";
import { cn } from "./lib/utils";
import { useExpandAll, useShowImages } from "./ListControls";
import { Layout } from "./LayoutSelect";
import { ComboTable } from "./ComboTable";
import { DeckFormatContext, isIllegalInFormat } from "./DeckFormat";

// Each step adds one more column at a wider breakpoint
const gridSteps = [
  "grid-cols-1",
  "md:grid-cols-2",
  "xl:grid-cols-3",
  "2xl:grid-cols-4",
];

export function CollapsibleGroup({
  cardName,
  combos,
  cards,
  layout,
}: {
  cardName: string;
  combos: AlmostIncluded[];
  cards: DeckCard[];
  layout?: Layout;
}) {
  const [expanded, setExpanded] = useState(false);
  const { showImages } = useShowImages();
  const { expandAll } = useExpandAll();
  const format = useContext(DeckFormatContext);
  const notLegal = combos.every((c) => isIllegalInFormat(c, format));

  return (
    <div className={`relative h-fit ${expanded ? "col-span-full" : ""}`}>
      {notLegal && (
        <span className="absolute -top-2 left-4 z-10 rounded-full border border-red-400/60 bg-red-950 px-2 py-px text-[10px] font-semibold uppercase leading-4 tracking-wide text-red-200">
          not legal
        </span>
      )}
      <div
        className={`overflow-hidden rounded-xl border bg-zinc-900 transition-colors ${expanded ? "border-matisse-600" : "border-zinc-700 hover:border-zinc-500"}`}
      >
        <button
          aria-expanded={expanded}
          className="flex h-14 w-full cursor-pointer items-center gap-3 bg-zinc-950 px-4 text-left hover:bg-zinc-950/60"
          onClick={() => setExpanded(!expanded)}
        >
          <span className="shrink-0 text-xs font-semibold uppercase tracking-wide text-zinc-500">
            Add
          </span>
          <HoverableCard
            cardName={cardName}
            image={cards.find((c) => c.name === cardName)?.image}
            className="block min-w-0 truncate font-serif text-lg font-bold"
          />
          <span className="flex-1" />
          <span className="shrink-0 whitespace-nowrap rounded-full bg-zinc-800 px-2.5 py-0.5 text-xs font-semibold text-zinc-300">
            {combos.length} combo{combos.length > 1 ? "s" : ""}
          </span>
          <FontAwesomeIcon
            icon={faChevronDown}
            className={`shrink-0 text-zinc-400 transition-transform ${expanded ? "rotate-180" : ""}`}
          />
        </button>
        {expanded &&
          (layout === Layout.GRID ? (
            <div className="flex flex-col gap-2 bg-zinc-900 px-3 py-4">
              <div
                className={cn(
                  "grid items-start gap-3",
                  gridSteps.slice(0, Math.min(combos.length, gridSteps.length)),
                )}
              >
                {combos.map((c) => (
                  <Combo
                    cards={cards}
                    key={c.id}
                    combo={c}
                    showImages={showImages}
                    initialExpanded={expandAll}
                    missingCard={cardName}
                    className="rounded-lg"
                  />
                ))}
              </div>
            </div>
          ) : (
            <ComboTable
              className="rounded-t-none border-0"
              combos={combos}
              cards={cards}
              missingCard={cardName}
            />
          ))}
      </div>
    </div>
  );
}
