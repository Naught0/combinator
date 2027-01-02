import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";
import type { IconDefinition } from "@fortawesome/fontawesome-svg-core";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCircleNotch } from "@fortawesome/free-solid-svg-icons";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const actionButton = cva(
  "inline-flex h-9 w-fit shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full border text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 disabled:cursor-default disabled:opacity-60",
  {
    variants: {
      tone: {
        neutral:
          "border-zinc-700 bg-zinc-800/80 text-zinc-200 hover:border-matisse-400 hover:bg-matisse-600/20 hover:text-white",
        primary:
          "border-matisse-500 bg-matisse-600 text-zinc-50 hover:bg-matisse-500",
        save: "border-hit-pink-300/40 bg-hit-pink-300/10 text-hit-pink-200 hover:border-hit-pink-300/80 hover:bg-hit-pink-300/20 hover:text-hit-pink-100",
        saved:
          "border-hit-pink-300 bg-hit-pink-300 text-zinc-950 hover:bg-hit-pink-200",
        danger:
          "border-transparent text-zinc-400 hover:border-rose-400/40 hover:bg-rose-500/10 hover:text-rose-300",
      },
      iconOnly: { true: "w-9", false: "px-4" },
    },
    defaultVariants: { tone: "neutral", iconOnly: false },
  },
);

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> &
  Pick<VariantProps<typeof actionButton>, "tone"> & {
    icon: IconDefinition;
    loading?: boolean;
    /** Leave out for a round icon button, and give it an aria-label */
    children?: ReactNode;
  };

/** A pill for doing something to a deck: save, edit, remove. */
export const ActionButton = forwardRef<HTMLButtonElement, Props>(
  ({ icon, loading, tone, className, children, disabled, ...props }, ref) => (
    <button
      ref={ref}
      type="button"
      disabled={disabled || loading}
      className={cn(actionButton({ tone, iconOnly: !children }), className)}
      {...props}
    >
      <FontAwesomeIcon
        icon={loading ? faCircleNotch : icon}
        spin={loading}
        className="h-3.5 w-3.5"
      />
      {children}
    </button>
  ),
);
ActionButton.displayName = "ActionButton";
