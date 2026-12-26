import { useEffect, useMemo, useRef, useState } from "react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useCardPreviewSize } from "@/settings";
import { Card } from "./Card";
import { ZONES, zoneName, type Frame, type Zone } from "./frames";
import {
  isSmall,
  layoutFrame,
  measureBoard,
  pileOutline,
  tuckedCards,
  type Placement,
} from "./layout";
import { libraryPosition } from "./words";

const PREVIEW_DELAY_MS = 150;

interface Preview {
  image: string;
  /** Where the hovered card is */
  rect: DOMRect;
}

/** A large view of the card under the mouse, beside it and always upright */
function CardPreview({ image, rect }: Preview) {
  const { cardPreviewSize: width } = useCardPreviewSize();
  const height = width * 1.4;
  const right = rect.right + 14;
  const left = rect.left - 14 - width;
  const top = rect.top + rect.height / 2 - height / 2;
  return (
    <img
      src={image}
      alt=""
      className="pointer-events-none fixed z-[4000] rounded-2xl shadow-lg shadow-black"
      style={{
        width,
        left: right + width < window.innerWidth ? right : Math.max(8, left),
        top: Math.max(8, Math.min(top, window.innerHeight - height - 8)),
      }}
    />
  );
}

const CARD_OUTLINE =
  "pointer-events-none absolute rounded-lg border-2 border-dashed";

/** Where a card was before this move, so that its way can be followed */
function Trace({ x, y, width, height, isTapped }: Placement) {
  return (
    <div
      aria-hidden
      className={cn(CARD_OUTLINE, "border-hit-pink-400/70 bg-hit-pink-400/10")}
      style={{
        left: x,
        top: y,
        width,
        height,
        rotate: isTapped ? "90deg" : undefined,
      }}
    />
  );
}

