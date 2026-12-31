import { ComboTabs } from "./ComboTabs";
import { Loading } from "./Loading";
import { getCachedDeck, getDeckById, refreshDeck } from "./services";
import { isHttpStatus } from "./services/api";
import { useMe } from "./hooks/useMe";
import { toast } from "sonner";
import { AxiosError } from "axios";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { DeckInfo } from "./DeckInfo";
import { FavoriteButton } from "./components/FavoriteButton";
import { SaveDeckButton } from "./components/SaveDeckButton";
import { Error } from "./Error";
import { useDeckMetaSync } from "./hooks/useDeckMetaSync";
import { useSearchParams } from "react-router";
import { useEffect, useMemo, useRef, useState } from "react";

export const ComboContainer = ({
  deckId,
  source,
}: {
  deckId: string;
  source: DeckSource;
}) => {
  const {
    data: liveData,
    isError,
    error,
    isFetching,
    isFetchedAfterMount,
    dataUpdatedAt,
  } = useQuery<DeckData, AxiosError>({
    queryKey: ["deck-data", { id: deckId, source }],
    queryFn: () => getDeckById(source, deckId),
  });
  const { data: cachedData } = useQuery<DeckData>({
    queryKey: ["deck-cached", { id: deckId, source }],
    queryFn: () => getCachedDeck(source, deckId),
    enabled: !liveData,
    staleTime: Infinity,
  });
  const deckData = liveData ?? cachedData;
  const isLoading = !deckData && isFetching;
  // any background refetch while we already have something on screen
  const updating = !!deckData && isFetching;
  const lastSeen = useRef<{ id: string; hash?: string | null } | undefined>(
    undefined,
  );
  useEffect(() => {
    const hash = deckData?.hash;
    if (!hash) return;
    const prev = lastSeen.current;
    if (prev && prev.id === deckId && prev.hash && prev.hash !== hash) {
      // Not always an edit: our own card lookup fixes change the hash too
      toast.info("Loaded the latest card list. Updating combos");
    }
    lastSeen.current = { id: deckId, hash };
  }, [deckData?.hash, deckId]);
  // Only live data carries a signature; the /cached copy has none
  useDeckMetaSync(deckData, dataUpdatedAt);
  const { data: me } = useMe();
  const queryClient = useQueryClient();
  const [blockedUntil, setBlockedUntil] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (blockedUntil <= Date.now()) return;
    const timer = setTimeout(
      () => setNow(Date.now()),
      blockedUntil - Date.now() + 100,
    );
    return () => clearTimeout(timer);
  }, [blockedUntil]);
  const refresh = useMutation({
    mutationFn: () => refreshDeck(source, deckId),
    onSuccess: (fresh) => {
      const changed = !!fresh.hash && fresh.hash !== deckData?.hash;
      // this toast covers it; keep the background-change notice from firing too
      lastSeen.current = { id: deckId, hash: fresh.hash };
      queryClient.setQueryData(["deck-data", { id: deckId, source }], fresh);
      queryClient.invalidateQueries({
        queryKey: ["combo-data", { source, id: deckId }],
      });
      toast.success(
        changed ? "Deck updated. Updating its combos" : "Deck is up to date",
      );
    },
    onError: (e: AxiosError) => {
      if (isHttpStatus(e, 429)) {
        const wait = Number(e.response?.headers?.["retry-after"]) || 60;
        setBlockedUntil(Date.now() + wait * 1000);
        setNow(Date.now());
        toast.info("You refreshed recently. Try again in a bit.");
      } else {
        toast.error("Couldn't refresh the deck");
      }
    },
  });
  const canRefresh = !!me;
  const [searchParams, setSearchParams] = useSearchParams();
  const formatParam = searchParams.get("format");
  const metaFormat = deckData?.meta?.format;
  const effectiveFormat = metaFormat ?? formatParam ?? null;
  const effectiveDeckData = useMemo<DeckData | undefined>(
    () =>
      deckData?.meta && !metaFormat && effectiveFormat
        ? { ...deckData, meta: { ...deckData.meta, format: effectiveFormat } }
        : deckData,
    [deckData, metaFormat, effectiveFormat],
  );
  const setFormat = (format: string | null) => {
    const params = new URLSearchParams(searchParams);
    if (format) params.set("format", format);
    else params.delete("format");
    setSearchParams(params, { replace: true });
  };
  const meta = effectiveDeckData?.meta;
  if (error?.response?.status === 404)
    return <Error message={"Deck not found"} />;

  if (isError && !deckData)
    return <Error code={error?.response?.status} message={error.message} />;

  return (
    <div className="flex flex-col gap-3">
      {isLoading && <Loading size="lg" message="Loading deck" />}
      {meta && (
        <DeckInfo
          meta={meta}
          cards={deckData?.cards}
          formatEditable={!metaFormat}
          onFormatChange={setFormat}
          updating={updating}
          onRefresh={canRefresh ? () => refresh.mutate() : undefined}
          refreshing={refresh.isPending}
          refreshBlocked={blockedUntil > now}
          actions={
            <>
              <SaveDeckButton source={source} deckId={deckId} />
              <FavoriteButton
                kind="deck"
                value={`${source}/${deckId}`}
                title={meta.name.slice(0, 200)}
              />
            </>
          }
        />
      )}
      {effectiveDeckData && (
        <ComboTabs
          deckData={effectiveDeckData}
          checkingDeck={isFetching && !isFetchedAfterMount}
        />
      )}
    </div>
  );
};
