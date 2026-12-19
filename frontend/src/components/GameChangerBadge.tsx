import { faStar } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { cn } from "@/lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "./ui/tooltip";

export const GameChangerBadge = ({ className }: { className?: string }) => (
  <TooltipProvider>
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          aria-label="Game Changer"
          className={cn(
            "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-400 text-[10px] text-zinc-900 shadow",
            className,
          )}
        >
          <FontAwesomeIcon icon={faStar} />
        </span>
      </TooltipTrigger>
      <TooltipContent>Game Changer</TooltipContent>
    </Tooltip>
  </TooltipProvider>
);
