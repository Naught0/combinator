import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import {
  faPen,
  faPlus,
  faRotate,
  faTrash,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { AddDeckDialog } from "@/components/DeckDialog";
import { DeckTile } from "@/components/DeckTile";
import { DeleteDeckDialog } from "@/components/DeleteDeckDialog";
import { Notice } from "@/components/Notice";
import { ActionButton } from "@/components/ui/action-button";
import { Button } from "@/components/ui/button";
import { useMe } from "@/hooks/useMe";
import { useSavedDecks, useSyncDeck } from "@/hooks/useSavedDecks";
import { Loading } from "@/Loading";
import { getLoginUrl } from "@/services/auth";
import type { SavedDeckSummary } from "@/services/savedDecks";
import { UserDeckFilters, UserDecksContainer } from "@/UserDeck";
import { DeckListPagination } from "@/UserDeck/DeckListPagination";
import type { DeckFilter } from "@/UserDeck/Filters/deckFilters";
import { defaultFormValues } from "@/UserDeckFilterForm";
import {
  savedDeckFormats,
  savedDeckPath,
  sourceNames,
} from "@/util/savedDecks";

const sorts: DeckFilter[] = [
  { key: "updated", display: "Last updated" },
  { key: "created", display: "Date saved" },
  { key: "name", display: "Deck name" },
  { key: "bracket", display: "Bracket" },
  { key: "combos", display: "Combos" },
];

const formats = [{ value: "any", display: "Any" }, ...savedDeckFormats];

// What the list endpoint understands; anything else in the URL stays there
const PARAMS = [
  "filter",
  "fmt",
  "bracket",
  "sortType",
  "sortDirection",
  "pageNumber",
  "pageSize",
];

// Sits on card art, so it needs its own backdrop
const onArt = "border-white/15 bg-zinc-950/75 backdrop-blur-sm";

function SavedDeckTile({
  deck,
  onDelete,
}: {
  deck: SavedDeckSummary;
  onDelete: () => void;
}) {
  const sync = useSyncDeck();
  const navigate = useNavigate();
  const pasted = deck.source === "paste";
  const format = savedDeckFormats.find((f) => f.value === deck.format);
  return (
    <DeckTile
      to={savedDeckPath(deck)}
      name={deck.name}
      backgroundImage={deck.art}
      details={[
        sourceNames[deck.source],
        format?.display,
        // Deck sites only give us names, not how many of each
        `${deck.card_count} ${pasted ? "" : "unique "}card${deck.card_count === 1 ? "" : "s"}`,
      ]}
      comboCount={deck.combo_count}
      bracket={deck.bracket}
      actions={
        <>
          {pasted ? (
            <ActionButton
              className={onArt}
              icon={faPen}
              aria-label={`Edit ${deck.name}`}
              title="Edit"
              onClick={() =>
                navigate(`${savedDeckPath(deck)}?edit=1&tab=search`)
              }
            />
          ) : (
            <ActionButton
              className={onArt}
              icon={faRotate}
              aria-label={`Resync ${deck.name} from ${sourceNames[deck.source]}`}
              title={`Resync from ${sourceNames[deck.source]}`}
              loading={sync.isPending}
              onClick={() => sync.mutate(deck.id)}
            />
          )}
          <ActionButton
            tone="danger"
            className={`${onArt} text-zinc-200 hover:bg-rose-950/90`}
            icon={pasted ? faTrash : faXmark}
            aria-label={
              pasted
                ? `Delete ${deck.name}`
                : `Remove ${deck.name} from My Decks`
            }
            title={pasted ? "Delete" : "Remove from My Decks"}
            onClick={onDelete}
          />
        </>
      }
    />
  );
}

export function MyDecks() {
  const { data: me, isLoading: meLoading, isError, refetch } = useMe();
  if (meLoading) return <Loading size="lg" />;
  if (isError)
    return (
      <Notice title="Couldn't load your account">
        <Button size="sm" onClick={() => refetch()}>
          Retry
        </Button>
      </Notice>
    );
  if (!me)
    return (
      <Notice title="Log in to save decks">
        <p className="text-sm text-zinc-400 md:text-base">
          Keep deck links and card lists in one place
        </p>
        <Button size="sm" onClick={() => window.location.assign(getLoginUrl())}>
          Log in with Discord
        </Button>
      </Notice>
    );
  return <SavedDeckList />;
}

function SavedDeckList() {
  const [searchParams] = useSearchParams();
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<SavedDeckSummary | null>(null);

  const params: Record<string, string> = {};
  for (const key of PARAMS) {
    const value = searchParams.get(key);
    if (value && value !== "any") params[key] = value;
  }
  const { data, isLoading, isError, isRefetching, refetch } =
    useSavedDecks(params);
  const filtered = !!(params.filter || params.fmt || params.bracket);

  return (
    <div className="flex w-full max-w-screen-2xl flex-col gap-3 sm:gap-5">
      {/* Same width as the filters below, so the button lines up with their edge */}
      <div className="flex w-full flex-wrap items-center justify-between gap-3 md:max-w-screen-md">
        <div className="flex flex-col gap-1">
          <h1 className="font-serif text-xl font-bold sm:text-3xl xl:text-4xl">
            My Decks
          </h1>
          {data && (
            <p className="text-sm text-zinc-400">
              {data.totalResults} deck{data.totalResults === 1 ? "" : "s"}
            </p>
          )}
        </div>
        <ActionButton
          tone="primary"
          icon={faPlus}
          onClick={() => setAdding(true)}
        >
          Add deck
        </ActionButton>
      </div>
      <UserDeckFilters formats={formats} sorts={sorts} showLegality={false} />
      <UserDecksContainer
        pageSize={parseInt(params.pageSize ?? defaultFormValues.pageSize)}
        loading={isLoading}
      >
        {data?.data.map((deck) => (
          <SavedDeckTile
            key={deck.id}
            deck={deck}
            onDelete={() => setDeleting(deck)}
          />
        ))}
      </UserDecksContainer>
      {isError && !data && (
        <Notice title="Couldn't load your decks">
          <Button size="sm" disabled={isRefetching} onClick={() => refetch()}>
            Retry
          </Button>
        </Notice>
      )}
      {data?.totalResults === 0 && (
        <Notice title={filtered ? "No decks match" : "No saved decks yet"}>
          <p className="text-sm text-zinc-400 md:text-base">
            {filtered
              ? "Try a different search or filter"
              : "Add a Moxfield, Archidekt or MTGGoldfish link, or paste a card list"}
          </p>
        </Notice>
      )}
      {!!data && data.totalPages > 1 && (
        <DeckListPagination
          pageNumber={data.pageNumber}
          totalPages={data.totalPages}
        />
      )}
      <AddDeckDialog open={adding} onClose={() => setAdding(false)} />
      <DeleteDeckDialog deck={deleting} onClose={() => setDeleting(null)} />
    </div>
  );
}
