import { HoverableCard } from "@/HoverableCard";
import { cn } from "@/lib/utils";

/** A card's name and value over a bar. */
export const CardMeter = ({
  name,
  image,
  value,
  part,
  barClassName,
}: {
  name: string;
  image?: string;
  value: string;
  /** How full the bar is, 0 to 1 */
  part: number;
  barClassName: string;
}) => (
  <li className="flex flex-col gap-1">
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <HoverableCard
        cardName={name}
        image={image}
        className="block min-w-0 truncate"
      />
      <span className="shrink-0 tabular-nums text-zinc-400">{value}</span>
    </div>
    <div className="h-1.5 overflow-hidden rounded-full bg-zinc-800">
      <div
        className={cn("h-full rounded-full", barClassName)}
        style={{ width: `${part * 100}%` }}
      />
    </div>
  </li>
);
