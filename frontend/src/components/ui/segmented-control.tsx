import { ReactNode } from "react";
import { Link } from "react-router";
import { cn } from "@/lib/utils";

export type Segment<T extends string> = {
  value: T;
  label: ReactNode;
  badge?: ReactNode;
  /** Renders the segment as a router link instead of a button */
  to?: string;
};

export function SegmentedControl<T extends string>({
  items,
  value,
  onChange,
  size = "md",
  stackOnMobile = false,
  className,
}: {
  items: Segment<T>[];
  value: T;
  onChange?: (value: T) => void;
  size?: "sm" | "md";
  /** Stack the segments vertically below the sm breakpoint */
  stackOnMobile?: boolean;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      className={cn(
        "flex w-full gap-1 rounded-full border border-zinc-700 bg-zinc-950/60 p-1 sm:w-fit",
        stackOnMobile && "flex-col rounded-3xl sm:flex-row sm:rounded-full",
        className,
      )}
    >
      {items.map((item) => {
        const active = item.value === value;
        const itemClass = cn(
          // No color transition: when one ends, the browser can show the old
          // background for a frame, so the previous segment flashes
          "inline-flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 sm:flex-none [&_svg]:size-4 [&_svg]:shrink-0",
          size === "sm"
            ? "px-3 py-1 text-sm"
            : "px-4 py-2 text-sm sm:text-base",
          active
            ? "bg-matisse-600 font-bold text-zinc-50 shadow"
            : "text-zinc-300 hover:bg-zinc-700/60 hover:text-zinc-50",
        );
        const content = (
          <>
            {item.label}
            {item.badge !== undefined && (
              <span
                className={cn(
                  "inline-flex min-w-6 items-center justify-center rounded-full px-1.5 py-0.5 text-xs font-bold leading-none",
                  active
                    ? "bg-zinc-50 text-matisse-700"
                    : "bg-zinc-600 text-zinc-50",
                )}
              >
                {item.badge}
              </span>
            )}
          </>
        );

        return item.to ? (
          <Link
            key={item.value}
            to={item.to}
            // Each tab gets a history entry; clicking the open one adds none
            replace={active}
            role="tab"
            aria-selected={active}
            className={cn(itemClass, "no-underline hover:no-underline")}
          >
            {content}
          </Link>
        ) : (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={active}
            className={itemClass}
            onClick={() => onChange?.(item.value)}
          >
            {content}
          </button>
        );
      })}
    </div>
  );
}
