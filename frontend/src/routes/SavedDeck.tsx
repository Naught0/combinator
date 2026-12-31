import { useCallback, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowLeft, faPen } from "@fortawesome/free-solid-svg-icons";
import { ComboTabs } from "@/ComboTabs";
import { EditDeckDialog } from "@/components/DeckDialog";
import { DeckEditPanel } from "@/components/DeckEditPanel";
import { DeleteDeckDialog } from "@/components/DeleteDeckDialog";
import { FavoriteButton } from "@/components/FavoriteButton";
import { Notice } from "@/components/Notice";
import { ActionButton } from "@/components/ui/action-button";
import { Button } from "@/components/ui/button";
import { DeckInfo } from "@/DeckInfo";
import { Error } from "@/Error";
import { DeckEditorContext, useDeckEditor } from "@/hooks/useDeckEditor";
import { useMe } from "@/hooks/useMe";
import { useSavedDeck } from "@/hooks/useSavedDecks";
import { Loading } from "@/Loading";
import { isHttpStatus } from "@/services/api";
import { getLoginUrl } from "@/services/auth";
import { getSavedDeckCombos } from "@/services/savedDecks";

/** A pasted list from My Decks. Only its owner can open it. */
export function SavedDeck() {
  const { id } = useParams<{ id: string }>();
  // A fresh editor per deck, so one deck's unsaved clicks can't reach another
  return <SavedDeckPage key={id} id={id} />;
}

function SavedDeckPage({ id }: { id?: string }) {
  const { data: me } = useMe();
  const { data: deck, error, refetch } = useSavedDeck(id);
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const editing = searchParams.has("edit");
  const [editingText, setEditingText] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const { editor, setDetails, flush } = useDeckEditor(deck, editing);

  const setEditing = (on: boolean) => {
    const params = new URLSearchParams(searchParams);
    if (on) {
      params.set("edit", "1");
      // the tab where the cards are
      params.set("tab", "search");
    } else {
      params.delete("edit");
    }
    setSearchParams(params, { replace: true });
  };

  const deckData = useMemo<DeckData | undefined>(
    () =>
      deck && {
        id: deck.id,
        source: deck.source,
        hash: deck.hash,
        cards: deck.cards ?? [],
        meta: {
          name: deck.name,
          author: deck.author ?? "",
          format: deck.format,
          bracket: deck.bracket,
          colors: [],
        },
      },
    [deck],
  );
  const loadCombos = useCallback(
    (hash: string) => getSavedDeckCombos(id!, hash),
    [id],
  );

  if (me === null)
    return (
      <Notice title="Log in to see this deck">
        <Button size="sm" onClick={() => window.location.assign(getLoginUrl())}>
          Log in with Discord
        </Button>
      </Notice>
    );
  if (isHttpStatus(error, 404)) return <Error message="Deck not found" />;
  if (error && !deck)
    return (
      <Notice title="Couldn't load the deck">
        <Button size="sm" onClick={() => refetch()}>
          Retry
        </Button>
      </Notice>
    );
  if (!deck || !deckData) return <Loading size="lg" message="Loading deck" />;

  return (
    <DeckEditorContext.Provider value={editor}>
      <div className="flex flex-col gap-3">
        <Link
          to="/my-decks"
          className="inline-flex w-fit items-center gap-2 text-sm text-zinc-400 hover:text-zinc-200"
        >
          <FontAwesomeIcon icon={faArrowLeft} />
          My Decks
        </Link>
        {editing ? (
          <DeckEditPanel
            deck={deck}
            editor={editor}
            onDetails={setDetails}
            onEditText={() => {
              // the text editor starts from the saved list
              flush();
              setEditingText(true);
            }}
            onDelete={() => setDeleting(true)}
            onDone={() => setEditing(false)}
          />
        ) : (
          <DeckInfo
            meta={deckData.meta!}
            cards={deckData.cards}
            actions={
              <>
                <ActionButton icon={faPen} onClick={() => setEditing(true)}>
                  Edit deck
                </ActionButton>
                <FavoriteButton
                  kind="deck"
                  value={`paste/${deck.id}`}
                  title={deck.name}
                />
              </>
            }
          />
        )}
        <ComboTabs deckData={deckData} loadCombos={loadCombos} />
        <EditDeckDialog
          // opens once pending card changes are in the text
          id={editingText && !editor.saving ? deck.id : null}
          onClose={() => setEditingText(false)}
        />
        <DeleteDeckDialog
          deck={deleting ? deck : null}
          onClose={() => setDeleting(false)}
          onDeleted={() => navigate("/my-decks", { replace: true })}
        />
      </div>
    </DeckEditorContext.Provider>
  );
}
