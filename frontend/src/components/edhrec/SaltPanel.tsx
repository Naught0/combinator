import { useState } from "react";
import type { DeckInsights } from "@/services/edhrec";
import { cardKey } from "@/util/commander";
import { CardMeter } from "./CardMeter";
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
  const scored = Object.keys(salt.scores).length;
  if (scored === 0)
    return (
      <Panel title="Your deck's salt">
        <p className="text-sm text-zinc-400">
          {loading ? "Fetching salt scores…" : "Salt scores aren't available"}
        </p>
      </Panel>
    );

  return (
    <Panel title="Your deck's salt" aside={verdict(count)}>
      <p className="text-sm text-zinc-300">
        <b className="text-zinc-50">{count}</b> of your cards{" "}
        {count === 1 ? "is" : "are"} among the {scored} players hate facing most
      </p>
      {count > 0 && (
        <ul className="flex list-none flex-col gap-2.5">
          {salt.cards.slice(0, showAll ? undefined : SHOWN).map((card) => (
            <CardMeter
              key={card.name}
              name={card.name}
              image={images.get(cardKey(card.name))}
              value={card.salt.toFixed(2)}
              part={card.salt / MAX_SALT}
              barClassName={card.salt >= 2 ? "bg-rose-500" : "bg-hit-pink-300"}
            />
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
