import { useId, useMemo, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faClockRotateLeft, faXmark } from "@fortawesome/free-solid-svg-icons";
import { Input, type InputProps } from "./components/ui/input";
import { cn } from "./lib/utils";

type HistoryInputProps = Omit<InputProps, "value" | "onChange"> & {
  value: string;
  onValueChange: (value: string) => void;
  history: string[];
  onRemove: (entry: string) => void;
  onClear: () => void;
  /** Image shown at the left of the input */
  icon?: string;
};

export function HistoryInput({
  value,
  onValueChange,
  history,
  onRemove,
  onClear,
  icon,
  className,
  ...inputProps
}: HistoryInputProps) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const options = useMemo(() => {
    const q = value.trim().toLowerCase();
    return history.filter(
      (h) => h.toLowerCase() !== q && h.toLowerCase().includes(q),
    );
  }, [history, value]);
  const visible = open && options.length > 0;

  const select = (entry: string) => {
    onValueChange(entry);
    setOpen(false);
    setActive(-1);
  };

  return (
    <div
      className="relative"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <div className="relative">
        {icon && (
          <img
            src={icon}
            alt=""
            className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 select-none rounded-sm"
          />
        )}
        <Input
          type="search"
          enterKeyHint="search"
          {...inputProps}
          className={cn(
            "[&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden",
            icon && "pl-10",
            className,
          )}
          role="combobox"
          aria-expanded={visible}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={
            active >= 0 ? `${listId}-${active}` : undefined
          }
          value={value}
          onChange={(e) => {
            onValueChange(e.target.value);
            setOpen(true);
            setActive(-1);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "Escape") return setOpen(false);
            if (!visible) {
              if (e.key === "ArrowDown") setOpen(true);
              return;
            }
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => (a + 1) % options.length);
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => (a <= 0 ? options.length - 1 : a - 1));
            } else if (e.key === "Enter" && active >= 0) {
              e.preventDefault();
              select(options[active]);
            }
          }}
        />
      </div>
      {visible && (
        <div className="absolute left-0 right-0 top-full z-40 mt-2 overflow-hidden rounded-xl border border-zinc-700 bg-zinc-950 shadow-xl shadow-black/50">
          <ul
            id={listId}
            role="listbox"
            className="max-h-64 overflow-y-auto py-1"
          >
            {options.map((option, idx) => (
              <li
                key={option}
                id={`${listId}-${idx}`}
                role="option"
                aria-selected={idx === active}
                className={cn(
                  "group flex cursor-pointer items-center gap-3 px-3 py-2 text-sm sm:text-base",
                  idx === active ? "bg-zinc-800" : "hover:bg-zinc-800/70",
                )}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => select(option)}
              >
                <FontAwesomeIcon
                  icon={faClockRotateLeft}
                  className="shrink-0 text-zinc-500"
                />
                <span className="min-w-0 flex-1 truncate">{option}</span>
                <button
                  type="button"
                  aria-label={`Remove ${option} from history`}
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-700 hover:text-zinc-100"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemove(option);
                    setActive(-1);
                  }}
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </li>
            ))}
          </ul>
          <div className="flex justify-end border-t border-zinc-800 px-3 py-1.5">
            <button
              type="button"
              className="text-xs text-zinc-500 underline underline-offset-2 hover:text-zinc-300"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onClear();
                setOpen(false);
              }}
            >
              clear all
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
