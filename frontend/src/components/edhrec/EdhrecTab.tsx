import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";
import { faRotate } from "@fortawesome/free-solid-svg-icons";
import { Hyperlink } from "@/Hyperlink";
import { getDeckInsights } from "@/services/edhrec";
import { queryKeys } from "@/services/queryKeys";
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
import { Skeleton } from "../ui/skeleton";
import { Articles } from "./Articles";
import { CommanderBanner } from "./CommanderBanner";
import { SaltPanel } from "./SaltPanel";
import { Suggestions } from "./Suggestions";
import { TypesPanel } from "./TypesPanel";

const POLL_MS = 4000;
const MAX_POLLS = 15;

/** Combos each missing card would complete, for combos short exactly one card. */
function countCombosByMissingCard(combos: AlmostIncluded[], cards: DeckCard[]) {
  const deck = new Set(cards.map((c) => cardKey(c.name)));
  const counts = new Map<string, number>();
  for (const combo of combos) {
    const missing = combo.uses.flatMap((u) =>
      u.card && !deck.has(cardKey(u.card.name)) ? [cardKey(u.card.name)] : [],
    );
    if (missing.length === 1)
      counts.set(missing[0], (counts.get(missing[0]) ?? 0) + 1);
  }
  return counts;
}

export function EdhrecTab({
  deckData,
  almostIncluded,
}: {
  deckData: DeckData;
  /** Combos the deck is one card short of */
  almostIncluded: AlmostIncluded[];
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
  const deckKey = `${deckData.source}/${deckData.id}`;
  const { data, isError, isFetching, refetch } = useQuery({
    queryKey: queryKeys.edhrecDeck(deckKey, cardsKey, commanders),
    queryFn: () =>
      getDeckInsights(
        cards.map((c) => c.name),
        commanders,
      ),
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
  const comboCounts = useMemo(
    () => countCombosByMissingCard(almostIncluded, cards),
    [almostIncluded, cards],
  );

  const pick = (name: string) => {
    const params = new URLSearchParams(searchParams);
    params.set("commander", name);
    setSearchParams(params, { replace: true });
  };
  const picker = !known && legends.length > 0 && (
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

  if (!data) {
    if (isError)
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
    return (
      <div role="status" aria-label="Loading" className="flex flex-col gap-4">
        <Skeleton className="h-44 rounded-xl" />
        <div className="grid gap-4 lg:grid-cols-2">
          <Skeleton className="h-64 rounded-xl" />
          <Skeleton className="h-64 rounded-xl" />
        </div>
      </div>
    );
  }

  const { commander } = data;
  return (
    <div className="flex flex-col gap-4">
      {commander ? (
        <CommanderBanner commander={commander} picker={picker} />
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
                ? "Pick it to see what others play with it"
                : "This deck has no card that could be one"
              : "Card suggestions will show up here once it does"}
          </p>
          {picker}
        </Notice>
      )}
      <div className={commander ? "grid gap-4 lg:grid-cols-2" : "grid gap-4"}>
        <SaltPanel
          salt={data.salt}
          cards={cards}
          loading={data.pending.includes("salt")}
        />
        {commander && (
          <TypesPanel
            commander={commander}
            insights={data}
            cards={cards}
            commanders={commanders}
          />
        )}
      </div>
      {commander && (
        <Suggestions suggestions={data.suggestions} comboCounts={comboCounts} />
      )}
      <Articles
        articles={data.articles}
        cards={cards}
        loading={data.pending.includes("articles")}
      />
      <p className="text-center text-xs text-zinc-400">
        Stats, salt scores and articles from{" "}
        <Hyperlink href="https://edhrec.com">EDHREC</Hyperlink>. Card art from{" "}
        <Hyperlink href="https://scryfall.com">Scryfall</Hyperlink>
      </p>
    </div>
  );
}
