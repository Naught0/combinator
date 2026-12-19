import { useEffect, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import { toast } from "sonner";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faSpinner } from "@fortawesome/free-solid-svg-icons";
import { useMe } from "@/hooks/useMe";
import { getMyIndex } from "@/services";
import { queryKeys } from "@/services/queryKeys";

const POLL_MS = 3000;

/** Sticky strip shown while one of the user's Moxfield scans is running. */
export function ScanProgressBar() {
  const { data: me } = useMe();
  const queryClient = useQueryClient();
  const { data: job } = useQuery({
    queryKey: queryKeys.myIndex,
    queryFn: getMyIndex,
    enabled: !!me,
    staleTime: 0,
    retry: false,
    refetchInterval: (q) => (q.state.data?.running ? POLL_MS : false),
  });

  const wasRunning = useRef(false);
  const lastUser = useRef<string | undefined>(undefined);
  if (job?.user_name) lastUser.current = job.user_name;
  useEffect(() => {
    const userName = lastUser.current;
    if (wasRunning.current && !job?.running && userName) {
      toast.success(`Finished scanning ${userName}'s decks`);
      queryClient.invalidateQueries({
        queryKey: queryKeys.moxfieldIndex(userName),
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.moxfieldDecks });
    }
    wasRunning.current = !!job?.running;
  }, [job?.running, queryClient]);

  if (!me || !job?.running || !job.user_name) return null;

  const total = job.total ?? 0;
  const done = job.done ?? 0;
  const percent =
    total > 0 ? Math.min(100, Math.floor((done / total) * 100)) : 0;

  return (
    <div
      role="status"
      aria-live="polite"
      className="sticky top-0 z-50 w-full border-b border-zinc-700 bg-zinc-800/95 px-4 py-2 text-sm backdrop-blur"
    >
      <div className="mx-auto flex max-w-screen-xl flex-col gap-1.5">
        <div className="flex items-center gap-2">
          <FontAwesomeIcon icon={faSpinner} spin className="text-zinc-300" />
          <span>
            Scanning and analyzing{" "}
            <Link
              to={`/user/moxfield/${encodeURIComponent(job.user_name)}`}
              className="underline hover:text-white"
            >
              {job.user_name}
            </Link>
            's Moxfield decks
          </span>
          <span className="ml-auto tabular-nums text-zinc-400">
            {total > 0 ? `${percent}% (${done}/${total})` : "Starting…"}
          </span>
        </div>
        <div
          className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-700"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
        >
          <div
            className="h-full rounded-full bg-matisse-500 transition-[width] duration-500"
            style={{ width: `${total > 0 ? percent : 5}%` }}
          />
        </div>
      </div>
    </div>
  );
}
