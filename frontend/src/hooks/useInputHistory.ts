import { atom, useAtomValue, useStore, type WritableAtom } from "jotai";
import { atomWithStorage } from "jotai/utils";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useMe } from "./useMe";
import {
  deleteHistory,
  getHistory,
  putHistory,
  type HistoryEntry,
  type HistoryKind,
} from "../services/history";
import { queryKeys } from "../services/queryKeys";

export const MAX_ENTRIES = 8;

export const usernameHistoryAtom = atomWithStorage<string[]>(
  "usernameHistory",
  [],
);
export const deckUrlHistoryAtom = atomWithStorage<string[]>(
  "deckUrlHistory",
  [],
);

// Kinds mirrored in localStorage so history works logged out. Add a kind here
// (and an atom) to make it usable with useHistory/useHistorySync.
export const historyAtoms = {
  user: usernameHistoryAtom,
  url: deckUrlHistoryAtom,
};
export type LocalHistoryKind = keyof typeof historyAtoms;

const emptyAtom = atom<string[]>([]);

type StringListAtom = WritableAtom<string[], [string[]], void>;

const kindOfAtom = (target: StringListAtom): LocalHistoryKind => {
  const found = (Object.keys(historyAtoms) as LocalHistoryKind[]).find(
    (k) => (historyAtoms[k] as unknown) === target,
  );
  if (!found) throw new Error("Unregistered history atom");
  return found;
};

/** Server-backed when logged in, localStorage-backed otherwise. `entries` is
 * the full server list (logged in only); `items` is the capped local mirror. */
export function useHistory(kind: HistoryKind) {
  const { data: me } = useMe();
  const queryClient = useQueryClient();
  const store = useStore();
  const localAtom = historyAtoms[kind as LocalHistoryKind] as
    | StringListAtom
    | undefined;
  const items = useAtomValue(localAtom ?? emptyAtom);

  const { data: all, isLoading } = useQuery({
    queryKey: queryKeys.history,
    queryFn: getHistory,
    enabled: !!me,
    // cheap, and changed by other tabs and devices: show the cached list, then recheck
    staleTime: 0,
  });
  const entries: HistoryEntry[] = (all ?? []).filter((e) => e.kind === kind);

  const setLocal = (next: string[]) => localAtom && store.set(localAtom, next);
  const current = () => (localAtom ? store.get(localAtom) : []);

  const push = async (action: () => Promise<void>) => {
    try {
      await action();
    } catch {
      toast.error("Couldn't update history");
    } finally {
      queryClient.invalidateQueries({ queryKey: queryKeys.history });
    }
  };

  const add = (entry: string) => {
    const value = entry.trim();
    if (!value) return;
    setLocal(
      [value, ...current().filter((i) => i !== value)].slice(0, MAX_ENTRIES),
    );
    if (me) push(() => putHistory({ kind, value }));
  };
  const remove = (value: string) => {
    setLocal(current().filter((i) => i !== value));
    if (me) push(() => deleteHistory(kind, value));
  };
  const clear = () => {
    setLocal([]);
    if (me) push(() => deleteHistory(kind));
  };

  return { items, entries, isLoading, add, remove, clear };
}

export function useInputHistory(atom: StringListAtom) {
  const { items, add, remove, clear } = useHistory(kindOfAtom(atom));
  return { items, add, remove, clear };
}