export function Board({
  frames,
  at,
  pace,
  handLimit,
  highlighted,
  onReading,
  onOpenZone,
}: {
  frames: Frame[];
  at: number;
  pace: number;
  handLimit?: number;
  highlighted: Set<string>;
  onReading: (isReading: boolean) => void;
  onOpenZone: (zone: Zone) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ width: 0, height: 0 });
  const [preview, setPreview] = useState<Preview>();
  const pointer = useRef({ spot: "", card: "", timer: 0 });

  useEffect(() => {
    const board = ref.current;
    if (!board) return;
    const observer = new ResizeObserver(() => {
      // What the dialog has left for the board at its tallest
      const top = board.closest("dialog")?.getBoundingClientRect().top ?? 0;
      const above = board.getBoundingClientRect().top - top;
      setRoom((old) =>
        old.width === board.clientWidth
          ? old
          : {
              width: board.clientWidth,
              height: window.innerHeight * 0.96 - above - 20,
            },
      );
    });
    observer.observe(board);
    return () => observer.disconnect();
  }, []);

  const size = useMemo(
    () =>
      room.width ? measureBoard(frames, room.width, room.height) : undefined,
    [frames, room],
  );

  const showPreview = (next?: Preview) => {
    setPreview(next);
    onReading(!!next);
  };
  const leaveCard = () => {
    clearTimeout(pointer.current.timer);
    pointer.current.card = "";
    if (preview) showPreview();
  };
  const handlePointerMove = (e: React.PointerEvent) => {
    // Only when the mouse moves, not when a card slides under it
    const spot = `${e.screenX},${e.screenY}`;
    if (e.pointerType !== "mouse" || spot === pointer.current.spot) return;
    pointer.current.spot = spot;
    const card = (e.target as Element).closest<HTMLElement>("[data-card]");
    const id = card?.dataset.card ?? "";
    if (id === pointer.current.card) return;
    leaveCard();
    const image = frames[at].cards[id]?.image;
    if (!card || !image) return;
    pointer.current.card = id;
    pointer.current.timer = window.setTimeout(
      () => showPreview({ image, rect: card.getBoundingClientRect() }),
      PREVIEW_DELAY_MS,
    );
  };

  const frame = frames[at];
  const previous = frames[Math.max(0, at - 1)];
  const placements = size && layoutFrame(frame, size);
  const oldPlacements = size && layoutFrame(previous, size);
  const tucked = tuckedCards(frame);
  // Always in the same order: moving an element in the page would cut off its
  // animation. Cards that just left are drawn once more, to fade out.
  const ids = Object.keys({ ...previous.cards, ...frame.cards })
    .filter((id) => placements?.has(id) || oldPlacements?.has(id))
    .sort();

  const zoneIn = (f: Frame, id: string) =>
    ZONES.find((z) => f.zones[z].includes(id));
  // Leaving a pile shows by itself, and a stack ability has no card to follow
  const moved = ids.filter((id) => {
    const from = zoneIn(previous, id);
    return (
      from &&
      from !== zoneIn(frame, id) &&
      !previous.cards[id]?.ability &&
      !oldPlacements?.get(id)?.isFaceDown
    );
  });

  const badge = (id: string) => {
    if (frame.known[id] === "visible") return libraryPosition(frame, id);
    if (frame.cards[id]?.isToken && frame.zones.battlefield.includes(id)) {
      return "Token";
    }
  };

  return (
    <TooltipProvider>
      <div
        ref={ref}
        className="relative shrink-0 overflow-hidden rounded-2xl border border-zinc-700 bg-zinc-950"
        style={{ height: size && size.height + 2 }}
        onPointerMove={handlePointerMove}
        onPointerLeave={leaveCard}
      >
        {size?.dividers.map((y) => (
          <div
            key={y}
            aria-hidden
            className="absolute inset-x-3 border-t border-dashed border-zinc-800"
            style={{ top: y }}
          />
        ))}
        {ZONES.map((zone) => {
          const outline =
            size && !frame.zones[zone].length && pileOutline(zone, size);
          return (
            outline && (
              <div
                key={zone}
                aria-hidden
                className={cn(CARD_OUTLINE, "border-zinc-800")}
                style={{
                  left: outline.x,
                  top: outline.y,
                  width: outline.width,
                  height: outline.height,
                }}
              />
            )
          );
        })}
        {ZONES.map((zone) => {
          const box = size?.zones[zone];
          if (!box) return null;
          const count = frame.zones[zone].length;
          const limit = zone === "hand" ? handLimit : undefined;
          const isReceiving =
            at > 0 &&
            frame.zones[zone].some((id) => !previous.zones[zone].includes(id));
          return (
            <button
              key={zone}
              aria-label={`${zoneName(zone)}, ${count} cards`}
              // Only the label changes on hover: a tint would repaint every card
              // in the zone
              className={cn(
                "absolute flex items-start gap-2 rounded-xl px-2.5 py-1 text-sm text-zinc-400 hover:text-zinc-100",
                isReceiving && "text-hit-pink-300",
              )}
              style={{
                left: box.x,
                top: box.y,
                width: box.width,
                height: box.height,
              }}
              onClick={() => onOpenZone(zone)}
            >
              <span
                className={cn(
                  "whitespace-nowrap font-bold",
                  isSmall(zone) && "text-sm",
                )}
              >
                {zoneName(zone)}
              </span>
              <span
                title={limit ? `Maximum hand size ${limit}` : undefined}
                className={cn(
                  "tabular-nums text-zinc-500",
                  isSmall(zone) &&
                    "absolute bottom-1 right-2.5 text-2xl font-bold leading-none text-zinc-100",
                  limit &&
                    count > limit &&
                    "rounded bg-hit-pink-400 px-1.5 font-bold text-hit-pink-950",
                )}
              >
                {limit ? `${count} / ${limit}` : count}
              </span>
              {zone === "exile" && tucked.size > 0 && (
                <span className="absolute inset-x-2.5 top-8 text-left text-sm text-zinc-400">
                  Tucked under{" "}
                  {[...tucked.keys()]
                    .map((id) => frame.cards[id].name)
                    .join(", ")}
                </span>
              )}
            </button>
          );
        })}
        {moved.map((id) => {
          const from = oldPlacements?.get(id);
          return from && <Trace key={`${at}-${id}`} {...from} />;
        })}
        {ids.map((id) => {
          const placement = placements?.get(id) ?? oldPlacements?.get(id);
          const card = frame.cards[id] ?? previous.cards[id];
          if (!placement || !card) return null;
          const isNew = !oldPlacements?.has(id);
          return (
            <Card
              key={id}
              id={id}
              card={card}
              placement={placement}
              origin={
                isNew && card.source
                  ? oldPlacements?.get(card.source)
                  : undefined
              }
              acting={frame.acting.filter((a) => a.card === id)}
              frameIndex={at}
              counters={frame.counters[id]}
              note={badge(id)}
              isLeaving={!placements?.has(id)}
              isHighlighted={highlighted.has(id)}
              pace={pace}
              onReading={onReading}
            />
          );
        })}
        {preview && <CardPreview {...preview} />}
      </div>
    </TooltipProvider>
  );
}
