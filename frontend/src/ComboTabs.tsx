import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { CardFilter, ViewMode } from "./CardFilter";
import { Segment, SegmentedControl } from "./components/ui/segmented-control";
import { Input } from "./components/ui/input";
import { useFilteredCombos } from "./hooks/useComboData";
import { CardFilterContext, useCardFilter } from "./hooks/useCardFilter";
import { CardFilterChips } from "./components/CardFilterChips";
import { Loading } from "./Loading";
import { getComboData, getStoredCombos } from "./services";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faEye,
  faCircleNotch,
  faEyeSlash,
  faMagnifyingGlass,
  faXmark,
  faLineChart,
} from "@fortawesome/free-solid-svg-icons";
import { Combos } from "./Combos";
import { GroupedCombos } from "./GroupedCombos";
import { ListControls } from "./ListControls";
import { showIllegalAtom } from "./hooks/useListControls";
import { useRevealOnTabChange } from "./hooks/useRevealOnTabChange";
import { useAtom } from "jotai";
import {
  DeckFormatContext,
  isCommanderFormat,
  isIllegalInFormat,
} from "./DeckFormat";
import { EdhrecTab } from "./components/edhrec/EdhrecTab";
import { getEdhrecStatus } from "./services/edhrec";
import { queryKeys } from "./services/queryKeys";
import { Button } from "./components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "./components/ui/tooltip";
import { useMemo, useState } from "react";
import { hashList } from "./util/hash";

