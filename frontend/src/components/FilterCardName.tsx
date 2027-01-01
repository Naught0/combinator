import { useContext } from "react";
import { HoverableCard } from "@/HoverableCard";
import { cardPreviewProps, hideCardPreview } from "@/cardPreview";
import { CardFilterContext } from "@/hooks/useCardFilter";
import { cn } from "@/lib/utils";

/** A deck card's name on a combo. Clicking it filters the combos by that card,
 * where they can be; hovering it previews the card if `hoverable`. */
export function FilterCardName({
  card,
  hoverable = true,
  className,
}: {
  card: DeckCard;
  hoverable?: boolean;
  className?: string;
}) {
  const filter = useContext(CardFilterContext);
  if (!filter)
    return hoverable ? (
      <HoverableCard
        cardName={card.name}
        image={card.image}
        className={className}
      />
    ) : (
      <p className={className}>{card.name}</p>
    );
  const picked = filter.picked.includes(card.name);
  return (
    <button
      type="button"
      aria-pressed={picked}
      title={picked ? "Stop filtering by this card" : "Filter by this card"}
      className={cn(
        "min-w-0 text-left decoration-dashed underline-offset-4 hover:underline",
        hoverable && "text-hit-pink-100 underline",
        className,
        picked && "text-matisse-300 hover:text-matisse-200",
      )}
      {...(hoverable && cardPreviewProps(card.name, card.image))}
      onClick={() => {
        hideCardPreview();
        filter.toggle(card.name);
      }}
    >
      {card.name}
    </button>
  );
}
