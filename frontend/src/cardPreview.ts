import { atom, getDefaultStore } from "jotai";
import { cardNameToImageSrc } from "./services/scryfall";
import { hoverPreviewsAtom } from "./settings";

const SHOW_DELAY = 130;
const HIDE_DELAY = 100;

interface CardPreview {
  name: string;
  image: string;
  /** At the position picked in settings for a mouse, filling the screen for a tap */
  mode: "floating" | "lightbox";
  /** The name or image it was opened from */
  trigger: Element;
  /** What the floating preview should try not to cover */
  avoid: DOMRect;
}

/** The one open preview, drawn by <CardPreviewOverlay> at the app's root. Sharing it
 * lets the mouse slide from card to card without the preview blinking. */
export const cardPreviewAtom = atom<CardPreview | null>(null);

const store = getDefaultStore();
let timer: number | undefined;
let lastPointerType = "";

const isOpenFrom = (el: Element) => store.get(cardPreviewAtom)?.trigger === el;

export function hideCardPreview() {
  window.clearTimeout(timer);
  store.set(cardPreviewAtom, null);
}

// Closes the preview when what it was opened from goes away, such as with its
// dialog. Shared by every trigger, so re-renders don't run the cleanup.
const hideOnUnmount = (el: HTMLElement | null) => () => {
  if (el && isOpenFrom(el)) hideCardPreview();
};

/** Spread on a card name or image to preview it: off to the side while a mouse
 * hovers it (unless turned off in settings) or after a click, and full screen
 * after a tap. Put data-preview-group on a group of overlapping cards so the
 * preview keeps clear of them all, and stays put between them. */
export function cardPreviewProps(name: string, image?: string) {
  const show = (trigger: Element, mode: CardPreview["mode"]) => {
    window.clearTimeout(timer);
    if (!trigger.isConnected) return;
    const group = trigger.closest("[data-preview-group]") ?? trigger;
    store.set(cardPreviewAtom, {
      name,
      image: image ?? cardNameToImageSrc(name),
      mode,
      trigger,
      avoid: group.getBoundingClientRect(),
    });
  };

  return {
    ref: hideOnUnmount,
    // Only a real mouse hovers: taps go through onClick alone
    onPointerEnter: (e: React.PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const el = e.currentTarget;
      // With hovering off, this still keeps a clicked-open preview from closing
      if (!store.get(hoverPreviewsAtom) && !isOpenFrom(el)) return;
      window.clearTimeout(timer);
      if (store.get(cardPreviewAtom)) show(el, "floating");
      else timer = window.setTimeout(() => show(el, "floating"), SHOW_DELAY);
    },
    onPointerLeave: (e: React.PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      window.clearTimeout(timer);
      timer = window.setTimeout(hideCardPreview, HIDE_DELAY);
    },
    onPointerDown: (e: React.PointerEvent) => {
      lastPointerType = e.pointerType;
    },
    onClick: (e: React.MouseEvent) => {
      if (lastPointerType !== "mouse") show(e.currentTarget, "lightbox");
      else if (isOpenFrom(e.currentTarget)) hideCardPreview();
      else show(e.currentTarget, "floating");
    },
  };
}
