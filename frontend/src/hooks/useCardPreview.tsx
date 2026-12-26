import { createContext, useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAtomValue } from "jotai";
import {
  autoPlacement,
  autoUpdate,
  offset,
  shift,
  useFloating,
} from "@floating-ui/react-dom";
import { cardNameToImageSrc } from "../services/scryfall";
import { hoverPreviewsAtom, useCardPreviewSize } from "../settings";

const SHOW_DELAY = 130;
const HIDE_DELAY = 100;

/** Where card previews are portaled. A modal <dialog> sits in the top layer
 * and makes the rest of the page inert, so a preview opened inside one must
 * render inside it; it provides itself here. */
export const PreviewContainerContext = createContext<HTMLElement | null>(null);

/** The open preview itself. It alone reads the preview size: if every
 * trigger read it, each tick of the settings slider would re-render every
 * card name on the page. */
function PreviewImage({
  style,
  ...props
}: Omit<React.ComponentProps<"img">, "className">) {
  const { cardPreviewSize } = useCardPreviewSize();
  return (
    <img
      {...props}
      className="z-30 w-full rounded-2xl shadow-lg shadow-black"
      style={{ ...style, maxWidth: cardPreviewSize }}
    />
  );
}

/** A card preview at the configured size, shown while a mouse hovers the
 * trigger (unless turned off in settings), or toggled by clicking or tapping
 * it. Spread triggerProps on the
 * trigger and render preview anywhere. */
export function useCardPreview({
  cardName,
  image,
}: {
  cardName: string;
  image?: string;
}) {
  const cardImage = image ?? cardNameToImageSrc(cardName);
  const container = useContext(PreviewContainerContext);
  const hoverPreviews = useAtomValue(hoverPreviewsAtom);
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
    if (e.pointerType !== "mouse") return;
    // With hovering off, this still keeps a clicked-open preview from closing
    if (hoverPreviews || open) setOpenAfter(true, SHOW_DELAY);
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
      <PreviewImage
        ref={refs.setFloating}
        src={cardImage}
        alt={cardName}
        style={floatingStyles}
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
      />,
      container ?? document.body,
    );

  return { triggerProps, preview };
}
