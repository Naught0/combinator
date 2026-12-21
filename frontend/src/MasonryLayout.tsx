import {
  Children,
  isValidElement,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useDebouncedCallback } from "use-debounce";
import { cn } from "./lib/utils";

interface Props {
  items: React.ReactNode[];
  className?: string;
}

const MIN_COLUMN_REM = 24;
const GAP_PX = 12; // gap-3
const RESIZE_DEBOUNCE_MS = 250;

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
//
// Every item stays a child of the same container, absolutely positioned from
// measured heights, so changing the column count only moves them: moving an
// item into another column's element would remount it and lose its state
// (expanded steps, an open dialog).
export const MasonryLayout = ({ items, className }: Props) => {
  const ref = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(1);
  const onResize = useDebouncedCallback(
    (width: number) => setFit(columnsThatFit(width)),
    RESIZE_DEBOUNCE_MS,
  );

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Measure right away on mount so the first paint has the right columns
    setFit(columnsThatFit(el.clientWidth));
    const observer = new ResizeObserver(([entry]) =>
      onResize(entry.contentRect.width),
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      onResize.cancel();
    };
  }, [onResize]);

  const count = Math.max(1, Math.min(fit, items.length));
  const keys = Children.toArray(items).map((item, i) =>
    isValidElement(item) && item.key != null ? item.key : i,
  );

  // Item heights by key, kept current by a ResizeObserver per item
  const [heights, setHeights] = useState<Map<React.Key, number>>(new Map());
  const setHeight = useCallback((key: React.Key, height: number) => {
    setHeights((prev) => {
      if (prev.get(key) === height) return prev;
      const next = new Map(prev);
      next.set(key, height);
      return next;
    });
  }, []);

  const tops: number[] = [];
  const columnHeights = Array<number>(count).fill(0);
  keys.forEach((key, i) => {
    const column = i % count;
    tops.push(columnHeights[column]);
    columnHeights[column] += (heights.get(key) ?? 0) + GAP_PX;
  });
  const height = Math.max(0, ...columnHeights.map((h) => h - GAP_PX));
  const width = `calc((100% - ${(count - 1) * GAP_PX}px) / ${count})`;

  return (
    <div ref={ref} className={cn("w-full", className)}>
      <div
        className={cn(
          "relative",
          // A lone card on a wide screen would stretch, so cap and center it
          count === 1 && fit > 1 && "mx-auto max-w-2xl",
        )}
        style={{ height }}
      >
        {Children.toArray(items).map((item, i) => {
          const column = i % count;
          return (
            <MasonryItem
              key={keys[i]}
              itemKey={keys[i]}
              onHeight={setHeight}
              style={{
                width,
                top: tops[i],
                left: `calc((${width} + ${GAP_PX}px) * ${column})`,
              }}
            >
              {item}
            </MasonryItem>
          );
        })}
      </div>
    </div>
  );
};

function MasonryItem({
  itemKey,
  onHeight,
  style,
  children,
}: {
  itemKey: React.Key;
  onHeight: (key: React.Key, height: number) => void;
  style: React.CSSProperties;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // Measured before first paint, then whenever it grows or shrinks
    onHeight(itemKey, el.offsetHeight);
    const observer = new ResizeObserver(() =>
      onHeight(itemKey, el.offsetHeight),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [itemKey, onHeight]);

  return (
    <div ref={ref} className="absolute flex flex-col" style={style}>
      {children}
    </div>
  );
}
