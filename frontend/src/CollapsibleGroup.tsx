import { useContext, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faChevronDown,
  faCircleNotch,
  faPlus,
} from "@fortawesome/free-solid-svg-icons";
import { Combo } from "./Combo";
import { HoverableCard } from "./HoverableCard";
import { MasonryLayout } from "./MasonryLayout";
import { useExpandAll, useShowImages } from "./hooks/useListControls";
import { Layout } from "./layout";
import { ComboTable } from "./ComboTable";
import { ComboNavProvider } from "./ComboDialog";
import { DeckFormatContext, isIllegalInFormat } from "./DeckFormat";
import { useDeckEditorContext } from "./hooks/useDeckEditor";
import { TemplatePiecesChip, TemplateSlot } from "./TemplateSlot";

export function CollapsibleGroup({
  cardName,
  isTemplate = false,
  combos,
  missingSlots,
  cards,
  layout,
}: {
  cardName: string;
  isTemplate?: boolean;
  combos: AlmostIncluded[];
  missingSlots?: Map<string, number>;
  cards: DeckCard[];
  layout?: Layout;
}) {
  const [expanded, setExpanded] = useState(false);
  const { showImages } = useShowImages();
  const { expandAll } = useExpandAll();
  const editor = useDeckEditorContext();
  const adding = !!editor?.isPending(cardName);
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
        {/* No nested controls: the toggle button covers the whole header from
            underneath, and the card name and chip sit above it
            as siblings. Everything else (count, chevron, empty space) is
            unpositioned, so clicks there fall through to the toggle. */}
        <div className="relative flex h-14 items-center gap-3 bg-zinc-950 px-4 hover:bg-zinc-950/60">
          <button
            type="button"
            aria-expanded={expanded}
            aria-label={`${cardName}: ${combos.length} combo${combos.length > 1 ? "s" : ""}`}
            className="absolute inset-0 cursor-pointer"
            onClick={() => setExpanded(!expanded)}
          />
          {editor && !isTemplate ? (
            <button
              type="button"
              aria-label={`Add ${cardName} to the deck`}
              disabled={adding}
              onClick={() => editor.setQuantity(cardName, 1)}
              className="relative inline-flex h-8 shrink-0 items-center gap-1.5 justify-center rounded-full border border-matisse-500/60 bg-matisse-600/20 px-2.5 sm:px-3 text-xs font-semibold text-matisse-200 transition-colors hover:border-matisse-400 hover:bg-matisse-600 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 disabled:opacity-60"
            >
              <FontAwesomeIcon
                icon={adding ? faCircleNotch : faPlus}
                spin={adding}
              />
              <span className="hidden sm:inline">Add</span>
            </button>
          ) : (
            <span className="shrink-0 text-xs font-semibold uppercase tracking-wide text-zinc-500">
              Add
            </span>
          )}
          {/* Only the card name sits above the toggle, for its hover preview;
              a template name lets clicks through */}
          <span className={`min-w-0 ${isTemplate ? "" : "relative"}`}>
            {isTemplate ? (
              <TemplateSlot
                name={cardName}
                className="block min-w-0 truncate font-serif text-base font-bold md:text-lg"
              />
            ) : (
              <HoverableCard
                cardName={cardName}
                image={cards.find((c) => c.name === cardName)?.image}
                className="block min-w-0 truncate font-serif text-base font-bold md:text-lg"
              />
            )}
          </span>
          <TemplatePiecesChip
            className="relative"
            combos={combos}
            missingSlots={missingSlots}
          />
          <span className="flex-1" />
          <span className="pointer-events-none shrink-0 whitespace-nowrap rounded-full bg-zinc-800 px-2.5 py-0.5 text-xs font-semibold text-zinc-300">
            {combos.length} combo{combos.length > 1 ? "s" : ""}
          </span>
          <FontAwesomeIcon
            icon={faChevronDown}
            className={`pointer-events-none shrink-0 text-zinc-400 transition-transform ${expanded ? "rotate-180" : ""}`}
          />
        </div>
        {expanded &&
          (layout === Layout.GRID ? (
            <div className="flex flex-col gap-2 bg-zinc-900 px-3 py-4">
              <ComboNavProvider combos={combos}>
                <MasonryLayout
                  items={combos.map((c) => (
                    <Combo
                      cards={cards}
                      key={c.id}
                      combo={c}
                      showImages={showImages}
                      initialExpanded={expandAll}
                      missingCard={cardName}
                      missingIsTemplate={isTemplate}
                      missingSlot={missingSlots?.get(c.id)}
                      className="rounded-lg"
                    />
                  ))}
                />
              </ComboNavProvider>
            </div>
          ) : (
            <ComboTable
              className="rounded-t-none border-0"
              combos={combos}
              cards={cards}
              missingCard={cardName}
              missingIsTemplate={isTemplate}
              missingSlots={missingSlots}
            />
          ))}
      </div>
    </div>
  );
}
