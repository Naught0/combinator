import { faBookmark as faSaved } from "@fortawesome/free-solid-svg-icons";
import { faBookmark } from "@fortawesome/free-regular-svg-icons";
import { toast } from "sonner";
import { useMe } from "@/hooks/useMe";
import {
  useDeleteDeck,
  useSaveDeck,
  useSavedDeckLookup,
} from "@/hooks/useSavedDecks";
import { errorDetail } from "@/services/api";
import { getLoginUrl } from "@/services/auth";
import { ActionButton } from "./ui/action-button";

/** Saves a deck from a deck site to My Decks, or takes it back out. */
export function SaveDeckButton({
  source,
  deckId,
}: {
  source: DeckSource;
  deckId: string;
}) {
  const { data: me } = useMe();
  const { data: savedId } = useSavedDeckLookup(source, deckId);
  const save = useSaveDeck();
  const remove = useDeleteDeck();

  if (me === null)
    return (
      <ActionButton
        tone="save"
        icon={faBookmark}
        onClick={() => window.location.assign(getLoginUrl())}
      >
        Log in to save
      </ActionButton>
    );
  // Still finding out whether they're logged in, or have it saved
  if (!me || savedId === undefined) return null;

  if (savedId)
    return (
      <ActionButton
        tone="saved"
        icon={faSaved}
        aria-label="Saved. Remove from My Decks"
        title="Remove from My Decks"
        loading={remove.isPending}
        onClick={() => remove.mutate(savedId)}
      >
        Saved
      </ActionButton>
    );
  return (
    <ActionButton
      tone="save"
      icon={faBookmark}
      loading={save.isPending}
      onClick={() =>
        save.mutate(
          { source, deck_id: deckId },
          {
            onError: (e) =>
              toast.error(errorDetail(e, "Couldn't save the deck")),
          },
        )
      }
    >
      Save deck
    </ActionButton>
  );
}
