import { useEffect, useRef } from "react";
import { useMe } from "@/hooks/useMe";
import { postDeckMeta } from "@/services";
import { hashDeck } from "@/util/hash";

export const useDeckMetaSync = (deckData?: DeckData) => {
  const { data: me } = useMe();
  const synced = useRef<string | null>(null);

  useEffect(() => {
    if (!me || !deckData) return;
    const hash = hashDeck(
      deckData.cards.map((c) => c.name),
      deckData.meta?.format,
    );
    const key = `${deckData.source}/${deckData.id}/${hash}`;
    if (synced.current === key) return;
    synced.current = key;
    postDeckMeta(deckData.source, deckData.id, hash).catch(() => {
      synced.current = null;
    });
  }, [me, deckData]);
};
