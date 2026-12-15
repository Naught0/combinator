import { createContext, useContext } from "react";
import { Badge } from "./components/ui/badge";

export const DeckFormatContext = createContext<string | null | undefined>(
  undefined,
);

export const toLegalityKey = (format: string) =>
  format.replace(/_(\w)/g, (_, c: string) => c.toUpperCase());

export const isIllegalInFormat = (
  combo: AlmostIncluded,
  format?: string | null,
) => !!format && combo.legalities?.[toLegalityKey(format)] === false;

export function IllegalBadge({ combo }: { combo: AlmostIncluded }) {
  const format = useContext(DeckFormatContext);
  if (!isIllegalInFormat(combo, format)) return null;

  return (
    <Badge variant="destructive" className="w-fit whitespace-nowrap">
      Illegal in {format?.replace(/_/g, " ")}
    </Badge>
  );
}
