import { useEffect, useRef } from "react";
import { useMe } from "@/hooks/useMe";
import { postDeckMeta } from "@/services";
import { putHistory } from "@/services/history";

export const useDeckMetaSync = (deckData?: DeckData) => {
  const { data: me } = useMe();
  const synced = useRef<string | null>(null);
  const recorded = useRef<string | null>(null);

  useEffect(() => {
    if (!me || !deckData || deckData.source === "paste") return;
    const value = `${deckData.source}/${deckData.id}`;
    if (recorded.current !== value) {
      recorded.current = value;
      putHistory({
        kind: "deck",
        value,
        title: deckData.meta?.name,
        source: deckData.source,
      }).catch(() => {
        recorded.current = null;
      });
    }
    const { sig } = deckData;
    if (!sig || synced.current === sig) return;
    synced.current = sig;
    postDeckMeta(deckData.source, deckData.id, sig).catch(() => {
      synced.current = null;
    });
  }, [me, deckData]);
};
