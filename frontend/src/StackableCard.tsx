import { useState } from "react";
import useOnclickOutside from "react-cool-onclickoutside";
import { useDebouncedCallback } from "use-debounce";
import { FindableCardName } from "./CardImage";

const BASE_MARGIN = 150;

const getMarginRight = (index: number, totalCards: number) => {
  if (index + 1 >= totalCards) return 0;
  return Math.min(
    -BASE_MARGIN,
    -((BASE_MARGIN * (totalCards - 1)) / (totalCards / 1.9)),
  );
};

const getMarginTop = (index: number, totalCards: number) => {
  if (index === 0) return 0;
  return Math.max(-320, -((200 * (totalCards - 1)) / (totalCards / 3))); // anything > 2 cards hits the default value
};

function getTiltAngle(index: number, totalCards: number): number {
  // thanks ai for some math
  if (totalCards < 2) return 0;
  const centerIndex = (totalCards - 1) / 2;
  const offsetFromCenter = index - centerIndex;
  const maxTiltAngle = 3;
  // "quadratic function" apparently
  const tiltAngle = (offsetFromCenter * maxTiltAngle) / centerIndex;

  return tiltAngle;
}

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
      className="contents"
      onTouchEnd={() => debouncedSetActive((a) => !a)}
      ref={ref}
    >
      <div className="hidden md:contents">
        <div
          className={`relative w-full max-w-56 hover:z-30 hover:!scale-125 ${active ? "z-20" : "z-10"} transition-transform`}
          style={{
            marginRight: getMarginRight(index, totalCards),
            transform: `rotate(${getTiltAngle(index, totalCards)}deg)`,
          }}
        >
          <img
            className="w-full rounded-2xl border border-zinc-700"
            src={card.image}
            alt={card.name}
          />
          <FindableCardName name={card.name} />
        </div>
      </div>
      <div className="contents md:hidden">
        <div
          className={`relative w-64 transition-all ${active ? "z-20 scale-125" : "z-10"}`}
          style={{
            marginTop: getMarginTop(index, totalCards),
          }}
        >
          <img
            className="w-full rounded-2xl border border-zinc-700"
            src={card.image}
            alt={card.name}
          />
          <FindableCardName name={card.name} />
        </div>
      </div>
    </div>
  );
}
