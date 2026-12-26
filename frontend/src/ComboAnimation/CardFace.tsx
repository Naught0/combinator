import { cn } from "@/lib/utils";
import type { BoardCard } from "./frames";
import { Words } from "./words";

/** The card's image, or a plain card for tokens and stand-ins without one */
export function CardFace({
  card,
  isFaceDown,
  isCovered,
}: {
  card: BoardCard;
  isFaceDown?: boolean;
  /** Deep in a pile, where a shadow costs time to draw and can't be seen */
  isCovered?: boolean;
}) {
  const className =
    "aspect-[5/7] w-full overflow-hidden rounded-[5.5%/4%] shadow-md shadow-black/50";
  if (isFaceDown) {
    return (
      <div
        className={cn(
          className,
          "border-2 border-matisse-700 bg-matisse-900 p-1",
          isCovered && "shadow-none",
        )}
      >
        <div className="h-full rounded-[50%] border-2 border-matisse-600" />
      </div>
    );
  }
  if (card.image) {
    return <img src={card.image} alt={card.name} className={className} />;
  }
  return (
    <div
      className={cn(
        className,
        "flex flex-col justify-between border-2 p-1 text-[11px] leading-tight",
        card.text
          ? "border-dashed border-zinc-300 bg-zinc-700"
          : "border-black bg-zinc-300 text-zinc-900",
      )}
    >
      <strong>{card.name}</strong>
      {card.text && (
        <span className="rounded bg-zinc-100 p-1 text-center font-semibold text-zinc-900">
          <Words>{card.text}</Words>
        </span>
      )}
      <small className="text-[9px]">{card.type}</small>
    </div>
  );
}
