import { faStar } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "./ui/tooltip";

export const GameChangerBadge = ({ className }: { className?: string }) => (
  <Tooltip>
    <TooltipTrigger asChild>
      <span
        role="img"
        aria-label="Game Changer"
        tabIndex={0}
        className={cn(
          "inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-amber-200/20 text-[8px] text-amber-200/90",
          className,
        )}
      >
        <FontAwesomeIcon icon={faStar} />
      </span>
    </TooltipTrigger>
    <TooltipContent>Game Changer</TooltipContent>
  </Tooltip>
);
