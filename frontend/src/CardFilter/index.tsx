import { ReactNode, useContext, useMemo, useState } from "react";
import { CardImage } from "../CardImage";
import { HoverableCard } from "../HoverableCard";
import { SegmentedControl } from "../components/ui/segmented-control";
import { useDebounce } from "use-debounce";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faAlignLeft,
  faImage,
  faInfinity,
  faStar,
} from "@fortawesome/free-solid-svg-icons";
import { determineCardSuperType } from "@/util/mtg";
import { QuantityStepper } from "@/components/QuantityStepper";
import { useDeckEditorContext } from "@/hooks/useDeckEditor";
import { cn } from "@/lib/utils";
import { ComboPieceBadge, GameChangerBadge } from "@/components/CardBadges";
import { FilterPill } from "@/components/ui/filter-pill";
import { getComboInsights } from "@/util/comboInsights";
import { cardKey } from "@/util/commander";
import { DeckFormatContext, isCommanderFormat } from "@/DeckFormat";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export type ViewMode = "image" | "text";

export const CardFilter = ({
  filter,
  deckData,
  combos,
  viewMode,
  setViewMode,
  searchInput,
}: {
  filter: string;
  deckData: DeckData;
  /** Combos in the deck, to mark their pieces */
  combos: AlmostIncluded[];
  viewMode: ViewMode;
  setViewMode: (viewMode: ViewMode) => void;
  searchInput: ReactNode;
}) => {
  const [debouncedFilter] = useDebounce(filter, 300);
  const [typeFilter, setTypeFilter] = useState("all");
  const [gcOnly, setGcOnly] = useState(false);
  const showGameChangers = isCommanderFormat(useContext(DeckFormatContext));
  const gcFilterActive = showGameChangers && gcOnly;
  const [piecesOnly, setPiecesOnly] = useState(false);
  const combosByCard = useMemo(
    () =>
      new Map(
        getComboInsights(deckData.cards, combos, []).pieces.map((p) => [
          cardKey(p.name),
          p.combos.length,
        ]),
      ),
    [deckData.cards, combos],
  );
  const editor = useDeckEditorContext();
  const editing = !!editor?.editing;
  const containerClass =
    viewMode === "image"
      ? "flex flex-row flex-wrap justify-start gap-3"
      : cn(
          "gap-x-4 text-sm lg:columns-3 xl:columns-4",
          // quantity controls need the full width on a phone
          editing ? "columns-1 sm:columns-2" : "columns-2",
        );
  const availableTypes = useMemo(
    () =>
      Array.from(
        new Set(
          (deckData?.cards ?? []).map((c) => determineCardSuperType(c.type)),
        ),
      ).sort(),
    [deckData],
  );
  const filteredCards = useMemo(
    () =>
      deckData?.cards.filter((c) => {
        if (
          typeFilter !== "all" &&
          determineCardSuperType(c.type) !== typeFilter
        )
          return false;
        if (gcFilterActive && !c.game_changer) return false;
        if (piecesOnly && !combosByCard.has(cardKey(c.name))) return false;
        const f = debouncedFilter.toLowerCase();
        return (
          c.name.toLowerCase().includes(f) ||
          c.oracle_text.toLowerCase().includes(f) ||
          c.type.toLowerCase().includes(f)
        );
      }),
    [
      deckData,
      debouncedFilter,
      typeFilter,
      gcFilterActive,
      piecesOnly,
      combosByCard,
    ],
  );
  const groupedCards = useMemo(() => {
    if (!filteredCards) return [];
    const groups = new Map<string, DeckCard[]>();
    for (const card of filteredCards) {
      const key = determineCardSuperType(card.type);
      const group = groups.get(key);
      if (group) {
        group.push(card);
      } else {
        groups.set(key, [card]);
      }
    }
    for (const group of groups.values()) {
      group.sort((a, b) => a.name.localeCompare(b.name));
    }
    return Array.from(groups.entries());
  }, [filteredCards]);
  // Hides a card as soon as it's taken out, before the save comes back
  const inDeck = (card: DeckCard) => !editor || editor.quantity(card.name) > 0;
  const shownCount = (test: (card: DeckCard) => unknown) =>
    deckData.cards.filter((c) => inDeck(c) && test(c)).length;
  return (
    <div className="flex flex-1 flex-col gap-6">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end gap-4">
          <div className="flex flex-col gap-1">
            <p className="text-xs font-bold uppercase text-zinc-300">
              view cards as
            </p>
            <SegmentedControl
              size="sm"
              className="w-fit"
              value={viewMode}
              onChange={setViewMode}
              items={[
                {
                  value: "image",
                  label: (
                    <>
                      <FontAwesomeIcon icon={faImage} /> Image
                    </>
                  ),
                },
                {
                  value: "text",
                  label: (
                    <>
                      <FontAwesomeIcon icon={faAlignLeft} /> Text
                    </>
                  ),
                },
              ]}
            />
          </div>
          <div className="flex flex-col gap-1">
            <p className="text-xs font-bold uppercase text-zinc-300">
              card type
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger className="w-48 capitalize">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All types</SelectItem>
                  {availableTypes.map((t) => (
                    <SelectItem key={t} value={t} className="capitalize">
                      {t}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FilterPill
                icon={faInfinity}
                label="Combo pieces"
                count={shownCount((c) => combosByCard.has(cardKey(c.name)))}
                active={piecesOnly}
                onChange={setPiecesOnly}
                iconClassName="text-matisse-300"
                activeClassName="border-matisse-400 bg-matisse-600/40 text-matisse-100 hover:border-matisse-300"
              />
              {showGameChangers && (
                <FilterPill
                  icon={faStar}
                  label="Game Changers"
                  count={shownCount((c) => c.game_changer)}
                  active={gcOnly}
                  onChange={setGcOnly}
                  iconClassName="text-amber-200/90"
                  activeClassName="border-amber-200/60 bg-amber-200/15 text-amber-100 hover:border-amber-200"
                />
              )}
            </div>
          </div>
        </div>
        {searchInput}
      </div>
      {groupedCards.length === 0 && (
        <p className="text-zinc-400">No cards match these filters</p>
      )}
      <div className="grid gap-6">
        {groupedCards.map(([supertype, cards]) => (
          <div key={supertype}>
            <p className="text-md font-bold uppercase text-zinc-300">
              {supertype}
            </p>
            <hr className="mb-3 border-zinc-700" />
            <div className={containerClass}>
              {cards.filter(inDeck).map((card) => (
                <div
                  key={card.id}
                  className={
                    viewMode === "image"
                      ? "flex min-w-64 basis-1/5"
                      : cn(
                          "flex min-w-0 break-inside-avoid",
                          editing ? "items-center gap-3 py-1" : "pb-0.5",
                        )
                  }
                >
                  {viewMode === "text" ? (
                    <>
                      {editor && editing && (
                        <QuantityStepper cardName={card.name} editor={editor} />
                      )}
                      {editor && !editing && (
                        <span className="mr-1.5 shrink-0 tabular-nums text-zinc-500">
                          {editor.quantity(card.name)}
                        </span>
                      )}
                      <HoverableCard cardName={card.name} image={card.image} />
                      {combosByCard.has(cardKey(card.name)) && (
                        <ComboPieceBadge
                          combos={combosByCard.get(cardKey(card.name)) ?? 0}
                          className="ml-1.5 self-center"
                        />
                      )}
                      {showGameChangers && card.game_changer && (
                        <GameChangerBadge className="ml-1.5 self-center" />
                      )}
                    </>
                  ) : (
                    <div className="relative w-full">
                      <CardImage cardImage={card.image} cardName={card.name} />
                      {editor && editing && (
                        <QuantityStepper
                          cardName={card.name}
                          editor={editor}
                          className="absolute bottom-3 left-1/2 -translate-x-1/2 shadow-lg shadow-black/60"
                        />
                      )}
                      <div className="absolute right-2 top-2 flex gap-1.5">
                        {combosByCard.has(cardKey(card.name)) && (
                          <ComboPieceBadge
                            combos={combosByCard.get(cardKey(card.name)) ?? 0}
                            className="h-7 w-7 bg-matisse-700 text-sm text-white shadow-md shadow-black/60"
                          />
                        )}
                        {showGameChangers && card.game_changer && (
                          <GameChangerBadge className="h-7 w-7 text-sm" />
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
