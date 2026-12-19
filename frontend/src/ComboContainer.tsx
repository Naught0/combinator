import { ComboTabs } from "./ComboTabs";
import { Loading } from "./Loading";
import { getCachedDeck, getDeckById } from "./services";
import { AxiosError } from "axios";
import { useQuery } from "@tanstack/react-query";
import { DeckInfo } from "./DeckInfo";
import { Error } from "./Error";
import { useDeckMetaSync } from "./hooks/useDeckMetaSync";
import { useSearchParams } from "react-router";
import { useMemo } from "react";

export const ComboContainer = ({
  deckId,
  source,
  ownerLink,
}: {
  deckId: string;
  source: DeckSource;
  ownerLink?: { to: string; label: string };
}) => {
  const {
    data: liveData,
    isError,
    error,
    isFetching,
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
  const updating = !liveData && !!cachedData && isFetching;
  useDeckMetaSync(deckData);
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
  if (error?.response?.status === 404 && !deckData)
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
          ownerLink={ownerLink}
          updating={updating}
        />
      )}
      {effectiveDeckData && <ComboTabs deckData={effectiveDeckData} />}
    </div>
  );
};
