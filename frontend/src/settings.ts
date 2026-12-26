import { atomWithStorage } from "jotai/utils";
import { useAtom } from "jotai";

export const DEFAULT_PREVIEW_SIZE = 256;
export const MIN_PREVIEW_SIZE = 160;
export const MAX_PREVIEW_SIZE = 400;

export const cardPreviewSizeAtom = atomWithStorage<number>(
  "cardPreviewSize",
  DEFAULT_PREVIEW_SIZE,
);

/** Off, card names only open their preview when clicked or tapped */
export const hoverPreviewsAtom = atomWithStorage<boolean>(
  "hoverPreviews",
  true,
);

export function useCardPreviewSize() {
  const [cardPreviewSize, setCardPreviewSize] = useAtom(cardPreviewSizeAtom);
  return { cardPreviewSize, setCardPreviewSize };
}
