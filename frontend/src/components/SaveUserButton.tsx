import { faBookmark as faSaved } from "@fortawesome/free-solid-svg-icons";
import { faBookmark } from "@fortawesome/free-regular-svg-icons";
import { useMe } from "@/hooks/useMe";
import {
  useRemoveSavedUser,
  useSavedUsers,
  useSaveUser,
} from "@/hooks/useSavedUsers";
import { getLoginUrl } from "@/services/auth";
import { ActionButton } from "./ui/action-button";

/** Saves a Moxfield user, or takes them back out. SaveDeckButton for people. */
export function SaveUserButton({ name }: { name: string }) {
  const { data: me } = useMe();
  const { data: users } = useSavedUsers();
  const save = useSaveUser();
  const remove = useRemoveSavedUser();

  if (me === null)
    return (
      <ActionButton
        tone="save"
        icon={faBookmark}
        onClick={() => window.location.assign(getLoginUrl())}
      >
        Log in to save
      </ActionButton>
    );
  // Still finding out whether they're logged in, or have this person saved
  if (!me || !users) return null;

  // Moxfield usernames ignore case
  if (users.some((u) => u.name.toLowerCase() === name.toLowerCase()))
    return (
      <ActionButton
        tone="saved"
        icon={faSaved}
        aria-label={`Saved. Remove ${name} from Saved`}
        title="Remove from Saved"
        loading={remove.isPending}
        onClick={() => remove.mutate(name)}
      >
        Saved
      </ActionButton>
    );
  return (
    <ActionButton
      tone="save"
      icon={faBookmark}
      loading={save.isPending}
      onClick={() => save.mutate(name)}
    >
      Save user
    </ActionButton>
  );
}
