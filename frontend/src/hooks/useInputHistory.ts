import { atomWithStorage } from "jotai/utils";
import { useAtom, type WritableAtom } from "jotai";
import { useMe } from "./useMe";
import { deleteHistory, putHistory } from "../services/history";

export const MAX_ENTRIES = 8;

export const usernameHistoryAtom = atomWithStorage<string[]>(
  "usernameHistory",
  [],
);
export const deckUrlHistoryAtom = atomWithStorage<string[]>(
  "deckUrlHistory",
  [],
);

export function historyKind(atom: WritableAtom<string[], [string[]], void>) {
  return atom === deckUrlHistoryAtom ? "url" : "user";
}

export function useInputHistory(
  atom: WritableAtom<string[], [string[]], void>,
) {
  const [items, setItems] = useAtom(atom);
  const { data: me } = useMe();
  const kind = historyKind(atom);

  const add = (entry: string) => {
    const value = entry.trim();
    if (!value) return;
    setItems(
      [value, ...items.filter((i) => i !== value)].slice(0, MAX_ENTRIES),
    );
    if (me) putHistory({ kind, value }).catch(() => {});
  };
  const remove = (entry: string) => {
    setItems(items.filter((i) => i !== entry));
    if (me) deleteHistory(kind, entry).catch(() => {});
  };
  const clear = () => {
    setItems([]);
    if (me) deleteHistory(kind).catch(() => {});
  };

  return { items, add, remove, clear };
}
