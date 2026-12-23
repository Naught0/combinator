import { useState } from "react";
import useOnclickOutside from "react-cool-onclickoutside";
import { useDebouncedCallback } from "use-debounce";
import { FindableCardName } from "./CardImage";

const getMarginTop = (index: number, totalCards: number) => {
  if (index === 0) return 0;
  return Math.max(-320, -((200 * (totalCards - 1)) / (totalCards / 3))); // anything > 2 cards hits the default value
};

/** One card of the phone layout: a column where each card tucks under the next,
 * and a tap raises it. */
export default function StackableCard({
  card,
  index,
  totalCards,
}: {
  card: DeckCard;
  index: number;
  totalCards: number;
}) {
  const [active, setActive] = useState(false);
  const debouncedSetActive = useDebouncedCallback(setActive, 50);
  const ref = useOnclickOutside(() => setActive(false));

  return (
    <div
      className={`relative w-64 transition-all ${active ? "z-20 scale-125" : "z-10"}`}
      style={{ marginTop: getMarginTop(index, totalCards) }}
      onTouchEnd={() => debouncedSetActive((a) => !a)}
      ref={ref}
    >
      <img
        className="w-full rounded-2xl border border-zinc-700"
        src={card.image}
        alt={card.name}
      />
      <FindableCardName name={card.name} />
    </div>
  );
}
