import { memo } from "react";
import { FindableCardName } from "./CardImage";
import { cardPreviewProps } from "./cardPreview";
import StackableCard from "./StackableCard";

export const CardStack = memo(function CardStack({
  cards,
}: {
  cards: DeckCard[];
}) {
  return (
    <>
      <div
        data-preview-group
        className="flex w-full select-none flex-col items-center justify-center gap-3 md:hidden"
      >
        {cards.map((card, index) => (
          <StackableCard
            key={card.id}
            card={card}
            index={index}
            totalCards={cards.length}
          />
        ))}
      </div>
      <CardFan cards={cards} />
    </>
  );
});

// How much of each card shows beside the one that overlaps it
const VISIBLE = 0.55;
const MAX_TILT_DEG = 3;
const MAX_CARD_PX = 256;
const MAX_FAN_PX = 480;

/** The wide-screen layout: a tilted, overlapping row. More cards means smaller
 * ones rather than thinner slivers. */
function CardFan({ cards }: { cards: DeckCard[] }) {
  const last = cards.length - 1;
  // In card widths: the last card shows whole, the others only in part
  const span = 1 + Math.max(0, last) * VISIBLE;
  const width = 100 / span;

  return (
    <div
      data-preview-group
      className="mx-auto hidden w-full select-none md:flex"
      style={{ maxWidth: Math.min(MAX_CARD_PX * span, MAX_FAN_PX) }}
    >
      {cards.map((card, i) => (
        <div
          key={card.id}
          className="group relative z-10 shrink-0"
          style={{
            width: `${width}%`,
            marginLeft: i > 0 ? `${-width * (1 - VISIBLE)}%` : undefined,
            transform: last
              ? `rotate(${((2 * i) / last - 1) * MAX_TILT_DEG}deg)`
              : undefined,
          }}
          {...cardPreviewProps(card.name, card.image)}
        >
          <img
            className="w-full rounded-2xl border border-zinc-700 transition-colors group-hover:border-zinc-300"
            src={card.image}
            alt={card.name}
          />
          <FindableCardName name={card.name} />
        </div>
      ))}
    </div>
  );
}
