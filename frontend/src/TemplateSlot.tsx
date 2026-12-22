import { useState } from "react";
import { cn } from "./lib/utils";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "./components/ui/tooltip";
import { manaSymbolsToText, replaceManaSymbols } from "./manaFontMap";
import { filledTemplates, templateLabel } from "./templates";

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
        "inline-flex items-center rounded-md border border-dashed border-zinc-500 px-1.5 py-0.5 italic text-zinc-200",
        className,
      )}
    >
      {/* Wrapped so the flex parent doesn't trim spaces around mana icons */}
      <span>{replaceManaSymbols(name)}</span>
    </span>
  );
}

/** "+N" chip for the template pieces a group's combos also need, listed on
 * hover, or on tap where there's no hover. */
export function TemplatePiecesChip({
  combos,
  missingSlots,
  className,
}: {
  combos: AlmostIncluded[];
  missingSlots?: Map<string, number>;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  // Most of each template any one combo needs
  const pieces = new Map<number, { template: Template; quantity: number }>();
  for (const c of combos) {
    for (const t of filledTemplates(c, missingSlots?.get(c.id))) {
      const seen = pieces.get(t.template.id);
      if (!seen || seen.quantity < t.quantity) pieces.set(t.template.id, t);
    }
  }
  if (pieces.size === 0) return null;
  const count = [...pieces.values()].reduce((n, t) => n + t.quantity, 0);

  return (
    <Tooltip open={open} onOpenChange={setOpen}>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label={`Also needs ${count} more: any ${[...pieces.values()]
            .map((t) => manaSymbolsToText(templateLabel(t)))
            .join("; ")}`}
          // preventDefault stops Radix closing it again on tap
          onPointerDown={(e) => e.preventDefault()}
          onClick={(e) => {
            e.preventDefault();
            setOpen((o) => !o);
          }}
          className={cn(
            "inline-flex shrink-0 cursor-help items-center rounded-full border border-dashed border-zinc-500 px-1.5 text-xs font-semibold text-zinc-300 hover:border-zinc-300",
            className,
          )}
        >
          +{count}
        </button>
      </TooltipTrigger>
      {/* The button's label already says all this */}
      <TooltipContent aria-hidden>
        <p className="mb-1 text-xs text-zinc-400">Plus any card that fits:</p>
        <ul className="grid list-none gap-0.5">
          {[...pieces.values()].map((t) => (
            <li key={t.template.id}>{replaceManaSymbols(templateLabel(t))}</li>
          ))}
        </ul>
      </TooltipContent>
    </Tooltip>
  );
}
