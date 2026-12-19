import { cn } from "./lib/utils";

interface Props {
  items: React.ReactNode[];
  className?: string;
  wide?: boolean;
  /** Never use more columns than this, so a few items fill the width */
  maxColumns?: number;
}

// Each step adds one more column at a wider breakpoint
const columnSteps = [
  "columns-1",
  "md:columns-2",
  "xl:columns-3",
  "2xl:columns-4",
  "min-[2000px]:columns-5",
];

export const MasonryLayout = ({
  items,
  className,
  wide = true,
  maxColumns = Infinity,
}: Props) => {
  const columns = Math.max(1, Math.min(maxColumns, wide ? 5 : 2));
  return (
    <div
      className={cn(
        "mx-auto w-full gap-3",
        columnSteps.slice(0, columns),
        className,
      )}
    >
      {items.map((item, index) => (
        <div key={index} className="mb-3 w-full break-inside-avoid rounded-lg">
          {item}
        </div>
      ))}
    </div>
  );
};
