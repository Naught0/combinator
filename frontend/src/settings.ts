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

/** Where a hovered card's preview shows, in reading order */
export const PREVIEW_POSITIONS = [
  "top-left",
  "top",
  "top-right",
  "left",
  "center",
  "right",
  "bottom-left",
  "bottom",
  "bottom-right",
] as const;
export type PreviewPosition = (typeof PREVIEW_POSITIONS)[number];
export const DEFAULT_PREVIEW_POSITION: PreviewPosition = "top-right";

export const previewPositionAtom = atomWithStorage<PreviewPosition>(
  "previewPosition",
  DEFAULT_PREVIEW_POSITION,
);
