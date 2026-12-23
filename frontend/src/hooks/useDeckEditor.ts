import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { errorDetail } from "@/services/api";
import { queryKeys } from "@/services/queryKeys";
import {
  changeDeck,
  type DeckChange,
  type SavedDeck,
} from "@/services/savedDecks";

export interface DeckEditor {
  /** Edit mode is on, so cards show their quantity controls */
  editing: boolean;
  saving: boolean;
  quantity: (cardName: string) => number;
  setQuantity: (cardName: string, quantity: number) => void;
  /** A change to this card hasn't been saved yet */
  isPending: (cardName: string) => boolean;
}

/** Set around a deck whose cards the viewer can change; null everywhere else. */
export const DeckEditorContext = createContext<DeckEditor | null>(null);
export const useDeckEditorContext = () => useContext(DeckEditorContext);

// Quick clicks go out together, so combos are worked out once for all of them
const SAVE_DELAY_MS = 500;

type Quantities = Record<string, number>;

export function useDeckEditor(deck: SavedDeck | undefined, editing: boolean) {
  const id = deck?.id ?? "";
  const queryClient = useQueryClient();
  // Shown at once; dropped when the save comes back, whichever way it went
  const [pending, setPending] = useState<Quantities>({});
  const queued = useRef<Quantities>({});
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const setQuantityRef = useRef<DeckEditor["setQuantity"]>(() => undefined);

  const { mutate, isPending: saving } = useMutation({
    // one at a time and in order, since each save rewrites the list
    scope: { id: `saved-deck-${id}` },
    mutationFn: (change: DeckChange) => changeDeck(id, change),
    onSuccess: (fresh, { cards = {} }) => {
      const deckKey = queryKeys.savedDeck(id);
      const before = queryClient.getQueryData<SavedDeck>(deckKey)?.quantities;
      queryClient.setQueryData(deckKey, fresh);
      queryClient.invalidateQueries({ queryKey: queryKeys.savedDeckLists });
      for (const [name, quantity] of Object.entries(cards)) {
        const was = before?.[name] ?? 0;
        if (!was === !quantity) continue;
        toast.success(`${quantity ? "Added" : "Removed"} ${name}`, {
          action: {
            label: "Undo",
            onClick: () => setQuantityRef.current(name, was),
          },
        });
      }
    },
    onError: (e) => toast.error(errorDetail(e, "Couldn't save the change")),
    onSettled: (_, __, { cards = {} }) =>
      setPending((all) =>
        Object.fromEntries(
          Object.entries(all).filter(([name, q]) => cards[name] !== q),
        ),
      ),
  });

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const cards = queued.current;
    if (Object.keys(cards).length === 0) return;
    queued.current = {};
    mutate({ cards });
  }, [mutate]);

  // Leaving the page doesn't lose the last clicks
  useEffect(() => flush, [flush]);

  const setQuantity = useCallback(
    (name: string, quantity: number) => {
      queued.current[name] = quantity;
      setPending((all) => ({ ...all, [name]: quantity }));
      clearTimeout(timer.current);
      timer.current = setTimeout(flush, SAVE_DELAY_MS);
    },
    [flush],
  );
  setQuantityRef.current = setQuantity;

  const quantities = deck?.quantities;
  const editor = useMemo<DeckEditor>(
    () => ({
      editing,
      saving: saving || Object.keys(pending).length > 0,
      quantity: (name) => pending[name] ?? quantities?.[name] ?? 0,
      setQuantity,
      isPending: (name) => name in pending,
    }),
    [editing, saving, pending, quantities, setQuantity],
  );
  const setDetails = useCallback(
    (details: Pick<DeckChange, "name" | "format">) => mutate(details),
    [mutate],
  );
  return { editor, setDetails, flush };
}
