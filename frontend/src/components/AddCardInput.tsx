import { useId, useState, type KeyboardEvent } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useDebounce } from "use-debounce";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faPlus } from "@fortawesome/free-solid-svg-icons";
import { autocompleteCardNames } from "@/services/scryfall";
import { cn } from "@/lib/utils";
import { Input } from "./ui/input";

const MIN_LENGTH = 2;
const MAX_SHOWN = 8;

/** Type part of a card's name and pick it from the matches. */
export function AddCardInput({ onAdd }: { onAdd: (cardName: string) => void }) {
  const [text, setText] = useState("");
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const [query] = useDebounce(text.trim(), 200);
  const listId = useId();
  const { data } = useQuery({
    queryKey: ["card-autocomplete", query.toLowerCase()],
    queryFn: () => autocompleteCardNames(query),
    enabled: query.length >= MIN_LENGTH,
    placeholderData: keepPreviousData,
    staleTime: Infinity,
  });
  const matches =
    text.trim().length >= MIN_LENGTH ? (data ?? []).slice(0, MAX_SHOWN) : [];
  const shown = open && matches.length > 0;

  const add = (name: string) => {
    onAdd(name);
    setText("");
    setActive(0);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") setOpen(false);
    if (!shown) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((active + step + matches.length) % matches.length);
    }
    // Matches for what was typed a moment ago aren't safe to pick blind
    if (e.key === "Enter" && query === text.trim()) {
      e.preventDefault();
      add(matches[active] ?? matches[0]);
    }
  };

  return (
    <div className="relative w-full">
      <FontAwesomeIcon
        icon={faPlus}
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500"
      />
      <Input
        className="pl-9"
        role="combobox"
        aria-label="Add a card"
        aria-expanded={shown}
        aria-controls={listId}
        aria-activedescendant={shown ? `${listId}-${active}` : undefined}
        placeholder="Add a card"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
      />
      {shown && (
        <ul
          id={listId}
          role="listbox"
          className="absolute inset-x-0 top-full z-40 mt-1 overflow-hidden rounded-xl border border-zinc-700 bg-zinc-950 py-1 shadow-xl shadow-black/50"
        >
          {matches.map((name, i) => (
            <li
              key={name}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              className={cn(
                "cursor-pointer truncate px-4 py-2 text-sm text-zinc-200",
                i === active && "bg-matisse-600/40 text-white",
              )}
              onMouseEnter={() => setActive(i)}
              // keeps focus in the input, ready for the next card
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => add(name)}
            >
              {name}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
