import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { faRotate } from "@fortawesome/free-solid-svg-icons";
import { getDeckInsights } from "@/services/edhrec";
import { queryKeys } from "@/services/queryKeys";
import { getComboInsights } from "@/util/comboInsights";
import { canBeCommander, cardKey, findCommanders } from "@/util/commander";
import { hashList } from "@/util/hash";
import { Notice } from "../Notice";
import { ActionButton } from "../ui/action-button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";
import { Articles } from "./Articles";
import { ComboCore } from "./ComboCore";
import { CommanderBanner } from "./CommanderBanner";
import { EdhrecLoading } from "./EdhrecLoading";
import { OwnTouch } from "./OwnTouch";
import { SaltPanel } from "./SaltPanel";
import { TypesPanel } from "./TypesPanel";
import { Upgrades } from "./Upgrades";

const POLL_MS = 4000;
const MAX_POLLS = 15;
// The combo pieces to find articles about, on top of the commander
const FOCUS_CARDS = 2;

export function EdhrecTab({
  deckData,
  included,
  almostIncluded,
  checkingDeck = false,
}: {
  deckData: DeckData;
  /** Combos in the deck */
  included: AlmostIncluded[];
  /** Combos the deck is one card short of */
  almostIncluded: AlmostIncluded[];
  /** This is an older copy of the deck, which may not say who its commander is */
  checkingDeck?: boolean;
}) {
  const { cards } = deckData;
  const [searchParams, setSearchParams] = useSearchParams();
  const picked = searchParams.get("commander");
  const known = !!deckData.meta?.commanders?.length;
  const legends = useMemo(
    () =>
      cards.filter(canBeCommander).sort((a, b) => a.name.localeCompare(b.name)),
    [cards],
  );
  const commanders = useMemo(
    () =>
      !known && picked && cards.some((c) => c.name === picked)
        ? [picked]
        : findCommanders(deckData),
    [known, picked, cards, deckData],
  );
  const cardsKey = useMemo(() => hashList(cards.map((c) => c.name)), [cards]);
  const { pieces, completers, involved } = useMemo(
    () => getComboInsights(cards, included, almostIncluded),
    [cards, included, almostIncluded],
  );
  const focus = useMemo(() => {
    const leaders = new Set(commanders.map(cardKey));
    return pieces
      .map((p) => p.name)
      .filter((name) => !leaders.has(cardKey(name)))
      .slice(0, FOCUS_CARDS);
  }, [pieces, commanders]);
  // Not worth asking who the commander is while the deck may be about to tell us
  const awaitingCommander = checkingDeck && commanders.length === 0;
  const deckKey = `${deckData.source}/${deckData.id}`;
  const { data, isError, isFetching, refetch } = useQuery({
    queryKey: queryKeys.edhrecDeck(deckKey, cardsKey, commanders, focus),
    queryFn: () =>
      getDeckInsights(
        cards.map((c) => c.name),
        commanders,
        focus,
      ),
    enabled: !awaitingCommander,
    // Changing the deck's cards keeps the old answer up until the new one comes
    placeholderData: (previous, query) =>
      query?.queryKey[2] === deckKey &&
      query.queryKey[4].join() === commanders.join()
        ? previous
        : undefined,
    // Salt and articles come in behind the first answer the site ever gives
    refetchInterval: ({ state }) =>
      state.data?.pending.length && state.dataUpdateCount < MAX_POLLS
        ? POLL_MS
        : false,
  });

  const pick = (name: string) => {
    const params = new URLSearchParams(searchParams);
    params.set("commander", name);
    setSearchParams(params, { replace: true });
  };
  const picker = !known && !checkingDeck && legends.length > 0 && (
    <Select
      value={commanders.length === 1 ? commanders[0] : ""}
      onValueChange={pick}
    >
      <SelectTrigger
        className="h-8 w-56 max-w-full text-xs"
        aria-label="Commander"
      >
        <SelectValue
          placeholder={commanders.join(" + ") || "Choose the commander"}
        />
      </SelectTrigger>
      <SelectContent>
        {legends.map((c) => (
          <SelectItem key={c.id} value={c.name}>
            {c.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  if (!data || awaitingCommander) {
    if (isError && !awaitingCommander)
      return (
        <Notice title="Couldn't load EDHREC data">
          <ActionButton
            icon={faRotate}
            loading={isFetching}
            onClick={() => refetch()}
          >
            Retry
          </ActionButton>
        </Notice>
      );
    return <EdhrecLoading commanders={commanders} cards={cards} />;
  }

  const { commander } = data;
  const addOneParams = new URLSearchParams(searchParams);
  addOneParams.set("tab", "add-1");
  return (
    <div className="flex flex-col gap-4">
      {commander ? (
        <CommanderBanner
          commander={commander}
          combos={included.length}
          oneAway={almostIncluded.length}
          picker={picker}
        />
      ) : (
        <Notice
          title={
            {
              none: "Who's the commander?",
              missing: "EDHREC doesn't know this commander yet",
              unavailable: "EDHREC isn't answering right now",
              found: "",
            }[data.commander_status]
          }
        >
          <p className="text-sm text-zinc-300">
            {data.commander_status === "none"
              ? legends.length > 0
                ? "Pick it to see how your deck compares"
                : "This deck has no card that could be one"
              : "Comparisons with other decks will show up here once it does"}
          </p>
          {picker}
        </Notice>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <ComboCore pieces={pieces} total={included.length} cards={cards} />
        <SaltPanel
          salt={data.salt}
          cards={cards}
          loading={data.pending.includes("salt")}
        />
      </div>
      {(commander || completers.length > 0) && (
        <Upgrades
          completers={completers}
          played={data.played}
          scores={data.salt.scores}
          cards={cards}
          commanderUrl={commander?.url}
          addOneLink={`?${addOneParams}`}
        />
      )}
      {commander && (
        <div className="grid gap-4 lg:grid-cols-2">
          <OwnTouch
            cards={cards}
            played={data.played}
            involved={involved}
            commanders={commanders}
          />
          <TypesPanel
            commander={commander}
            cards={cards}
            commanders={commanders}
          />
        </div>
      )}
      <Articles articles={data.articles} cards={cards} />
    </div>
  );
}
