import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";

/** A card's salt score. Deeper color, saltier card. */
export const SaltBadge = ({
  salt,
  label = "Salt",
  className,
}: {
  salt: number;
  label?: string;
  className?: string;
}) => (
  <Tooltip>
    <TooltipTrigger asChild>
      <span
        tabIndex={0}
        className={cn(
          "inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-xs font-semibold tabular-nums",
          salt >= 2
            ? "border-rose-500/50 bg-rose-950/80 text-rose-200"
            : "border-hit-pink-300/30 bg-hit-pink-300/10 text-hit-pink-200",
          className,
        )}
      >
        {label} {salt.toFixed(1)}
      </span>
    </TooltipTrigger>
    <TooltipContent className="max-w-64">
      How much players dislike facing this card, 0 to 4, from EDHREC&apos;s
      yearly survey
    </TooltipContent>
  </Tooltip>
);
