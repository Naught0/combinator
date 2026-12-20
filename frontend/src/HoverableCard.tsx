import { useEffect, useRef, useState } from "react";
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

export const HoverableCard = ({
  cardName,
  image,
  className,
}: {
  cardName: string;
  className?: string;
  image?: string;
}) => {
  const cardImage = image ?? cardNameToImageSrc(cardName);
  const { cardPreviewSize } = useCardPreviewSize();
  const [open, setOpen] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  const { refs, floatingStyles } = useFloating({
    open,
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

  return (
    <>
      <span
        className={cn(
          "inline-flex gap-1 text-hit-pink-100 underline decoration-dashed underline-offset-4",
          className,
        )}
        ref={refs.setReference}
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
        onClick={() => {
          window.clearTimeout(timer.current);
          setOpen((o) => !o);
        }}
      >
        {cardName}
      </span>
      {open &&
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
          document.body,
        )}
    </>
  );
};
