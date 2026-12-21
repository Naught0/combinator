import { createContext, useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  autoPlacement,
  autoUpdate,
  offset,
  shift,
  useFloating,
} from "@floating-ui/react-dom";
import { cardNameToImageSrc } from "./services/scryfall";
import { cn } from "./lib/utils";
import { useCardPreviewSize } from "./settings";

const SHOW_DELAY = 130;
const HIDE_DELAY = 100;

/** Where card previews are portaled. A modal <dialog> sits in the top layer
 * and makes the rest of the page inert, so a preview opened inside one must
 * render inside it; it provides itself here. */
export const PreviewContainerContext = createContext<HTMLElement | null>(null);

/** A card preview at the configured size, shown while a mouse hovers the
 * trigger, or toggled by clicking or tapping it. Spread triggerProps on the
 * trigger and render preview anywhere. */
export function useCardPreview({
  cardName,
  image,
}: {
  cardName: string;
  image?: string;
}) {
  const cardImage = image ?? cardNameToImageSrc(cardName);
  const { cardPreviewSize } = useCardPreviewSize();
  const container = useContext(PreviewContainerContext);
  const [open, setOpen] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  const { refs, floatingStyles } = useFloating({
    open,
    // Fixed, so a scrolling or clipping ancestor (the dialog) can't cut it off
    strategy: "fixed",
    middleware: [
      offset(6),
      autoPlacement({ alignment: "end" }),
      shift({ padding: 8 }),
    ],
    whileElementsMounted: autoUpdate,
  });

  const setOpenAfter = (next: boolean, delay: number) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOpen(next), delay);
  };
  // Only a real mouse hovers: touch taps go through onClick alone
  const onPointerEnter = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse") setOpenAfter(true, SHOW_DELAY);
  };
  const onPointerLeave = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse") setOpenAfter(false, HIDE_DELAY);
  };

  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      const reference = refs.reference.current;
      if (
        !(reference instanceof Element && reference.contains(target)) &&
        !refs.floating.current?.contains(target)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open, refs]);

  const triggerProps = {
    ref: refs.setReference,
    onPointerEnter,
    onPointerLeave,
    onClick: () => {
      window.clearTimeout(timer.current);
      setOpen((o) => !o);
    },
  };

  const preview =
    open &&
    createPortal(
      <img
        ref={refs.setFloating}
        src={cardImage}
        alt={cardName}
        className="z-30 w-full rounded-2xl shadow-lg shadow-black"
        style={{ ...floatingStyles, maxWidth: cardPreviewSize }}
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
      />,
      container ?? document.body,
    );

  return { triggerProps, preview };
}

export const HoverableCard = ({
  cardName,
  image,
  className,
}: {
  cardName: string;
  className?: string;
  image?: string;
}) => {
  const { triggerProps, preview } = useCardPreview({ cardName, image });
  return (
    <>
      <span
        className={cn(
          "inline-flex gap-1 text-hit-pink-100 underline decoration-dashed underline-offset-4",
          className,
        )}
        {...triggerProps}
      >
        {cardName}
      </span>
      {preview}
    </>
  );
};
