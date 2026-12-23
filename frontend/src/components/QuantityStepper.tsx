import type { IconDefinition } from "@fortawesome/fontawesome-svg-core";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faMinus, faPlus, faTrash } from "@fortawesome/free-solid-svg-icons";
import type { DeckEditor } from "@/hooks/useDeckEditor";
import { cn } from "@/lib/utils";

const MAX_QUANTITY = 999;

function Step({
  icon,
  label,
  danger,
  disabled,
  onClick,
}: {
  icon: IconDefinition;
  label: string;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex h-8 w-8 items-center justify-center rounded-full text-xs text-zinc-300 transition-colors hover:bg-matisse-600 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 disabled:opacity-40",
        danger && "hover:bg-rose-600",
      )}
    >
      <FontAwesomeIcon icon={icon} />
    </button>
  );
}

/** How many of a card the deck has; going below one takes it out. */
export function QuantityStepper({
  cardName,
  editor,
  className,
}: {
  cardName: string;
  editor: DeckEditor;
  className?: string;
}) {
  const quantity = editor.quantity(cardName);
  return (
    <div
      className={cn(
        "inline-flex shrink-0 items-center rounded-full border border-zinc-700 bg-zinc-950",
        className,
      )}
    >
      <Step
        icon={quantity > 1 ? faMinus : faTrash}
        danger={quantity <= 1}
        label={quantity > 1 ? `One less ${cardName}` : `Remove ${cardName}`}
        onClick={() => editor.setQuantity(cardName, Math.max(0, quantity - 1))}
      />
      <span className="min-w-6 text-center text-sm font-semibold tabular-nums">
        {quantity}
      </span>
      <Step
        icon={faPlus}
        label={`One more ${cardName}`}
        disabled={quantity >= MAX_QUANTITY}
        onClick={() => editor.setQuantity(cardName, quantity + 1)}
      />
    </div>
  );
}
