import {
  faInfinity,
  faStar,
  type IconDefinition,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "./ui/tooltip";

function CardBadge({
  icon,
  label,
  className,
}: {
  icon: IconDefinition;
  label: string;
  className?: string;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          role="img"
          aria-label={label}
          tabIndex={0}
          className={cn(
            "inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[8px]",
            className,
          )}
        >
          <FontAwesomeIcon icon={icon} />
        </span>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

export const GameChangerBadge = ({ className }: { className?: string }) => (
  <CardBadge
    icon={faStar}
    label="Game Changer"
    className={cn("bg-amber-200/20 text-amber-200/90", className)}
  />
);

export const ComboPieceBadge = ({
  combos,
  className,
}: {
  /** How many of the deck's combos the card is in */
  combos: number;
  className?: string;
}) => (
  <CardBadge
    icon={faInfinity}
    label={`Combo piece: in ${combos} ${combos === 1 ? "combo" : "combos"}`}
    className={cn("bg-matisse-400/25 text-matisse-200", className)}
  />
);
