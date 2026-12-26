import { useEffect, useLayoutEffect, useRef } from "react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { CardFace } from "./CardFace";
import type { Acting, BoardCard } from "./frames";
import type { Placement } from "./layout";
import { MOVE_MS } from "./usePlayback";
import { abilityName, Words } from "./words";

const PULSE = [
  { transform: "scale(1)" },
  { transform: "scale(1.14)" },
  { transform: "scale(1)" },
];
const MOTIONS: Partial<Record<AnimationVerb, Keyframe[]>> = {
  sacrifice: [
    { transform: "none" },
    { transform: "scale(.6) rotate(-10deg)" },
    { transform: "none" },
  ],
  dies: [
    { filter: "none" },
    { filter: "grayscale(1) brightness(.45)" },
    { filter: "none" },
  ],
  create: [
    { transform: "scale(.4)" },
    { transform: "scale(1.08)" },
    { transform: "scale(1)" },
  ],
  trigger: [
    { transform: "none" },
    { transform: "translateY(-9%)" },
    { transform: "none" },
  ],
  activate: PULSE,
  resolve: PULSE,
  mana: PULSE,
  life: PULSE,
  note: PULSE,
};

/** Moves that cost a card stand out from the rest */
const isLoss = (label: string) => /^(Sacrifice|Dies|Discard|Exile)/.test(label);

const isCalm = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const position = ({ x, y, isTapped }: Placement) =>
  `translate(${x}px, ${y}px) rotate(${isTapped ? 90 : 0}deg)`;

/** One word per kind of move, such as "Trigger ×3" */
const countLabels = (acting: Acting[]) => {
  const labels = acting.flatMap((a) => a.label ?? []);
  return [...new Set(labels)].map((label) => {
    const count = labels.filter((l) => l === label).length;
    return count > 1 ? `${label} ×${count}` : label;
  });
};

function Counters({
  counters,
  cardWidth,
}: {
  counters: Record<string, number>;
  cardWidth: number;
}) {
  const size = Math.min(28, cardWidth * 0.24);
  return (
    <div className="absolute bottom-[46.5%] left-[7%] flex flex-col gap-0.5">
      {Object.entries(counters).map(([kind, count]) => (
        <div
          key={kind}
          title={`${count} ${kind} counter${count === 1 ? "" : "s"}`}
          className="flex items-center"
        >
          {Array.from({ length: count }, (_, i) => (
            <span
              key={i}
              className="flex items-center justify-center rounded-full border-2 border-zinc-100 bg-zinc-900 text-center font-bold leading-none shadow"
              style={{
                width: size,
                height: size,
                marginLeft: i && size * -0.7,
                fontSize: Math.min(size * 0.38, (size * 1.45) / kind.length),
              }}
            >
              {kind.replaceAll("-", "−")}
            </span>
          ))}
          {count > 2 && <Badge className="static ml-0.5">×{count}</Badge>}
        </div>
      ))}
    </div>
  );
}

function Badge({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "absolute whitespace-nowrap rounded bg-zinc-100 px-1 py-0.5 text-xs font-bold leading-none text-zinc-900 shadow",
        className,
      )}
    >
      {children}
    </span>
  );
}

/** An ability on the stack: a rounded tile, so it never looks like a card */
function AbilityTile({ card }: { card: BoardCard }) {
  return (
    <TooltipTrigger
      className={cn(
        "flex h-full w-full cursor-help items-center gap-2 overflow-hidden rounded-full border-2 border-dashed p-1 text-left leading-tight shadow-md shadow-black/50",
        card.ability === "trigger"
          ? "border-amber-900 bg-amber-200 text-amber-950"
          : "border-blue-900 bg-blue-200 text-blue-950",
      )}
    >
      <span
        className="aspect-square h-full shrink-0 rounded-full bg-zinc-500 bg-[length:135%] bg-[50%_19%]"
        style={{ backgroundImage: card.image && `url("${card.image}")` }}
      />
      <span className="min-w-0">
        <strong className="block text-xs sm:text-sm">
          {card.ability === "trigger" ? "Trigger" : "Activated"}
        </strong>
        <span className="block truncate text-xs">{card.name}</span>
      </span>
    </TooltipTrigger>
  );
}

