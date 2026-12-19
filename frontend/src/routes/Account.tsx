import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import dayjs from "dayjs";
import relativeTime from "dayjs/plugin/relativeTime";
import { toast } from "sonner";
import { Avatar } from "../components/AccountMenu";
import { Button } from "../components/ui/button";
import { useMe } from "../hooks/useMe";
import { deleteAccount } from "../services/auth";
import {
  deleteHistory,
  getHistory,
  type HistoryEntry,
  type HistoryKind,
} from "../services/history";

dayjs.extend(relativeTime);

function HistorySection({
  title,
  kind,
  entries,
  empty,
  render,
}: {
  title: string;
  kind: HistoryKind;
  entries: HistoryEntry[];
  empty: string;
  render: (e: HistoryEntry) => React.ReactNode;
}) {
  const queryClient = useQueryClient();
  const mutation = useMutation({
    mutationFn: (value?: string) => deleteHistory(kind, value),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["history"] }),
    onError: () => toast.error("Could not update history"),
  });

  return (
    <section className="rounded-lg border border-zinc-700 bg-zinc-800 p-5">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-semibold">{title}</h2>
        {entries.length > 0 && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => mutation.mutate(undefined)}
          >
            Clear
          </Button>
        )}
      </div>
      {entries.length === 0 ? (
        <p className="text-sm text-zinc-400">{empty}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-zinc-700">
          {entries.map((e) => (
            <li key={e.value} className="flex items-center gap-3 py-2">
              <div className="min-w-0 flex-grow">{render(e)}</div>
              <span className="shrink-0 text-xs text-zinc-400">
                {dayjs(e.visited_at).fromNow()}
              </span>
              <button
                aria-label={`Remove ${e.title ?? e.value}`}
                className="shrink-0 rounded px-2 text-zinc-400 hover:bg-zinc-700 hover:text-white"
                onClick={() => mutation.mutate(e.value)}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function Account() {
  const { data: me, isLoading } = useMe();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!isLoading && !me) navigate("/", { replace: true });
  }, [isLoading, me, navigate]);

  const { data: history = [] } = useQuery({
    queryKey: ["history"],
    queryFn: () => getHistory(),
    enabled: !!me,
  });

  const removeAccount = useMutation({
    mutationFn: () => deleteAccount(queryClient),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: ["history"] });
      navigate("/");
    },
    onError: () => toast.error("Could not delete account"),
  });

  if (!me) return null;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <section className="flex items-center gap-4 rounded-lg border border-zinc-700 bg-zinc-800 p-5">
        <Avatar
          url={me.avatar_url}
          name={me.username}
          className="h-16 w-16 text-2xl"
        />
        <div>
          <h1 className="text-2xl font-semibold">{me.username}</h1>
          <p className="text-sm text-zinc-400">
            Member since {dayjs(me.created_at).format("MMMM D, YYYY")}
          </p>
        </div>
      </section>

      <HistorySection
        title="Deck history"
        kind="deck"
        entries={history.filter((e) => e.kind === "deck")}
        empty="No decks viewed yet."
        render={(e) => (
          <Link
            to={`/deck/${e.value}`}
            className="block truncate text-zinc-100 hover:text-white hover:underline"
          >
            {e.title || e.value}
          </Link>
        )}
      />
      <HistorySection
        title="Moxfield users searched"
        kind="user"
        entries={history.filter((e) => e.kind === "user")}
        empty="No searches yet."
        render={(e) => (
          <Link
            to={`/user/moxfield/${encodeURIComponent(e.value)}`}
            className="block truncate text-zinc-100 hover:text-white hover:underline"
          >
            {e.value}
          </Link>
        )}
      />
      <HistorySection
        title="Deck URLs pasted"
        kind="url"
        entries={history.filter((e) => e.kind === "url")}
        empty="No pasted URLs yet."
        render={(e) => <span className="block truncate">{e.value}</span>}
      />

      <section className="rounded-lg border border-red-500/40 bg-zinc-800 p-5">
        <h2 className="text-lg font-semibold text-red-400">Danger zone</h2>
        <p className="mb-4 mt-1 text-sm text-zinc-400">
          Deleting your account is permanent. You will not be able to log in
          again.
        </p>
        {confirming ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm">Are you sure?</span>
            <Button
              variant="destructive"
              size="sm"
              disabled={removeAccount.isPending}
              onClick={() => removeAccount.mutate()}
            >
              Yes, delete my account
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfirming(false)}
            >
              Cancel
            </Button>
          </div>
        ) : (
          <Button
            variant="destructive"
            size="sm"
            onClick={() => setConfirming(true)}
          >
            Delete account
          </Button>
        )}
      </section>
    </div>
  );
}
