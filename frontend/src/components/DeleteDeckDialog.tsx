import {
  faBookmark,
  faTrash,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { useDeleteDeck } from "@/hooks/useSavedDecks";
import type { SavedDeckSummary } from "@/services/savedDecks";
import { Dialog } from "./Dialog";
import { ActionButton } from "./ui/action-button";

/** Asks before deleting; closed while there is no deck. */
export function DeleteDeckDialog({
  deck,
  onClose,
  onDeleted,
}: {
  deck: SavedDeckSummary | null;
  onClose: () => void;
  onDeleted?: () => void;
}) {
  const remove = useDeleteDeck();
  const pasted = deck?.source === "paste";
  return (
    <Dialog
      open={!!deck}
      onClose={onClose}
      title={pasted ? "Delete deck?" : "Remove from My Decks?"}
    >
      {deck && (
        <>
          <p className="break-words text-zinc-300">
            {deck.name}
            {pasted && (
              <span className="mt-1 block text-sm text-zinc-400">
                Its card list will be gone for good.
              </span>
            )}
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <ActionButton icon={faXmark} onClick={onClose}>
              Cancel
            </ActionButton>
            <ActionButton
              tone="danger"
              className="border-rose-400/40 bg-rose-500/10 text-rose-300 hover:bg-rose-600 hover:text-white"
              icon={pasted ? faTrash : faBookmark}
              loading={remove.isPending}
              onClick={() =>
                remove.mutate(deck.id, {
                  onSuccess: onDeleted,
                  onSettled: onClose,
                })
              }
            >
              {pasted ? "Delete deck" : "Remove"}
            </ActionButton>
          </div>
        </>
      )}
    </Dialog>
  );
}
