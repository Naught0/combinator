import { useMemo, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faPlus, faXmark } from "@fortawesome/free-solid-svg-icons";
import { cardPreviewProps, hideCardPreview } from "@/cardPreview";
import { getComboInsights } from "@/util/comboInsights";
import { cardKey } from "@/util/commander";

const SHOWN = 8;

/** The cards combos are filtered by, as removable chips, then the deck's other
 * cards in those combos, to narrow them down further. */
export function CardFilterChips({
  picked,
  toggle,
  clear,
  combos,
  cards,
}: {
  picked: string[];
  toggle: (name: string) => void;
  clear: () => void;
  /** The combos left after filtering */
  combos: AlmostIncluded[];
  cards: DeckCard[];
}) {
  const [showAll, setShowAll] = useState(false);
  const partners = useMemo(
    () =>
      picked.length
        ? getComboInsights(cards, combos, []).pieces.filter(
            (p) => !picked.includes(p.name),
          )
        : [],
    [cards, combos, picked],
  );
  if (!picked.length) return null;
  const imageOf = (name: string) =>
    cards.find((c) => cardKey(c.name) === cardKey(name))?.image;
  const shown = showAll ? partners : partners.slice(0, SHOWN);

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-zinc-400" role="status">
          {combos.length} {combos.length === 1 ? "combo" : "combos"} with
        </span>
        {picked.map((name) => (
          <span
            key={name}
            className="inline-flex min-w-0 max-w-full items-center rounded-full border border-matisse-500 bg-matisse-600/30 text-sm font-semibold text-matisse-100"
          >
            {/* The name previews the card, so a tap still can once the
                name on the combo filters instead */}
            <button
              type="button"
              className="min-w-0 truncate py-1 pl-3"
              {...cardPreviewProps(name, imageOf(name))}
            >
              {name}
            </button>
            <button
              type="button"
              aria-label={`Stop filtering by ${name}`}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-matisse-200 hover:text-white"
              onClick={() => toggle(name)}
            >
              <FontAwesomeIcon icon={faXmark} />
            </button>
          </span>
        ))}
        {picked.length > 1 && (
          <button
            type="button"
            className="px-1 py-1 text-sm text-zinc-400 underline underline-offset-4 hover:text-zinc-100"
            onClick={clear}
          >
            Clear
          </button>
        )}
      </div>
      {partners.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-0.5 text-xs text-zinc-400">Narrow to</span>
          {shown.map(({ name, combos }) => (
            <button
              key={name}
              type="button"
              aria-label={`${name}: ${combos.length} ${combos.length === 1 ? "combo" : "combos"}`}
              className="inline-flex min-h-7 min-w-0 max-w-full items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-900 px-2.5 text-xs text-zinc-200 transition-colors hover:border-matisse-500 hover:text-white"
              {...cardPreviewProps(name, imageOf(name))}
              onClick={() => {
                hideCardPreview();
                toggle(name);
              }}
            >
              <FontAwesomeIcon
                icon={faPlus}
                className="text-[10px] text-zinc-500"
              />
              <span className="truncate">{name}</span>
              <span className="tabular-nums text-zinc-400">
                {combos.length}
              </span>
            </button>
          ))}
          {partners.length > SHOWN && (
            <button
              type="button"
              className="min-h-7 px-1.5 text-xs text-zinc-400 underline underline-offset-4 hover:text-zinc-100"
              onClick={() => setShowAll(!showAll)}
            >
              {showAll ? "Show fewer" : `${partners.length - SHOWN} more`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
