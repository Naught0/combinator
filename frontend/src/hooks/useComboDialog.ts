import {
  createContext,
  useContext,
  useState,
  useSyncExternalStore,
} from "react";

/** Holds which combo's dialog is open. A store rather than context state, so
 * opening one or stepping to the next re-renders only the two combos whose
 * open flag changes, not every combo in the list. */
export function createOpenComboStore() {
  let openId: string | null = null;
  const listeners = new Set<() => void>();
  return {
    get: () => openId,
    set: (id: string | null) => {
      if (id === openId) return;
      openId = id;
      listeners.forEach((l) => l());
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

type OpenComboStore = ReturnType<typeof createOpenComboStore>;

/** A list's combo ids and names in order, and which one has its dialog open, so the
 * dialog can step to the previous or next combo in that list */
export const ComboNavContext = createContext<{
  ids: string[];
  names: string[];
  store: OpenComboStore;
} | null>(null);

export type ComboNav = {
  index: number;
  total: number;
  /** Every combo in the list by name, to jump straight to one */
  names: string[];
  onSelect: (index: number) => void;
  onPrev?: () => void;
  onNext?: () => void;
};

const noSubscribe = () => () => {};

/** Whether this combo's dialog is open, and how to open, close and leave it
 * for its neighbours. Outside a ComboNavProvider it's a plain open flag with
 * no neighbours. */
export function useComboDialog(id: string) {
  const ctx = useContext(ComboNavContext);
  const [localOpen, setLocalOpen] = useState(false);
  const storeOpen = useSyncExternalStore(
    ctx?.store.subscribe ?? noSubscribe,
    () => ctx?.store.get() === id,
  );
  if (!ctx)
    return {
      open: localOpen,
      openDialog: () => setLocalOpen(true),
      closeDialog: () => setLocalOpen(false),
      nav: undefined,
    };
  const { ids, names, store } = ctx;
  const index = ids.indexOf(id);
  const total = ids.length;
  // Wraps around: previous from the first goes to the last, and back
  const nav: ComboNav = {
    index,
    total,
    names,
    onSelect: (i) => store.set(ids[i]),
    onPrev: () => store.set(ids[(index - 1 + total) % total]),
    onNext: () => store.set(ids[(index + 1) % total]),
  };
  return {
    open: storeOpen,
    openDialog: () => store.set(id),
    closeDialog: () => store.set(null),
    nav: ids.length > 1 && index >= 0 ? nav : undefined,
  };
}
