import { useLayoutEffect, useRef, useState } from "react";
import { cn } from "./lib/utils";

interface Props {
  items: React.ReactNode[];
  className?: string;
}

const MIN_COLUMN_REM = 24;
const GAP_PX = 12; // gap-3

function columnsThatFit(width: number) {
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
  return Math.max(
    1,
    Math.floor((width + GAP_PX) / (MIN_COLUMN_REM * rem + GAP_PX)),
  );
}

// Plain CSS columns balance heights and can leave a column empty, and a grid
// leaves holes under short cards. So deal the items into as many columns as
// fit (never more than there are items), left to right, and stack each one.
export const MasonryLayout = ({ items, className }: Props) => {
  const ref = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(1);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setFit(columnsThatFit(el.clientWidth));
    const observer = new ResizeObserver(([entry]) =>
      setFit(columnsThatFit(entry.contentRect.width)),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const count = Math.max(1, Math.min(fit, items.length));
  const columns: React.ReactNode[][] = Array.from({ length: count }, () => []);
  items.forEach((item, i) => columns[i % count].push(item));

  return (
    <div ref={ref} className={cn("w-full", className)}>
      <div
        className={cn(
          "flex items-start gap-3",
          // A lone card on a wide screen would stretch, so cap and center it
          count === 1 && fit > 1 && "mx-auto max-w-2xl",
        )}
      >
        {columns.map((column, i) => (
          <div key={i} className="flex min-w-0 flex-1 flex-col gap-3">
            {column}
          </div>
        ))}
      </div>
    </div>
  );
};
