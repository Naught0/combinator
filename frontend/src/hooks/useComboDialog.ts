import { createContext, useContext, useState } from "react";

/** Which combo of a list has its dialog open, so the dialog can step to the
 * previous or next combo in that list */
export const ComboNavContext = createContext<{
  ids: string[];
  openId: string | null;
  setOpenId: (id: string | null) => void;
} | null>(null);

export type ComboNav = {
  index: number;
  total: number;
  onPrev?: () => void;
  onNext?: () => void;
};

/** Whether this combo's dialog is open, and how to open, close and leave it
 * for its neighbours. Outside a ComboNavProvider it's a plain open flag with
 * no neighbours. */
export function useComboDialog(id: string) {
  const ctx = useContext(ComboNavContext);
  const [localOpen, setLocalOpen] = useState(false);
  if (!ctx)
    return {
      open: localOpen,
      openDialog: () => setLocalOpen(true),
      closeDialog: () => setLocalOpen(false),
      nav: undefined,
    };
  const { ids, openId, setOpenId } = ctx;
  const index = ids.indexOf(id);
  const nav: ComboNav = {
    index,
    total: ids.length,
    onPrev: index > 0 ? () => setOpenId(ids[index - 1]) : undefined,
    onNext:
      index >= 0 && index < ids.length - 1
        ? () => setOpenId(ids[index + 1])
        : undefined,
  };
  return {
    open: openId === id,
    openDialog: () => setOpenId(id),
    closeDialog: () => setOpenId(null),
    nav: ids.length > 1 && index >= 0 ? nav : undefined,
  };
}
