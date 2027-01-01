import {
  faCheck,
  type IconDefinition,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { cn } from "@/lib/utils";

/** An on/off filter as a pill: icon, label and how many it would leave */
export function FilterPill({
  icon,
  label,
  count,
  active,
  onChange,
  activeClassName,
  iconClassName,
}: {
  icon: IconDefinition;
  label: string;
  count: number;
  active: boolean;
  onChange: (active: boolean) => void;
  activeClassName: string;
  iconClassName: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      // Nothing to show, but one already on can still be turned off
      disabled={!count && !active}
      onClick={() => onChange(!active)}
      className={cn(
        "inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-full border border-zinc-700 bg-zinc-950 px-3.5 text-sm font-semibold text-zinc-300 transition-colors hover:border-zinc-500 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 disabled:pointer-events-none disabled:opacity-50",
        active && activeClassName,
      )}
    >
      <FontAwesomeIcon
        icon={active ? faCheck : icon}
        fixedWidth
        className={cn("text-xs", !active && iconClassName)}
      />
      {label}
      <span className="text-xs tabular-nums opacity-70">{count}</span>
    </button>
  );
}
