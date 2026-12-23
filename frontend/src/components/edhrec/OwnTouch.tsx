import { useMemo } from "react";
import { HoverableCard } from "@/HoverableCard";
import type { PlayedCard } from "@/services/edhrec";
import { cardKey } from "@/util/commander";
import { Panel } from "./Panel";

const SHOWN = 8;

function CardLine({
  title,
  about,
  cards,
}: {
  title: string;
  about: string;
  cards: DeckCard[];
}) {
  if (cards.length === 0) return null;
  const more = cards.length - SHOWN;
  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-sm font-semibold text-zinc-50">{title}</h3>
      <p className="text-xs text-zinc-400">{about}</p>
      <p className="text-sm leading-6">
        {cards.slice(0, SHOWN).map((card, i) => (
          <span key={card.name}>
            {i > 0 && ", "}
            <HoverableCard
              cardName={card.name}
              image={card.image}
              className="inline"
            />
          </span>
        ))}
        {more > 0 && <span className="text-zinc-400"> and {more} more</span>}
      </p>
    </div>
  );
}

/** The cards other decks with this commander rarely run, split by whether the
 * deck's combos explain them. */
export function OwnTouch({
  cards,
  played,
  involved,
  commanders,
}: {
  cards: DeckCard[];
  played: PlayedCard[];
  /** Keys of cards in a combo the deck has or is one card short of */
  involved: Set<string>;
  commanders: string[];
}) {
  const { spells, unusual } = useMemo(() => {
    const usual = new Set(played.map((c) => cardKey(c.name)));
    const leaders = new Set(commanders.map(cardKey));
    const spells = cards.filter(
      (c) =>
        !/\bLand\b/.test(c.type.split("//")[0]) &&
        !leaders.has(cardKey(c.name)),
    );
    return {
      spells,
      unusual: spells.filter((c) => !usual.has(cardKey(c.name))),
    };
  }, [cards, played, commanders]);
  const inCombos = unusual.filter((c) => involved.has(cardKey(c.name)));
  const others = unusual.filter((c) => !involved.has(cardKey(c.name)));

  return (
    <Panel title="Your own touch">
      <p className="text-sm text-zinc-300">
        <b className="text-zinc-50">{unusual.length}</b> of your {spells.length}{" "}
        different nonland cards aren&apos;t usual for this commander
      </p>
      <CardLine
        title="Here for the combos"
        about="Unusual picks that are in a combo, or one card from it"
        cards={inCombos}
      />
      <CardLine
        title="Secret tech, or a cut?"
        about="Unusual picks with no combo behind them"
        cards={others}
      />
    </Panel>
  );
}
