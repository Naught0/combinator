import { atomWithStorage } from "jotai/utils";
import { useAtom, type WritableAtom } from "jotai";

const MAX_ENTRIES = 8;

export const usernameHistoryAtom = atomWithStorage<string[]>(
  "usernameHistory",
  [],
);
export const deckUrlHistoryAtom = atomWithStorage<string[]>(
  "deckUrlHistory",
  [],
);

export function useInputHistory(
  atom: WritableAtom<string[], [string[]], void>,
) {
  const [items, setItems] = useAtom(atom);

  const add = (entry: string) => {
    const value = entry.trim();
    if (!value) return;
    setItems(
      [value, ...items.filter((i) => i !== value)].slice(0, MAX_ENTRIES),
    );
  };
  const remove = (entry: string) => setItems(items.filter((i) => i !== entry));
  const clear = () => setItems([]);

  return { items, add, remove, clear };
}
