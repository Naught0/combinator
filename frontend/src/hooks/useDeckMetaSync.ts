import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useMe } from "@/hooks/useMe";
import { postDeckMeta } from "@/services";
import { putHistory } from "@/services/history";
import { queryKeys } from "@/services/queryKeys";
import { isHttpStatus } from "@/services/api";

// The server takes a deck signature for 10 minutes; leave a little slack
const SIG_MAX_AGE_MS = 9 * 60 * 1000;

/** `fetchedAt` is when deckData came from the server: a copy restored from
 * the saved query cache can be days old, and its signature long expired. */
export const useDeckMetaSync = (deckData?: DeckData, fetchedAt = 0) => {
  const { data: me } = useMe();
  const queryClient = useQueryClient();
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
      })
        // the account page lists history; show this visit there without a reload
        .then(() =>
          queryClient.invalidateQueries({ queryKey: queryKeys.history }),
        )
        .catch(() => {
          recorded.current = null;
        });
    }
    const { sig } = deckData;
    if (!sig || synced.current === sig) return;
    // A stale copy is refetched on mount; the fresh one brings a new sig
    if (Date.now() - fetchedAt > SIG_MAX_AGE_MS) return;
    synced.current = sig;
    postDeckMeta(deckData.source, deckData.id, sig).catch((e) => {
      // A rejected signature won't pass on a retry either
      if (!isHttpStatus(e, 400)) synced.current = null;
    });
  }, [me, deckData, fetchedAt, queryClient]);
};
