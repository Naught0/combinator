import { cn } from "./lib/utils";

interface Props {
  items: React.ReactNode[];
  className?: string;
  wide?: boolean;
}
export const MasonryLayout = ({ items, className, wide = true }: Props) => {
  return (
    <div
      className={cn(
        "mx-auto w-full columns-1 gap-3 md:columns-2",
        wide ? "xl:columns-3 2xl:columns-4 min-[2000px]:columns-5" : "",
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
