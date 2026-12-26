import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowUpRightFromSquare,
  faChevronLeft,
  faChevronRight,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { CardImage } from "./CardImage";
import { replaceManaSymbols } from "./manaFontMap";
import { CardStack } from "./CardStack";
import { TemplateSlot } from "./TemplateSlot";
import { templateLabel } from "./templates";
import { cn } from "./lib/utils";
import { PreviewContainerContext } from "./hooks/useCardPreview";
import {
  ComboNavContext,
  createOpenComboStore,
  type ComboNav,
} from "./hooks/useComboDialog";
import { PlayAnimationButton } from "./ComboAnimation";

// Split on sentence boundaries only, so "1.5" or "St. Elmo" stay intact
const splitSentences = (text?: string | null) =>
  (text ?? "").split(/\.(?:\s+|$)/).filter((t) => t.trim().length > 0);

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      <h3 className="text-[11px] font-bold uppercase tracking-[0.14em] text-hit-pink-300 sm:text-xs">
        {title}
      </h3>
      {children}
    </section>
  );
}

/** A combo's prerequisites and steps, in full */
export function ComboSteps({ combo }: { combo: AlmostIncluded }) {
  const prerequisites = splitSentences(combo.otherPrerequisites);
  return (
    <>
      {prerequisites.length > 0 && (
        <Section title="Prerequisites">
          <ul className="grid list-none gap-1.5 rounded-lg border border-l-[3px] border-zinc-800 border-l-matisse-400 bg-zinc-900 px-3 py-2.5 sm:px-4 sm:py-3">
            {prerequisites.map((p, idx) => (
              <li key={idx} className="flex gap-2.5 text-zinc-100">
                <span
                  aria-hidden
                  className="mt-[0.55em] h-1.5 w-1.5 shrink-0 rounded-full bg-matisse-400"
                />
                <span>{replaceManaSymbols(p)}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Section title="Steps">
        <ol className="grid list-none">
          {splitSentences(combo.description).map((s, idx, all) => (
            <li key={idx} className="relative flex gap-3 pb-3 last:pb-0">
              {/* Rail joining each step's number to the next; colors that show on
                  both the dialog (zinc-950) and the combo card (zinc-800) */}
              {idx < all.length - 1 && (
                <span
                  aria-hidden
                  className="absolute bottom-0 left-[11px] top-7 w-px bg-zinc-600"
                />
              )}
              <span
                aria-hidden
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-[11px] font-semibold text-zinc-200 ring-1 ring-inset ring-zinc-600"
              >
                {idx + 1}
              </span>
              <span className="pt-0.5 text-zinc-100">
                {replaceManaSymbols(s)}
              </span>
            </li>
          ))}
        </ol>
      </Section>
    </>
  );
}

/** A window-maximize square whose outline has a small gap in the middle of
 * each side: four rounded corner pieces */
export function MaximizeIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className}>
      <path
        d="M10.5 3H5.5A2.5 2.5 0 0 0 3 5.5V10.5M13.5 3H18.5A2.5 2.5 0 0 1 21 5.5V10.5M21 13.5V18.5A2.5 2.5 0 0 1 18.5 21H13.5M10.5 21H5.5A2.5 2.5 0 0 1 3 18.5V13.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
    </svg>
  );
}

/** The maximize button that opens a combo's dialog */
export function OpenComboButton({
  onClick,
  className,
}: {
  onClick: () => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label="Open combo"
      title="Open combo"
      className={cn(
        "flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-md text-base text-zinc-400 transition-colors hover:bg-zinc-700 hover:text-white sm:h-10 sm:w-10 sm:text-lg",
        className,
      )}
      onClick={onClick}
    >
      <MaximizeIcon className="size-[18px] sm:size-5" />
    </button>
  );
}

/** Lets the combos under it step through each other's dialogs, in the
 * order given */
export function ComboNavProvider({
  combos,
  children,
}: {
  combos: AlmostIncluded[];
  children: ReactNode;
}) {
  const [store] = useState(createOpenComboStore);
  const ids = useMemo(() => combos.map((c) => c.id), [combos]);
  const value = useMemo(() => ({ ids, store }), [ids, store]);
  return (
    <ComboNavContext.Provider value={value}>
      {children}
    </ComboNavContext.Provider>
  );
}

function NavButton({
  label,
  icon,
  onClick,
}: {
  label: string;
  icon: typeof faChevronLeft;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={!onClick}
      onClick={onClick}
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 disabled:pointer-events-none disabled:opacity-30 sm:h-9 sm:w-9"
    >
      <FontAwesomeIcon icon={icon} />
    </button>
  );
}

// How much of each card the next one covers in the fan
const FAN_OVERLAP = 0.4;
const FAN_ROW_MAX = 3;
const FAN_MAX_TILT = 4;

/** Split items into rows of at most FAN_ROW_MAX, as even as possible, so five
 * cards make rows of three and two rather than three, one and one */
function fanRows<T>(items: T[]): T[][] {
  const rowCount = Math.ceil(items.length / FAN_ROW_MAX);
  const perRow = Math.ceil(items.length / rowCount);
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += perRow)
    rows.push(items.slice(i, i + perRow));
  return rows;
}

const FAN_ZOOM = 1.35;

/** The combo's pieces as overlapping, tilted rows like the combo card's
 * stack, sized to fit the column. A hovered (or tapped) piece zooms in a
 * fixed copy portaled into the dialog, so it shows over everything and no
 * scrolling or clipping ancestor can cut it off. */
function CardFan({
  cards,
  templates,
}: {
  cards: DeckCard[];
  templates: { template: Template; quantity: number }[];
}) {
  const container = useContext(PreviewContainerContext);
  const [raised, setRaised] = useState<{
    key: string;
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);
  const fanRef = useRef<HTMLDivElement>(null);
  const lastPointer = useRef("");
  // Grows the copy from the card's size as it appears
  const growIn = useCallback((el: HTMLDivElement | null) => {
    el?.animate(
      [{ transform: "scale(1)" }, { transform: `scale(${FAN_ZOOM})` }],
      { duration: 150, easing: "ease-out" },
    );
  }, []);

  const raise = (key: string, el: HTMLElement) => {
    // The rect's center survives the tilt; its size doesn't, so take the
    // untransformed size from the element
    const rect = el.getBoundingClientRect();
    setRaised({
      key,
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
      w: el.offsetWidth,
      h: el.offsetHeight,
    });
  };

  // The copy is placed once, so drop it when anything scrolls, and when a
  // tap lands outside the fan
  useEffect(() => {
    if (!raised) return;
    const lower = () => setRaised(null);
    const onPointerDown = (e: PointerEvent) => {
      if (!fanRef.current?.contains(e.target as Node)) lower();
    };
    window.addEventListener("scroll", lower, true);
    window.addEventListener("resize", lower);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("scroll", lower, true);
      window.removeEventListener("resize", lower);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [raised]);

  const pieces: { key: string; node: ReactNode }[] = [
    ...cards.map((c) => ({
      key: `card-${c.name}`,
      node: <CardImage cardImage={c.image} cardName={c.name} />,
    })),
    ...templates.map((t) => ({
      key: `template-${t.template.id}`,
      node: (
        // Card-shaped stand-in for "any card that fits"
        <div
          title="Any card that fits this description"
          className="flex aspect-[5/7] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-zinc-500 bg-zinc-900 p-3 text-center"
        >
          <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-400">
            Any card
          </span>
          <span className="font-serif text-xs italic text-zinc-100 sm:text-sm">
            {replaceManaSymbols(templateLabel(t))}
          </span>
        </div>
      ),
    })),
  ];
  const rows = fanRows(pieces);
  // Every row uses the widest row's card size, so cards match across rows
  const widest = Math.max(...rows.map((r) => r.length));
  const width = 100 / (1 + (widest - 1) * (1 - FAN_OVERLAP));

  const raisedPiece = raised && pieces.find((p) => p.key === raised.key);
  let zoomed: ReactNode = null;
  if (raised && raisedPiece) {
    // Kept on screen: a corner card zooms inward rather than off the edge
    const { w, h } = raised;
    const halfW = (w * FAN_ZOOM) / 2 + 8;
    const halfH = (h * FAN_ZOOM) / 2 + 8;
    const clamp = (v: number, lo: number, hi: number) =>
      lo > hi ? (lo + hi) / 2 : Math.min(Math.max(v, lo), hi);
    const x = clamp(raised.x, halfW, window.innerWidth - halfW);
    const y = clamp(raised.y, halfH, window.innerHeight - halfH);
    zoomed = createPortal(
      <div
        key={raised.key}
        ref={growIn}
        aria-hidden
        // Clicks and hovers pass through to the card underneath, so leaving
        // it still lowers the copy
        className="pointer-events-none fixed z-50 rounded-2xl shadow-2xl shadow-black"
        style={{
          left: x - w / 2,
          top: y - h / 2,
          width: w,
          transform: `scale(${FAN_ZOOM})`,
        }}
      >
        {raisedPiece.node}
      </div>,
      container ?? document.body,
    );
  }

  return (
    <div ref={fanRef} className="flex select-none flex-col items-center">
      {rows.map((row, r) => (
        <div
          key={r}
          // Later rows tuck up under the one above
          className={cn("flex w-full justify-center", r > 0 && "-mt-[18%]")}
        >
          {row.map((piece, i) => {
            const center = (row.length - 1) / 2;
            const offset = center === 0 ? 0 : (i - center) / center;
            return (
              <div
                key={piece.key}
                className={cn(
                  "relative shrink-0 rounded-2xl shadow-lg shadow-black/60",
                  raised?.key === piece.key && "opacity-0",
                )}
                style={{
                  width: `${width}%`,
                  marginLeft: i > 0 ? `${-width * FAN_OVERLAP}%` : undefined,
                  // An arc: outer cards tilt out and dip a little
                  zIndex: 10 + i,
                  transform: `translateY(${Math.abs(offset) * 4}%) rotate(${offset * FAN_MAX_TILT}deg)`,
                }}
                onPointerEnter={(e) => {
                  if (e.pointerType === "mouse")
                    raise(piece.key, e.currentTarget);
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType === "mouse")
                    setRaised((r) => (r?.key === piece.key ? null : r));
                }}
                onPointerDown={(e) => {
                  lastPointer.current = e.pointerType;
                }}
                onClick={(e) => {
                  // Taps toggle; a mouse raises it on hover alone
                  if (lastPointer.current === "mouse") return;
                  if (raised?.key === piece.key) setRaised(null);
                  else raise(piece.key, e.currentTarget);
                }}
              >
                {piece.node}
              </div>
            );
          })}
        </div>
      ))}
      {zoomed}
    </div>
  );
}

/** The whole combo in a wide modal: card images on the left (on top on
 * small screens), then effects, prerequisites and steps. Mount it to open
 * it; it calls onClose when dismissed. */
export function ComboDialog({
  combo,
  title,
  cards,
  templates,
  onClose,
  nav,
}: {
  combo: AlmostIncluded;
  title: ReactNode;
  cards: DeckCard[];
  templates: { template: Template; quantity: number }[];
  onClose: () => void;
  /** Where this combo sits in its list, to step to its neighbours */
  nav?: ComboNav;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  // The dialog element as state too, so card previews inside it can portal
  // into it once it mounts
  const [dialogEl, setDialogEl] = useState<HTMLDialogElement | null>(null);
  // Stable, so React doesn't re-run it (and set state) on every render
  const setRefs = useCallback((el: HTMLDialogElement | null) => {
    ref.current = el;
    setDialogEl(el);
  }, []);
  // Where the last press started: a drag that starts inside and ends on the
  // backdrop (selecting text, say) shouldn't close it
  const pressedBackdrop = useRef(false);
  const titleId = `combo-${combo.id}-title`;

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  // Portaled to <body> so nothing about the card it came from (its hover
  // styles, the masonry layout's re-renders) reaches the open dialog
  return createPortal(
    <dialog
      ref={setRefs}
      aria-labelledby={titleId}
      onClose={onClose}
      onKeyDown={(e) => {
        if (!nav || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
        if (e.key === "ArrowLeft" && nav.onPrev) {
          e.preventDefault();
          nav.onPrev();
        } else if (e.key === "ArrowRight" && nav.onNext) {
          e.preventDefault();
          nav.onNext();
        }
      }}
      onPointerDown={(e) => {
        pressedBackdrop.current = e.target === ref.current;
      }}
      onClick={(e) => {
        // Only the backdrop targets the <dialog> itself: the inner div fills
        // it and owns the scrollbar, so dragging the scrollbar can't close it
        if (pressedBackdrop.current && e.target === ref.current) onClose();
      }}
      // No blur under an open animation, where it would be redrawn as cards move
      className="mx-auto mb-auto mt-3 w-[calc(100%-1.5rem)] max-w-6xl overflow-hidden rounded-2xl border border-zinc-700 bg-zinc-950 p-0 text-zinc-100 shadow-2xl shadow-black ring-1 ring-black backdrop:bg-black/80 backdrop:backdrop-blur-sm has-[dialog[open]]:backdrop:[backdrop-filter:none] sm:mt-6 lg:mt-12"
    >
      <PreviewContainerContext.Provider value={dialogEl}>
        <div className="max-h-[calc(100dvh-1.5rem)] overflow-y-auto overscroll-contain sm:max-h-[calc(100dvh-3rem)] lg:max-h-[calc(100dvh-6rem)]">
          <header className="sticky top-0 z-20 flex flex-col border-b border-zinc-800 bg-zinc-900 px-4 py-3 sm:px-6 sm:py-4">
            {/* The title shares its row with only the play and close buttons, so
              it keeps its size and wraps only on its own words */}
            <div className="flex items-start justify-between gap-3">
              <div
                id={titleId}
                className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1"
              >
                {title}
              </div>
              <div className="-mr-1 flex shrink-0">
                <PlayAnimationButton
                  combo={combo}
                  cards={cards}
                  className="h-8 w-8 rounded-full text-sm hover:bg-zinc-800 hover:text-zinc-100 sm:h-9 sm:w-9"
                />
                <button
                  aria-label="Close combo"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100 sm:h-9 sm:w-9"
                  onClick={onClose}
                >
                  <FontAwesomeIcon icon={faXmark} />
                </button>
              </div>
            </div>
            {/* The link and, at the far end, the previous / next arrows: short
              enough to share a row on a phone */}
            <div className="mt-1 flex items-center justify-between gap-2">
              <a
                href={`https://commanderspellbook.com/combo/${combo.id}/`}
                target="_blank"
                rel="noreferrer"
                // Inline, so the icons wrap with the words like characters
                className="-ml-1.5 inline min-w-0 rounded-md px-1.5 py-1 text-xs leading-relaxed text-zinc-400 no-underline [box-decoration-break:clone] hover:bg-zinc-800 hover:text-zinc-100 hover:no-underline"
              >
                <img
                  src="/commanderspellbook-icon.ico"
                  alt=""
                  width={16}
                  height={16}
                  className="mr-1.5 inline size-3.5 align-[-0.2em]"
                />
                {/* Just the site's name on phones, so it fits beside the
                  arrows on one line */}
                <span className="hidden sm:inline">View on </span>
                Commander{" "}
                <span className="whitespace-nowrap">
                  Spellbook
                  <FontAwesomeIcon
                    icon={faArrowUpRightFromSquare}
                    className="ml-1.5 text-[10px]"
                  />
                </span>
              </a>
              {nav && (
                <div className="-mr-1 flex shrink-0 items-center">
                  <NavButton
                    label="Previous combo"
                    icon={faChevronLeft}
                    onClick={nav.onPrev}
                  />
                  <span className="min-w-[2.75rem] text-center text-[11px] tabular-nums text-zinc-400 sm:min-w-[3.5rem] sm:text-xs">
                    {nav.index + 1}
                    <span className="text-zinc-600"> / </span>
                    {nav.total}
                  </span>
                  <NavButton
                    label="Next combo"
                    icon={faChevronRight}
                    onClick={nav.onNext}
                  />
                </div>
              )}
            </div>
          </header>
          <div className="grid gap-5 p-4 sm:gap-8 sm:p-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            {/* Below lg: the same fanned stack as the combo card (tap or hover
              to raise a card), with template pieces as chips under it */}
            {/* z-0 keeps the stack under the header and footer; a hovered or
              tapped card (taps leave :hover set) lifts it over both */}
            <div className="relative z-0 flex flex-col items-center gap-3 py-2 hover:z-30 lg:hidden">
              <CardStack cards={cards} />
              {templates.length > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-1.5 text-xs text-zinc-400">
                  Plus any:
                  {templates.map((t) => (
                    <TemplateSlot
                      key={t.template.id}
                      name={templateLabel(t)}
                      className="text-xs"
                    />
                  ))}
                </div>
              )}
            </div>
            {/* lg and up: a fan beside the steps, scrolling with them. z-0 keeps
              the cards' z-indexes inside it, under the header and footer; the
              zoomed card is portaled above everything */}
            <div className="relative z-0 hidden h-fit p-4 lg:block">
              <CardFan cards={cards} templates={templates} />
            </div>
            <div className="flex flex-col gap-6 text-[13px] leading-relaxed sm:text-sm lg:text-[15px]">
              <ComboSteps combo={combo} />
            </div>
          </div>
          {/* Pinned to the bottom; wraps, but caps at about three rows of chips
            on phones (two from sm up) and scrolls past that, so it stays out
            of the way of the steps */}
          <footer className="sticky bottom-0 z-20 flex items-start gap-3 border-t border-zinc-800 bg-zinc-900 px-4 py-2.5 sm:px-6">
            <h3 className="shrink-0 pt-0.5 text-[11px] font-bold uppercase tracking-[0.14em] text-zinc-500 sm:text-xs">
              Results
            </h3>
            <ul className="flex max-h-[5.75rem] min-w-0 list-none flex-wrap gap-1.5 overflow-y-auto overscroll-contain sm:max-h-[3.75rem]">
              {combo.produces.map((p) => (
                <li
                  key={p.feature.id}
                  className="rounded-md bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-300 sm:text-xs"
                >
                  {p.feature.name}
                </li>
              ))}
            </ul>
          </footer>
        </div>
      </PreviewContainerContext.Provider>
    </dialog>,
    document.body,
  );
}