export function Card({
  id,
  card,
  placement,
  origin,
  acting,
  frameIndex,
  counters,
  note,
  isLeaving,
  isHighlighted,
  pace,
  onReading,
}: {
  id: string;
  card: BoardCard;
  placement: Placement;
  /** Where an ability slides out from */
  origin?: Placement;
  acting: Acting[];
  frameIndex: number;
  counters?: Record<string, number>;
  note?: string;
  isLeaving: boolean;
  isHighlighted: boolean;
  pace: number;
  onReading: (isReading: boolean) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const face = useRef<HTMLDivElement>(null);
  const { isFaceDown, isTapped, isCovered, isTucked, isMini } = placement;
  const labels = isCovered ? [] : countLabels(acting);
  const isInFront = acting.length > 0 && !isCovered && !isTucked;
  // One motion per card, and a sacrifice is the clearest
  const verb = acting.some((a) => a.verb === "sacrifice")
    ? "sacrifice"
    : acting.find((a) => MOTIONS[a.verb])?.verb;

  useLayoutEffect(() => {
    if (!origin || isCalm()) return;
    ref.current?.animate(
      [{ transform: position(origin) }, { transform: position(placement) }],
      { duration: MOVE_MS * pace, easing: "ease-in-out" },
    );
    // Only when the card first appears
  }, []);

  useEffect(() => {
    const motion = verb && MOTIONS[verb];
    if (!motion || isCalm()) return;
    face.current?.animate(motion, {
      duration: 800 * pace,
      easing: "ease-in-out",
    });
    // Once per frame, whatever else changes
  }, [frameIndex, verb]);

  const tile = (
    <div
      ref={ref}
      // The board finds the card under the mouse by this
      data-card={isFaceDown || card.ability || isLeaving ? undefined : id}
      className={cn(
        "absolute left-0 top-0 transition-[transform,width,opacity] ease-in-out animate-in fade-in motion-reduce:transition-none",
        isFaceDown && "pointer-events-none",
        isLeaving && "pointer-events-none opacity-0",
      )}
      style={{
        width: placement.width,
        height: placement.height,
        transform: position(placement),
        zIndex: placement.order + (isInFront ? 1000 : 0),
        transitionDuration: `${MOVE_MS * pace}ms`,
      }}
    >
      <div
        ref={face}
        className={cn(
          "h-full rounded-[5.5%/4%]",
          isTucked && "opacity-70",
          isMini && "[clip-path:inset(0_0_46%_0)]",
          isHighlighted &&
            "shadow-[0_0_0_4px_theme(colors.yellow.300),0_0_20px_6px_theme(colors.yellow.300)]",
          // A caption about a card that has no label of its own
          !labels.length &&
            acting.some((a) => a.verb === "note") &&
            "ring-4 ring-hit-pink-400",
        )}
      >
        {card.ability ? (
          <AbilityTile card={card} />
        ) : (
          <CardFace card={card} isFaceDown={isFaceDown} isCovered={isCovered} />
        )}
      </div>
      {counters && <Counters counters={counters} cardWidth={placement.width} />}
      {note && <Badge className="left-1 top-[13%]">{note}</Badge>}
      {!!placement.pile && (
        <Badge className={cn("bottom-1.5 right-1", isTapped && "-rotate-90")}>
          ×{placement.pile}
        </Badge>
      )}
      {labels.length > 0 && (
        <span
          className={cn(
            "absolute left-1/2 w-max -translate-x-1/2 -translate-y-1/2 rounded-md bg-hit-pink-400 px-2 py-1 text-center text-xs font-bold leading-tight text-hit-pink-950 shadow-md sm:text-sm",
            counters ? "top-3/4" : isTucked ? "top-1/4" : "top-[44%]",
            isTapped && "-rotate-90",
          )}
        >
          {labels.map((label) => (
            <span
              key={label}
              className={cn(
                "block",
                isLoss(label) &&
                  "-mx-2 bg-red-700 px-2 text-white first:-mt-1 first:rounded-t-md first:pt-1 last:-mb-1 last:rounded-b-md last:pb-1",
              )}
            >
              {label}
            </span>
          ))}
        </span>
      )}
    </div>
  );

  if (!card.ability) return tile;
  return (
    <Tooltip delayDuration={150} onOpenChange={onReading}>
      {tile}
      <TooltipContent side="left" className="z-[3000] max-w-xs">
        <strong>
          {abilityName(card.ability)} of {card.name}
        </strong>
        <p>
          <Words>{card.text ?? ""}</Words>
        </p>
      </TooltipContent>
    </Tooltip>
  );
}
