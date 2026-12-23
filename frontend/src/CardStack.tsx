import { memo } from "react";
import { FindableCardName } from "./CardImage";
import StackableCard from "./StackableCard";

export const CardStack = memo(function CardStack({
  cards,
}: {
  cards: DeckCard[];
}) {
  return (
    <>
      <div className="flex w-full select-none flex-col items-center justify-center gap-3 md:hidden">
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
const MAX_ZOOMED_PX = 336;

/** The wide-screen layout: a row where hovering any card zooms it. More cards
 * means smaller ones rather than thinner slivers, zoomed further to match. */
function CardFan({ cards }: { cards: DeckCard[] }) {
  const last = cards.length - 1;
  // In card widths: the last card shows whole, the others only in part
  const span = 1 + Math.max(0, last) * VISIBLE;
  const zoom = Math.min(2.4, 1.25 + Math.max(0, last - 1) * 0.33);
  const width = 100 / span;

  return (
    <div
      className="mx-auto hidden w-full select-none md:flex"
      style={{ maxWidth: (MAX_ZOOMED_PX / zoom) * span }}
    >
      {cards.map((card, i) => (
        // Lets the mouse through, except on the strip below. That way a zoomed
        // card never covers its neighbors' hover areas, and sliding across the
        // fan goes from card to card.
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
        >
          <div
            className="transition-transform group-hover:scale-[--zoom]"
            style={
              {
                "--zoom": zoom,
                // End cards zoom inward, so they stay inside the combo
                transformOrigin: `${last ? (i / last) * 100 : 50}% 50%`,
              } as React.CSSProperties
            }
          >
            <img
              className="w-full rounded-2xl border border-zinc-700"
              src={card.image}
              alt={card.name}
            />
            <FindableCardName name={card.name} />
          </div>
          <div
            className="pointer-events-auto absolute inset-y-0 left-0"
            style={{ width: i < last ? `${VISIBLE * 100}%` : "100%" }}
          />
        </div>
      ))}
    </div>
  );
}
