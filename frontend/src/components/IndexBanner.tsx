import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import { toast } from "sonner";
import { useMe } from "@/hooks/useMe";
import {
  getIndexStatus,
  refreshUserDecks,
  startIndex,
  type ScanScope,
} from "@/services";
import { getLoginUrl } from "@/services/auth";
import { queryKeys } from "@/services/queryKeys";
import { Button } from "./ui/button";

const POLL_MS = 3000;

const ExternalLink = ({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) => (
  <a
    href={href}
    target="_blank"
    rel="noreferrer"
    className="text-zinc-200 underline hover:text-white"
  >
    {children}
  </a>
);

const formatTime = (epochSeconds: number) =>
  new Date(epochSeconds * 1000).toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  });

export function IndexBanner({
  userName,
  considered,
  totalAvailable,
  sorting,
  needsScan,
  fmt,
}: {
  userName: string;
  /** the format filter, so the banner offers to scan the decks on screen */
  fmt: string;
  considered?: number;
  totalAvailable?: number;
  sorting: boolean;
  /** sorting by something only a scan can provide (combos) */
  needsScan: boolean;
}) {
  const { data: me } = useMe();
  const queryClient = useQueryClient();
  const key = queryKeys.moxfieldIndex(userName, fmt);
  const { data: status } = useQuery({
    queryKey: key,
    queryFn: () => getIndexStatus(userName, fmt),
    refetchInterval: (q) =>
      q.state.data?.status === "running" ? POLL_MS : false,
    staleTime: 0,
  });
  const start = useMutation({
    mutationFn: (scope: ScanScope) => startIndex(userName, scope),
    onSuccess: (data) => {
      queryClient.setQueryData(key, data);
      queryClient.invalidateQueries({ queryKey: queryKeys.myIndex });
    },
    onError: (
      e: AxiosError<{ detail?: { locked_until?: number } | string }>,
    ) => {
      const status = e.response?.status;
      const detail = e.response?.data?.detail;
      if (status === 409) {
        queryClient.invalidateQueries({ queryKey: key });
        const until =
          typeof detail === "object" ? detail?.locked_until : undefined;
        toast.error(
          until
            ? `Indexing was run recently. Try again after ${formatTime(until)}.`
            : "Indexing was run recently. Try again later.",
        );
      } else if (status === 429) {
        toast.error(
          typeof detail === "string"
            ? detail
            : "Indexing is busy right now, try again soon",
        );
      } else {
        toast.error("Couldn't start indexing");
      }
    },
  });

  const { isFetching: checking } = useQuery({
    queryKey: queryKeys.moxfieldRefresh(userName),
    queryFn: async () => {
      const result = await refreshUserDecks(userName);
      if (result.changed || result.new) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.moxfieldIndex(userName),
        });
        queryClient.invalidateQueries({ queryKey: queryKeys.moxfieldDecks });
      }
      return result;
    },
    enabled: !!me && sorting && !!status?.enabled,
    staleTime: (q) => Math.max(60_000, (q.state.data?.retry_after ?? 0) * 1000),
    retry: false,
  });

  const running = status?.status === "running";
  const [now, setNow] = useState(() => Date.now());
  const lockEnd = status?.locked_until ? status.locked_until * 1000 : 0;
  useEffect(() => {
    if (lockEnd <= Date.now()) return;
    const timer = setTimeout(
      () => setNow(Date.now()),
      lockEnd - Date.now() + 500,
    );
    return () => clearTimeout(timer);
  }, [lockEnd]);
  const locked = lockEnd > now;
  const previousStatus = useRef(status?.status);
  useEffect(() => {
    if (previousStatus.current === "running" && status?.status === "done") {
      queryClient.invalidateQueries({ queryKey: queryKeys.moxfieldDecks });
    }
    previousStatus.current = status?.status;
  }, [status?.status, queryClient]);

  const capped =
    considered != null && totalAvailable != null && totalAvailable > considered;
  const pending = status?.pending ?? 0;
  const neverScanned = needsScan && status?.status === "none";
  if (
    !sorting ||
    !status?.enabled ||
    (!capped && !pending && !neverScanned && !running)
  )
    return null;

  const lockedUntil = locked ? formatTime(status.locked_until!) : null;
  const firstTime = status.status === "none";

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-zinc-700 bg-zinc-800/80 p-3 text-sm sm:flex-row sm:items-center sm:justify-between sm:p-4">
      <div className="flex flex-col gap-0.5">
        {firstTime ? (
          <>
            <p className="font-medium">
              Do you want to import and scan your Moxfield decks?
            </p>
            <p className="text-zinc-400">
              {capped
                ? `Sorting only considers ${considered} of ${totalAvailable} decks right now. `
                : pending > 0
                  ? `${pending} of your decks haven't been scanned yet. `
                  : ""}
              Combos have to be calculated for every deck, which takes a while.
              We go slowly to be respectful of the sites we get this data from:{" "}
              <ExternalLink href="https://moxfield.com">Moxfield</ExternalLink>,{" "}
              <ExternalLink href="https://scryfall.com">Scryfall</ExternalLink>{" "}
              and{" "}
              <ExternalLink href="https://commanderspellbook.com">
                Commander Spellbook
              </ExternalLink>
              .
            </p>
          </>
        ) : (
          <>
            {capped && (
              <p>
                Sorting only considers {considered} of {totalAvailable} decks.
              </p>
            )}
            {pending > 0 && (
              <p>
                {pending} deck{pending === 1 ? " is" : "s are"} new or changed
                since the last index.
              </p>
            )}
            <p className="text-zinc-400">
              {running
                ? `Indexing ${status.done} / ${status.total} decks. This takes a while.`
                : lockedUntil
                  ? `Indexed recently. You can re-index after ${lockedUntil}.`
                  : "Re-index to pick up the latest changes."}
            </p>
          </>
        )}
      </div>
      {me ? (
        running ? (
          <Button size="sm" disabled>
            Indexing…
          </Button>
        ) : (
          <div className="flex flex-wrap gap-2">
            {(["commander", "all"] as const).map((scope) => (
              <Button
                key={scope}
                size="sm"
                variant={scope === "all" ? "secondary" : "primary"}
                disabled={start.isPending || checking || locked}
                onClick={() => start.mutate(scope)}
                title={
                  scope === "commander"
                    ? "Only Commander / EDH decks. Faster if that's all you play"
                    : "Every deck, in every format"
                }
              >
                {firstTime ? "Scan" : capped ? "Index" : "Re-index"}{" "}
                {scope === "commander" ? "Commander decks" : "all decks"}
              </Button>
            ))}
          </div>
        )
      ) : (
        <Button size="sm" onClick={() => window.location.assign(getLoginUrl())}>
          Log in to scan all decks
        </Button>
      )}
    </div>
  );
}
