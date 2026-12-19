import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import dayjs from "dayjs";
import { toast } from "sonner";
import { Avatar } from "../components/Avatar";
import { HistoryList } from "../components/HistoryList";
import { Button } from "../components/ui/button";
import { useMe } from "../hooks/useMe";
import { deleteAccount } from "../services/auth";
import { queryKeys } from "../services/queryKeys";

export function Account() {
  const { data: me, isLoading, isError, refetch } = useMe();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!isLoading && !isError && !me) navigate("/", { replace: true });
  }, [isLoading, isError, me, navigate]);

  const removeAccount = useMutation({
    mutationFn: () => deleteAccount(queryClient),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: queryKeys.history });
      navigate("/");
    },
    onError: () => toast.error("Could not delete account"),
  });

  if (isError)
    return (
      <div className="flex flex-col items-center gap-3">
        <p>Couldn&apos;t load your account.</p>
        <Button size="sm" onClick={() => refetch()}>
          Retry
        </Button>
      </div>
    );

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

      <HistoryList
        title="Deck history"
        kind="deck"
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
      <HistoryList
        title="Moxfield users searched"
        kind="user"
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
      <HistoryList
        title="Deck URLs pasted"
        kind="url"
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
