import { cn } from "./lib/utils";
import { cardPreviewProps } from "./cardPreview";

export const HoverableCard = ({
  cardName,
  image,
  className,
}: {
  cardName: string;
  className?: string;
  image?: string;
}) => (
  <span
    className={cn(
      "inline-flex gap-1 text-hit-pink-100 underline decoration-dashed underline-offset-4",
      className,
    )}
    {...cardPreviewProps(cardName, image)}
  >
    {cardName}
  </span>
);
