import { atomWithStorage } from "jotai/utils";

export const DEFAULT_PREVIEW_SIZE = 336;
export const MIN_PREVIEW_SIZE = 160;
export const MAX_PREVIEW_SIZE = 400;

export const cardPreviewSizeAtom = atomWithStorage<number>(
  "cardPreviewSize",
  DEFAULT_PREVIEW_SIZE,
);

/** Off, cards only open their preview when clicked or tapped */
export const hoverPreviewsAtom = atomWithStorage<boolean>(
  "hoverPreviews",
  true,
);
