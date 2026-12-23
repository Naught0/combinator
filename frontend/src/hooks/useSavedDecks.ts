import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { useMe } from "./useMe";
import { errorDetail } from "@/services/api";
import { queryKeys } from "@/services/queryKeys";
import {
  deleteDeck,
  editDeck,
  findSavedDeck,
  getSavedDeck,
  getSavedDecks,
  saveDeck,
  syncDeck,
  type NewDeck,
  type PastedDeck,
  type SaveResult,
} from "@/services/savedDecks";

const COMBO_POLL_MS = 3000;
// The server counts combos right after a save; stop asking if it hasn't by now
const COMBO_WAIT_MS = 60_000;

export function useSavedDecks(params: Record<string, string>) {
  const { data: me } = useMe();
  return useQuery({
    queryKey: queryKeys.savedDeckList(params),
    queryFn: () => getSavedDecks(params),
    enabled: !!me,
    staleTime: 0,
    placeholderData: keepPreviousData,
    refetchInterval: (q) =>
      q.state.data?.data.some(
        (d) =>
          d.combo_count == null &&
          Date.now() - Date.parse(d.updated_at) < COMBO_WAIT_MS,
      )
        ? COMBO_POLL_MS
        : false,
  });
}

export function useSavedDeck(id: string | undefined) {
  const { data: me } = useMe();
  return useQuery({
    queryKey: queryKeys.savedDeck(id ?? ""),
    queryFn: () => getSavedDeck(id!),
    enabled: !!me && !!id,
  });
}

/** The saved id of a deck from a deck site; null when it isn't saved. */
export function useSavedDeckLookup(source: DeckSource, deckId: string) {
  const { data: me } = useMe();
  return useQuery({
    queryKey: queryKeys.savedDeckLookup(source, deckId),
    queryFn: () => findSavedDeck(source, deckId),
    enabled: !!me,
  });
}

const useInvalidate = () => {
  const queryClient = useQueryClient();
  return () =>
    queryClient.invalidateQueries({ queryKey: queryKeys.savedDecks });
};

const reportSaved = ({ name, unmatched }: SaveResult) => {
  if (unmatched.length === 0) {
    toast.success(`Saved ${name}`);
    return;
  }
  const shown = unmatched.slice(0, 5).join(", ");
  const more = unmatched.length > 5 ? ` and ${unmatched.length - 5} more` : "";
  toast.warning(`Saved ${name}, but some cards weren't found`, {
    description: shown + more,
    duration: 10_000,
  });
};

/** Saves a new deck, or replaces a pasted one when given its id. */
export function useSaveDeck(id?: string) {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (deck: NewDeck) =>
      id ? editDeck(id, deck as PastedDeck) : saveDeck(deck),
    onSuccess: (result) => {
      reportSaved(result);
      return invalidate();
    },
  });
}

export function useSyncDeck() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: syncDeck,
    onSuccess: ({ name, changed }) => {
      toast.success(changed ? `Updated ${name}` : `${name} is up to date`);
      return invalidate();
    },
    onError: (e) => toast.error(errorDetail(e, "Couldn't resync the deck")),
  });
}

export function useDeleteDeck() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteDeck,
    onSuccess: (_, id) => {
      toast.success("Removed from My Decks");
      const deckKey = queryKeys.savedDeck(id);
      // Its own page may still be open: refetching would flash "not found"
      // before that page gets to leave
      queryClient.invalidateQueries({ queryKey: deckKey, refetchType: "none" });
      return queryClient.invalidateQueries({
        queryKey: queryKeys.savedDecks,
        predicate: (q) => q.queryKey[2] !== id,
      });
    },
    onError: () => toast.error("Couldn't remove the deck"),
  });
}
