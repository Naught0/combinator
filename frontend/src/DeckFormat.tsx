import { createContext } from "react";

export const DeckFormatContext = createContext<string | null | undefined>(
  undefined,
);

export const toLegalityKey = (format: string) =>
  format.replace(/_(\w)/g, (_, c: string) => c.toUpperCase());

export const isIllegalInFormat = (
  combo: AlmostIncluded,
  format?: string | null,
) => !!format && combo.legalities?.[toLegalityKey(format)] === false;

export const isCommanderFormat = (format?: string | null) =>
  !!format && format.toLowerCase() === "commander";
