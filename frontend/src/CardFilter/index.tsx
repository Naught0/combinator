import { ReactNode, useContext, useMemo, useState } from "react";
import { CardImage } from "../CardImage";
import { HoverableCard } from "../HoverableCard";
import { SegmentedControl } from "../components/ui/segmented-control";
import { useDebounce } from "use-debounce";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faAlignLeft, faImage } from "@fortawesome/free-solid-svg-icons";
import { cn } from "@/lib/utils";
import { determineCardSuperType } from "@/util/mtg";
import { GameChangerBadge } from "@/components/GameChangerBadge";
import { Switch } from "@/components/ui/switch";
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
  viewMode,
  setViewMode,
  searchInput,
  centered = false,
}: {
  filter: string;
  deckData: DeckData;
  viewMode: ViewMode;
  setViewMode: (viewMode: ViewMode) => void;
  searchInput: ReactNode;
  centered?: boolean;
}) => {
  const [debouncedFilter] = useDebounce(filter, 300);
  const [typeFilter, setTypeFilter] = useState("all");
  const [gcOnly, setGcOnly] = useState(false);
  const showGameChangers = isCommanderFormat(useContext(DeckFormatContext));
  const gcFilterActive = showGameChangers && gcOnly;
  const containerClass =
    viewMode === "image"
      ? "flex flex-row flex-wrap justify-start gap-3"
      : "columns-2 gap-x-4 text-sm lg:columns-3 xl:columns-4";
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
        const f = debouncedFilter.toLowerCase();
        return (
          c.name.toLowerCase().includes(f) ||
          c.oracle_text.toLowerCase().includes(f) ||
          c.type.toLowerCase().includes(f)
        );
      }),
    [deckData, debouncedFilter, typeFilter, gcFilterActive],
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
  return (
    <div className="flex flex-1 flex-col gap-6">
      <div className="flex flex-col gap-3">
        <div
          className={cn(
            "flex flex-wrap items-end gap-4",
            centered && "justify-center",
          )}
        >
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
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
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
              {showGameChangers && (
                <label className="flex items-center gap-2 text-sm">
                  <Switch checked={gcOnly} onCheckedChange={setGcOnly} />
                  Game Changers only
                </label>
              )}
            </div>
          </div>
        </div>
        {searchInput}
      </div>
      <div className="grid gap-6">
        {groupedCards.map(([supertype, cards]) => (
          <div key={supertype}>
            <p className="text-md font-bold uppercase text-zinc-300">
              {supertype}
            </p>
            <hr className="mb-3 border-zinc-700" />
            <div className={containerClass}>
              {cards.map((card) => (
                <div
                  key={card.id}
                  className={
                    viewMode === "image"
                      ? "flex min-w-64 basis-1/5"
                      : "flex min-w-0 break-inside-avoid pb-0.5"
                  }
                >
                  {viewMode === "text" ? (
                    <>
                      <HoverableCard cardName={card.name} image={card.image} />
                      {showGameChangers && card.game_changer && (
                        <GameChangerBadge className="ml-1.5 self-center" />
                      )}
                    </>
                  ) : (
                    <div className="relative w-full">
                      <CardImage cardImage={card.image} cardName={card.name} />
                      {showGameChangers && card.game_changer && (
                        <GameChangerBadge className="absolute right-2 top-2 h-7 w-7 text-sm" />
                      )}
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
