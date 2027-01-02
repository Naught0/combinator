import { FindableCardName } from "./CardImage";
import { cardPreviewProps } from "./cardPreview";

const getMarginTop = (index: number, totalCards: number) => {
  if (index === 0) return 0;
  return Math.max(-320, -((200 * (totalCards - 1)) / (totalCards / 3))); // anything > 2 cards hits the default value
};

/** One card of the phone layout: a column where each card tucks under the next,
 * and a tap opens it full screen. */
export default function StackableCard({
  card,
  index,
  totalCards,
}: {
  card: DeckCard;
  index: number;
  totalCards: number;
}) {
  return (
    <div
      className="relative z-10 w-64"
      style={{ marginTop: getMarginTop(index, totalCards) }}
      {...cardPreviewProps(card.name, card.image)}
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
