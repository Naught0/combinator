import { useEffect } from "react";
import { useAtomValue } from "jotai";
import { cardPreviewAtom, hideCardPreview } from "./cardPreview";
import { cn } from "./lib/utils";
import { cardPreviewSizeAtom, hoverPreviewsAtom } from "./settings";

const CARD_RATIO = 488 / 680;
// Matches the page's max-w-screen-2xl, so on an ultrawide screen the corner
// is the content's, not the monitor's
const PAGE_MAX_PX = 1536;
const MARGIN = 16;

const cardClass =
  "block aspect-[488/680] w-full rounded-[4.75%_/_3.4%] bg-zinc-800 shadow-2xl shadow-black";

/** The bottom right corner, or whichever covers the least of `avoid` */
function pickCorner(avoid: DOMRect, size: number) {
  const vw = document.documentElement.clientWidth;
  const vh = window.innerHeight;
  const width = Math.min(size, vw / 2 - MARGIN, (vh - 2 * MARGIN) * CARD_RATIO);
  const height = width / CARD_RATIO;
  const gutter = Math.max(0, (vw - PAGE_MAX_PX) / 2) + MARGIN;
  const right = vw - gutter - width;
  const bottom = vh - MARGIN - height;

  const covered = ({ left, top }: { left: number; top: number }) =>
    Math.max(
      0,
      Math.min(left + width, avoid.right) - Math.max(left, avoid.left),
    ) *
    Math.max(
      0,
      Math.min(top + height, avoid.bottom) - Math.max(top, avoid.top),
    );
  const corner = [
    { left: right, top: bottom },
    { left: gutter, top: bottom },
    { left: right, top: MARGIN },
    { left: gutter, top: MARGIN },
  ].reduce((best, c) => (covered(c) < covered(best) ? c : best));
  return { ...corner, width };
}

// A popover and a modal both open in the browser's top layer, so they show
// over an open combo dialog too
const openPopover = (el: HTMLDivElement | null) => {
  if (el && !el.matches(":popover-open")) el.showPopover();
};
const openModal = (el: HTMLDialogElement | null) => {
  if (el && !el.open) el.showModal();
};

/** Draws the open card preview. Rendered once, at the app's root. */
export function CardPreviewOverlay() {
  const preview = useAtomValue(cardPreviewAtom);
  const size = useAtomValue(cardPreviewSizeAtom);
  // Unused here, but a stored atom only loads its saved value once mounted,
  // and the triggers read this one straight from the store
  useAtomValue(hoverPreviewsAtom);

  const trigger = preview?.mode === "corner" ? preview.trigger : undefined;
  useEffect(() => {
    if (!trigger) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!trigger.contains(e.target as Node)) hideCardPreview();
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("resize", hideCardPreview);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("resize", hideCardPreview);
    };
  }, [trigger]);

  if (!preview) return null;

  // Keyed, so the last card doesn't linger while the next one loads
  const image = (className?: string) => (
    <img
      key={preview.image}
      src={preview.image}
      alt={preview.name}
      className={cn(cardClass, className)}
    />
  );

  if (preview.mode === "corner")
    return (
      <div
        ref={openPopover}
        popover="manual"
        className="pointer-events-none inset-auto m-0 overflow-visible border-0 bg-transparent p-0"
        style={pickCorner(preview.avoid, size)}
      >
        {image()}
      </div>
    );

  return (
    <dialog
      ref={openModal}
      aria-label={preview.name}
      onClose={hideCardPreview}
      className="m-0 h-dvh max-h-none w-screen max-w-none touch-pinch-zoom overflow-hidden border-0 bg-black/90 p-0 backdrop:bg-transparent"
    >
      {/* The whole screen closes it */}
      <button
        type="button"
        aria-label={`Close ${preview.name}`}
        onClick={(e) => e.currentTarget.closest("dialog")?.close()}
        className="flex h-full w-full touch-pinch-zoom items-center justify-center p-3 outline-none"
      >
        {image("w-[min(100%,calc((100dvh-1.5rem)*488/680))]")}
      </button>
    </dialog>
  );
}
