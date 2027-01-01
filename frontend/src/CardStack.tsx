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
 * ones rather than thinner slivers. The hovered one comes to the front. */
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
        // Lets the mouse through, except on the strip below. That way the card
        // in front never covers its neighbors' hover areas, and sliding across
        // the fan goes from card to card.
        <div
          key={card.id}
          className="group pointer-events-none relative z-10 shrink-0 hover:z-30"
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
          <div
            className="pointer-events-auto absolute inset-y-0 left-0"
            style={{ width: i < last ? `${VISIBLE * 100}%` : "100%" }}
          />
        </div>
      ))}
    </div>
  );
}
