import { useEffect, useState } from "react";
import {
  faAlignLeft,
  faCheck,
  faCircleNotch,
  faTrash,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { Dropdown } from "@/Dropdown";
import type { DeckEditor } from "@/hooks/useDeckEditor";
import type { DeckChange, SavedDeck } from "@/services/savedDecks";
import { savedDeckFormats } from "@/util/savedDecks";
import { AddCardInput } from "./AddCardInput";
import { ActionButton } from "./ui/action-button";
import { SelectItem } from "./ui/select";

const NO_FORMAT = "none";

/** Takes the deck header's place in edit mode. Every change saves itself. */
export function DeckEditPanel({
  deck,
  editor,
  onDetails,
  onEditText,
  onDelete,
  onDone,
}: {
  deck: SavedDeck;
  editor: DeckEditor;
  onDetails: (details: Pick<DeckChange, "name" | "format">) => void;
  onEditText: () => void;
  onDelete: () => void;
  onDone: () => void;
}) {
  const [name, setName] = useState(deck.name);
  // it can also be renamed in the text editor
  useEffect(() => setName(deck.name), [deck.name]);
  const saveName = () => {
    const trimmed = name.trim();
    if (!trimmed) setName(deck.name);
    else if (trimmed !== deck.name) onDetails({ name: trimmed });
  };

  return (
    <section
      aria-label="Edit deck"
      className="flex flex-col gap-4 rounded-2xl border border-matisse-600/60 bg-zinc-800/80 p-4 shadow-xl shadow-black/30 ring-1 ring-inset ring-white/5 sm:p-5"
    >
      <div className="flex items-start gap-3">
        <input
          aria-label="Deck name"
          maxLength={200}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={saveName}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
          }}
          className="min-w-0 flex-1 border-0 border-b border-dashed border-zinc-600 bg-transparent pb-1 font-serif text-2xl font-black text-zinc-100 focus:border-solid focus:border-matisse-400 focus:outline-none md:text-4xl"
        />
        <ActionButton tone="primary" icon={faCheck} onClick={onDone}>
          Done
        </ActionButton>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <AddCardInput
            onAdd={(card) =>
              editor.setQuantity(card, editor.quantity(card) + 1)
            }
          />
        </div>
        <Dropdown
          aria-label="Format"
          className="w-full max-w-none sm:w-52"
          value={deck.format ?? NO_FORMAT}
          onChange={(v) => onDetails({ format: v === NO_FORMAT ? null : v })}
        >
          <SelectItem value={NO_FORMAT}>No format</SelectItem>
          {savedDeckFormats.map((f) => (
            <SelectItem key={f.value} value={f.value}>
              {f.display}
            </SelectItem>
          ))}
        </Dropdown>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <ActionButton icon={faAlignLeft} onClick={onEditText}>
          Edit as text
        </ActionButton>
        <ActionButton tone="danger" icon={faTrash} onClick={onDelete}>
          Delete deck
        </ActionButton>
        <span role="status" className="ml-auto text-xs text-zinc-400">
          {editor.saving ? (
            <>
              <FontAwesomeIcon icon={faCircleNotch} spin /> Saving
            </>
          ) : (
            "Changes save as you go"
          )}
        </span>
      </div>
    </section>
  );
}
