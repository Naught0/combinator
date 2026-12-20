import { cn } from "./lib/utils";

/** A Commander Spellbook template slot ("Haste Enabler"): any card that fits
 * the description, not a real card, so it gets no card preview. */
export function TemplateSlot({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  return (
    <span
      title="Any card that fits this description"
      className={cn(
        "inline-flex items-center rounded-md border border-dashed border-zinc-500 px-1.5 italic text-zinc-200",
        className,
      )}
    >
      {name}
    </span>
  );
}
