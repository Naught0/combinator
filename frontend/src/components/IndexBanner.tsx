import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AxiosError } from "axios";
import { toast } from "sonner";
import { useMe } from "@/hooks/useMe";
import { getIndexStatus, refreshUserDecks, startIndex } from "@/services";
import { loginUrl } from "@/services/auth";
import { queryKeys } from "@/services/queryKeys";
import { Button } from "./ui/button";

const POLL_MS = 3000;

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
}: {
  userName: string;
  considered?: number;
  totalAvailable?: number;
  sorting: boolean;
}) {
  const { data: me } = useMe();
  const queryClient = useQueryClient();
  const key = queryKeys.moxfieldIndex(userName);
  const { data: status } = useQuery({
    queryKey: key,
    queryFn: () => getIndexStatus(userName),
    refetchInterval: (q) =>
      q.state.data?.status === "running" ? POLL_MS : false,
    staleTime: 0,
  });
  const start = useMutation({
    mutationFn: () => startIndex(userName),
    onSuccess: (data) => queryClient.setQueryData(key, data),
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
            ? `Indexing is on cooldown until ${formatTime(until)}`
            : "Indexing is on cooldown",
        );
      } else if (status === 429) {
        toast.error("Too many indexing jobs running, try again soon");
      } else {
        toast.error("Couldn't start indexing");
      }
    },
  });

  useQuery({
    queryKey: queryKeys.moxfieldRefresh(userName),
    queryFn: async () => {
      const result = await refreshUserDecks(userName);
      if (result.changed || result.new) {
        queryClient.invalidateQueries({ queryKey: key });
        queryClient.invalidateQueries({ queryKey: queryKeys.moxfieldDecks });
      }
      return result;
    },
    enabled: !!me && sorting && !!status?.enabled,
    staleTime: (q) => Math.max(60_000, (q.state.data?.retry_after ?? 0) * 1000),
    retry: false,
  });

  const running = status?.status === "running";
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
  if (!sorting || !status?.enabled || (!capped && !pending)) return null;

  const lockedUntil = status.locked_until
    ? formatTime(status.locked_until)
    : null;

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-zinc-700 bg-zinc-800/80 p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-0.5">
        {capped && (
          <p>
            Sorting only considers {considered} of {totalAvailable} decks.
          </p>
        )}
        {pending > 0 && (
          <p>
            {pending} deck{pending === 1 ? " is" : "s are"} new or changed since
            the last index.
          </p>
        )}
        <p className="text-zinc-400">
          {running
            ? `Indexing ${status.done} / ${status.total} decks. About one deck every two seconds.`
            : lockedUntil
              ? `Indexing is on cooldown until ${lockedUntil}.`
              : "Indexing crawls every deck slowly, about one every two seconds."}
        </p>
      </div>
      {me ? (
        <Button
          size="sm"
          disabled={running || start.isPending || !!lockedUntil}
          onClick={() => start.mutate()}
        >
          {running
            ? "Indexing…"
            : capped
              ? "Index all decks"
              : "Re-index changed decks"}
        </Button>
      ) : (
        <Button size="sm" onClick={() => window.location.assign(loginUrl)}>
          Log in to index all decks
        </Button>
      )}
    </div>
  );
}
