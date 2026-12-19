import { cn } from "./lib/utils";

interface Props {
  items: React.ReactNode[];
  className?: string;
}
// Columns come from the container's width, not the viewport's, so a card
// never gets narrower than 24rem when the screen gets bigger
export const MasonryLayout = ({ items, className }: Props) => {
  return (
    <div className={cn("mx-auto w-full columns-[24rem] gap-3", className)}>
      {items.map((item, index) => (
        <div key={index} className="mb-3 w-full break-inside-avoid rounded-lg">
          {item}
        </div>
      ))}
    </div>
  );
};
