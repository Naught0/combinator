import { cn } from "./lib/utils";
import { useCardPreview } from "./hooks/useCardPreview";

export const HoverableCard = ({
  cardName,
  image,
  className,
}: {
  cardName: string;
  className?: string;
  image?: string;
}) => {
  const { triggerProps, preview } = useCardPreview({ cardName, image });
  return (
    <>
      <span
        className={cn(
          "inline-flex gap-1 text-hit-pink-100 underline decoration-dashed underline-offset-4",
          className,
        )}
        {...triggerProps}
      >
        {cardName}
      </span>
      {preview}
    </>
  );
};
