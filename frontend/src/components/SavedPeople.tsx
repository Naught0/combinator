import { Link } from "react-router";
import { faXmark } from "@fortawesome/free-solid-svg-icons";
import { useRemoveSavedUser, useSavedUsers } from "@/hooks/useSavedUsers";
import { Loading } from "@/Loading";
import type { SavedUser } from "@/services/savedUsers";
import { userPath } from "@/util/savedDecks";
import { Avatar } from "./Avatar";
import { Notice } from "./Notice";
import { ActionButton } from "./ui/action-button";
import { Button } from "./ui/button";

function PersonTile({ name }: SavedUser) {
  const remove = useRemoveSavedUser();
  return (
    <li className="group flex min-w-0 items-center rounded-xl border border-zinc-700 bg-zinc-800/80 pr-3 transition-colors hover:border-matisse-500">
      <Link
        to={userPath(name)}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-l-xl p-4 text-zinc-100 visited:text-zinc-100 hover:text-white hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300"
      >
        <Avatar url={null} name={name} className="h-11 w-11 shrink-0 text-lg" />
        <span className="flex min-w-0 flex-col">
          <span
            className="truncate font-serif text-lg font-bold leading-tight"
            title={name}
          >
            {name}
          </span>
          <span className="text-sm text-zinc-400">See their decks</span>
        </span>
      </Link>
      <ActionButton
        tone="danger"
        icon={faXmark}
        aria-label={`Remove ${name} from Saved`}
        title="Remove from Saved"
        loading={remove.isPending}
        onClick={() => remove.mutate(name)}
      />
    </li>
  );
}

/** The People half of Saved. */
export function SavedPeople() {
  const { data: users, isError, isRefetching, refetch } = useSavedUsers();
  if (!users)
    return isError ? (
      <Notice title="Couldn't load your people">
        <Button size="sm" disabled={isRefetching} onClick={() => refetch()}>
          Retry
        </Button>
      </Notice>
    ) : (
      <Loading size="lg" />
    );
  if (users.length === 0)
    return (
      <Notice title="No saved people yet">
        <p className="text-sm text-zinc-400 md:text-base">
          <Link to="/" className="text-zinc-200 underline underline-offset-2">
            Look up a Moxfield user
          </Link>{" "}
          and save them to get back to their decks here
        </p>
      </Notice>
    );
  return (
    <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
      {users.map((u) => (
        <PersonTile key={u.name} {...u} />
      ))}
    </ul>
  );
}