export function ComboTabs({
  deckData,
  loadCombos = getStoredCombos,
  checkingDeck,
}: {
  deckData: DeckData;
  /** Gets the combos kept for a card list, by its hash */
  loadCombos?: (hash: string) => Promise<Results | null>;
  /** `deckData` is an older copy, and the current one is on its way */
  checkingDeck?: boolean;
}) {
  const [searchParams] = useSearchParams();
  const format = deckData.meta?.format;
  const { data: edhrec, isPending: checkingEdhrec } = useQuery({
    queryKey: queryKeys.edhrecStatus,
    queryFn: getEdhrecStatus,
    staleTime: Infinity,
  });
  // A deck with no format set is most likely a Commander deck too
  const showEdhrec =
    !!edhrec?.enabled && (!format || isCommanderFormat(format));
  const requestedTab = searchParams.get("tab") || "combos";
  const activeTab =
    requestedTab === "edhrec" && !showEdhrec && !checkingEdhrec
      ? "combos"
      : requestedTab;
  const tabBarRef = useRevealOnTabChange(activeTab);

  const getTabLink = (tab: string) => {
    const params = new URLSearchParams(searchParams);
    params.set("tab", tab);
    return `?${params.toString()}`;
  };

  const cardsKey = useMemo(
    () => hashList(deckData.cards.map((c) => c.name)),
    [deckData.cards],
  );
  const {
    data: allCombos,
    isLoading,
    isPlaceholderData: recounting,
  } = useQuery<Results>({
    queryKey: [
      "combo-data",
      { source: deckData.source, id: deckData.id, cards: cardsKey },
    ],
    queryFn: async () => {
      if (deckData.hash) {
        try {
          const stored = await loadCombos(deckData.hash);
          if (stored) return stored;
        } catch {
          // fall back to computing combos
        }
      }
      const d = await getComboData({
        commanders: [],
        main: deckData!.cards.map((c) => ({ card: c.name, quantity: 1 })),
      });
      return d;
    },
    // When the deck's cards change, its old combos stay up until the new ones come
    placeholderData: (previous, query) =>
      (query?.queryKey[1] as { id?: string } | undefined)?.id === deckData.id
        ? previous
        : undefined,
  });

  const [showIllegal, setShowIllegal] = useAtom(showIllegalAtom);
  const legal = useMemo(() => {
    const isLegal = (c: AlmostIncluded) => !isIllegalInFormat(c, format);
    return {
      included: (allCombos?.included ?? []).filter(isLegal),
      almostIncluded: (allCombos?.almostIncluded ?? []).filter(isLegal),
    };
  }, [allCombos, format]);
  const formatLabel = format?.replace(/_/g, " ");
  const countLegal = (combos: AlmostIncluded[] = [], includeIllegal = false) =>
    includeIllegal
      ? combos.length
      : combos.filter((c) => !isIllegalInFormat(c, format)).length;
  const illegalAdd1Count = (allCombos?.almostIncluded ?? []).filter((c) =>
    isIllegalInFormat(c, format),
  ).length;
  const comboCount = countLegal(allCombos?.included);
  const add1Count = countLegal(allCombos?.almostIncluded, showIllegal);
  const comboData =
    activeTab === "add-1" ? allCombos?.almostIncluded : allCombos?.included;
  const cardFilter = useCardFilter(deckData.cards);
  const {
    filter,
    setFilter,
    filteredCombos,
    groupedByMissing,
    templateTruncatedAt,
  } = useFilteredCombos({
    deckData,
    combos: comboData ?? [],
    format,
    showIllegal: activeTab === "add-1" && showIllegal,
    expandTemplates: activeTab === "add-1",
    withCardNames: cardFilter.picked,
  });
  const filtering = !!filter || cardFilter.picked.length > 0;
  const noCombos = !comboData?.length;
  const noFilteredCombos = filteredCombos.length < 1;
  const [searchViewMode, setSearchViewMode] = useState<ViewMode>(
    (localStorage.getItem("cardViewMode") as ViewMode) ?? "text",
  );

  if (isLoading) {
    return <Loading size="lg" message="Loading combos" />;
  }

  const tabs: Segment<string>[] = [
    {
      value: "combos",
      label: "Combos",
      badge: comboCount,
      to: getTabLink("combos"),
    },
    ...((allCombos?.almostIncluded?.length ?? 0) > 0
      ? [
          {
            value: "add-1",
            label: "Add 1",
            badge: add1Count,
            to: getTabLink("add-1"),
          },
        ]
      : []),
    {
      value: "search",
      label: (
        <>
          Cards <FontAwesomeIcon icon={faMagnifyingGlass} />
        </>
      ),
      to: getTabLink("search"),
    },
    ...(showEdhrec
      ? [
          {
            value: "edhrec",
            label: (
              <>
                EDHREC <FontAwesomeIcon icon={faLineChart} />
              </>
            ),
            to: getTabLink("edhrec"),
          },
        ]
      : []),
  ];

  const searchInput = (
    <div className="relative w-full max-w-md">
      <FontAwesomeIcon
        icon={faMagnifyingGlass}
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500"
      />
      <Input
        className="pl-9 pr-8"
        placeholder="search by keyword, type line, or card name"
        value={filter}
        onChange={({ target }) => setFilter(target.value)}
      />
      {filter && (
        <button
          aria-label="Clear search"
          className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-200"
          onClick={() => setFilter("")}
        >
          <FontAwesomeIcon icon={faXmark} />
        </button>
      )}
    </div>
  );

  return (
    <DeckFormatContext.Provider value={format}>
      <div className="flex flex-col gap-3">
        <div
          ref={tabBarRef}
          className="flex scroll-mt-16 flex-wrap items-center gap-3"
        >
          <SegmentedControl stackOnMobile items={tabs} value={activeTab} />
          {recounting && (
            <span role="status" className="text-sm text-zinc-400">
              <FontAwesomeIcon icon={faCircleNotch} spin /> Updating combos
            </span>
          )}
        </div>
        {(activeTab === "combos" || activeTab === "add-1") && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            {activeTab === "add-1" && format && (
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span tabIndex={illegalAdd1Count ? -1 : 0}>
                      <Button
                        className="rounded-full"
                        variant="outline"
                        disabled={!illegalAdd1Count}
                        aria-pressed={showIllegal}
                        aria-label={`${showIllegal ? "Hide" : "Show"} combos illegal in ${formatLabel}`}
                        onClick={() => setShowIllegal(!showIllegal)}
                      >
                        <FontAwesomeIcon
                          icon={showIllegal ? faEye : faEyeSlash}
                        />
                        {showIllegal ? "Showing illegal" : "Hiding illegal"}
                      </Button>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent>
                    {!illegalAdd1Count
                      ? `No combos illegal in ${formatLabel}`
                      : `${showIllegal ? "Showing" : "Hiding"} combos illegal in ${formatLabel}`}
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            )}
            <ListControls />
          </div>
        )}
        {(activeTab === "combos" || activeTab === "add-1") && (
          <>
            {searchInput}
            <CardFilterChips
              picked={cardFilter.picked}
              toggle={cardFilter.toggle}
              clear={cardFilter.clear}
              combos={filteredCombos}
              cards={deckData.cards}
            />
          </>
        )}
        <div className="flex flex-col gap-6">
          {activeTab === "combos" && (
            <CardFilterContext.Provider value={cardFilter.context}>
              <Combos
                noCombos={noCombos}
                filtering={filtering}
                noFilteredCombos={noFilteredCombos}
                deckData={deckData}
                filteredCombos={filteredCombos}
              />
            </CardFilterContext.Provider>
          )}

          {activeTab === "add-1" && templateTruncatedAt != null && (
            <p className="text-sm text-zinc-400">
              Showing the first {templateTruncatedAt} matches for a catch-all
              slot
            </p>
          )}
          {activeTab === "add-1" && groupedByMissing && (
            <CardFilterContext.Provider value={cardFilter.context}>
              <GroupedCombos data={groupedByMissing} cards={deckData.cards} />
            </CardFilterContext.Provider>
          )}
          {activeTab === "add-1" &&
            filtering &&
            !noCombos &&
            noFilteredCombos && (
              <h1 className="mt-6 text-2xl">No combos matching search</h1>
            )}
          {activeTab === "edhrec" && showEdhrec && (
            <EdhrecTab
              deckData={deckData}
              included={legal.included}
              almostIncluded={legal.almostIncluded}
              checkingDeck={checkingDeck}
            />
          )}
          {activeTab === "search" && deckData && (
            <CardFilter
              viewMode={searchViewMode}
              setViewMode={setSearchViewMode}
              deckData={deckData}
              combos={legal.included}
              filter={filter}
              searchInput={searchInput}
            />
          )}
        </div>
      </div>
    </DeckFormatContext.Provider>
  );
}
