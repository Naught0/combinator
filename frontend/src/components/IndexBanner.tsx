import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { toast } from "sonner";
import { useMe } from "@/hooks/useMe";
import { getIndexStatus, startIndex } from "@/services";
import { loginUrl } from "@/services/auth";
import { Button } from "./ui/button";

const POLL_MS = 3000;

export function IndexBanner({
  userName,
  considered,
  totalAvailable,
}: {
  userName: string;
  considered: number;
  totalAvailable: number;
}) {
  const { data: me } = useMe();
  const queryClient = useQueryClient();
  const key = ["moxfield-index", userName.toLowerCase()];
  const { data: status } = useQuery({
    queryKey: key,
    queryFn: () => getIndexStatus(userName),
    refetchInterval: (q) => (q.state.data?.status === "running" ? POLL_MS : false),
    staleTime: 0,
  });
  const start = useMutation({
    mutationFn: () => startIndex(userName),
    onSuccess: (data) => queryClient.setQueryData(key, data),
    onError: (e: AxiosError<{ detail?: { locked_until?: number } | string }>) => {
      const detail = e.response?.data?.detail;
      if (e.response?.status === 409 && typeof detail === "object") {
        queryClient.invalidateQueries({ queryKey: key });
      }
      toast.error("Couldn't start indexing");
    },
  });

  const running = status?.status === "running";
  const finished = status?.status === "done";
  useEffect(() => {
    if (finished) {
      queryClient.invalidateQueries({ queryKey: ["moxfield-decks"] });
    }
  }, [finished, queryClient]);

  if (!status?.enabled) return null;

  const lockedUntil = status.locked_until
    ? new Date(status.locked_until * 1000).toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit",
      })
    : null;

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-zinc-700 bg-zinc-800/80 p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-col gap-0.5">
        <p>
          Sorting only considers {considered} of {totalAvailable} decks.
        </p>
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
          {running ? "Indexing…" : "Index all decks"}
        </Button>
      ) : (
        <Button size="sm" onClick={() => window.location.assign(loginUrl)}>
          Log in to index all decks
        </Button>
      )}
    </div>
  );
}
