import { useState } from "react";
import { HoverableCard } from "@/HoverableCard";
import type { DeckInsights } from "@/services/edhrec";
import { cardKey } from "@/util/commander";
import { cn } from "@/lib/utils";
import { Panel } from "./Panel";

const SHOWN = 6;
const MAX_SALT = 4;

const verdict = (count: number) =>
  count === 0
    ? "Sweet as pie"
    : count < 4
      ? "A light seasoning"
      : count < 9
        ? "Properly salty"
        : "The Dead Sea";

export function SaltPanel({
  salt,
  cards,
  loading,
}: {
  salt: DeckInsights["salt"];
  cards: DeckCard[];
  loading: boolean;
}) {
  const [showAll, setShowAll] = useState(false);
  const count = salt.cards.length;
  const images = new Map(cards.map((c) => [cardKey(c.name), c.image]));
  if (salt.ranked === 0)
    return (
      <Panel title="Salt">
        <p className="text-sm text-zinc-400">
          {loading ? "Fetching salt scores…" : "Salt scores aren't available"}
        </p>
      </Panel>
    );

  return (
    <Panel title="Salt" aside={verdict(count)}>
      <p className="text-sm text-zinc-300">
        <b className="text-zinc-50">{count}</b> of your cards{" "}
        {count === 1 ? "is" : "are"} among the {salt.ranked} players hate facing
        most
      </p>
      {count > 0 && (
        <ul className="flex list-none flex-col gap-2.5">
          {salt.cards.slice(0, showAll ? undefined : SHOWN).map((card) => (
            <li key={card.name} className="flex flex-col gap-1">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <HoverableCard
                  cardName={card.name}
                  image={images.get(cardKey(card.name))}
                  className="block min-w-0 truncate"
                />
                <span className="shrink-0 tabular-nums text-zinc-400">
                  {card.salt.toFixed(2)}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-zinc-800">
                <div
                  className={cn(
                    "h-full rounded-full",
                    card.salt >= 2 ? "bg-rose-500" : "bg-hit-pink-300",
                  )}
                  style={{ width: `${(card.salt / MAX_SALT) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      {count > SHOWN && (
        <button
          type="button"
          className="w-fit text-sm font-semibold text-zinc-400 hover:text-zinc-100"
          onClick={() => setShowAll(!showAll)}
        >
          {showAll ? "Show fewer" : `Show ${count - SHOWN} more`}
        </button>
      )}
    </Panel>
  );
}
