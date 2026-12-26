import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faChevronLeft,
  faChevronRight,
  faRotateLeft,
} from "@fortawesome/free-solid-svg-icons";
import { Button } from "@/components/ui/button";

import { Loading } from "@/Loading";
import { cn } from "@/lib/utils";
import { getCardData } from "@/services";
import { cardNameToImageSrc } from "@/services/scryfall";
import { loadAnimation } from "./animations";
import { Board } from "./Board";
import { buildFrames, type Frame, type Zone } from "./frames";
import { Modal } from "./Modal";
import { Phases } from "./Phases";
import { prerequisiteIds, prerequisiteTexts } from "./prerequisites";
import { RESULTS_STEP, StepPanel } from "./StepPanel";
import { Totals } from "./Totals";
import { usePlayback } from "./usePlayback";
import { ZoneDialog } from "./ZoneDialog";

const NOTHING = new Set<string>();

/**
 * The frames worth a press. A token that ceases to exist goes along with the
 * next one. The finished board comes last, with the combo's results in place
 * of a step.
 */
function toPresses(all: Frame[], combo: AlmostIncluded): Frame[] {
  const last = all[all.length - 1];
  const frames = all.filter(
    (f) =>
      f === last || !f.auto || f.acting.some(({ verb }) => verb !== "remove"),
  );
  if (!combo.produces.length) return frames;
  const results = {
    ...last,
    step: RESULTS_STEP,
    round: 0,

    auto: false,
    acting: [],
    caption: "",
    newPhases: 0,
  };
  return [...frames, results];
}

function Player({
  combo,
  animation,
  cards,
}: {
  combo: AlmostIncluded;
  animation: ComboAnimation;
  cards: DeckCard[];
}) {
  const frames = useMemo(
    () => toPresses(buildFrames(combo, animation, cards), combo),
    [combo, animation, cards],
  );
  const [zone, setZone] = useState<Zone>();
  const playback = usePlayback(frames);
  const { at, frame, isStart } = playback;

  const steps = combo.description.split("\n").filter((s) => s.trim());

  const lists = {
    prerequisites: {
      title: "Prerequisites",
      items: prerequisiteTexts(frames[0], combo),
    },
    results: {
      title: "Results",
      items: combo.produces.map((p) => p.feature.name),
    },
  };
  const highlighted = isStart ? prerequisiteIds(frame, animation) : NOTHING;
  const previous = frames[Math.max(0, at - 1)];

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" disabled={isStart} onClick={playback.back}>
          <FontAwesomeIcon icon={faChevronLeft} />
          Back
        </Button>
        <Button
          size="sm"
          variant="primary"
          className="w-24"
          disabled={playback.isEnd}
          onClick={playback.next}
        >
          {isStart ? "Start" : "Next"}
          <FontAwesomeIcon icon={faChevronRight} />
        </Button>
        <Button
          size="sm"
          aria-label="Restart"
          title="Restart"
          disabled={isStart}
          onClick={playback.restart}
        >
          <FontAwesomeIcon icon={faRotateLeft} />
        </Button>
        <span className="ml-auto text-sm tabular-nums text-zinc-400">
          {at} of {frames.length - 1}
        </span>
      </div>
      <StepPanel frames={frames} frame={frame} steps={steps} {...lists} />
      <div className="flex min-h-0 flex-col gap-3 overflow-y-auto overflow-x-hidden">
        <Phases frame={frame} />
        <Totals
          frames={frames}
          frame={frame}
          previous={previous}
          steps={steps}
          highlighted={highlighted}
        />
        {animation.conditions?.map(({ id, text }) => {
          const acting = frame.acting.filter((a) => a.card === id);
          return (
            <p
              key={id}
              className={cn(
                "flex shrink-0 flex-wrap items-center gap-x-3 rounded-lg border-2 border-dashed border-zinc-500 px-3 py-1.5 text-sm font-bold",
                acting.length > 0 && "border-hit-pink-400",
                highlighted.has(id) && "border-solid border-yellow-300",
              )}
            >
              <span className="text-zinc-400">Starting position</span>
              {text}
              {acting.map(({ label }, i) => (
                <span
                  key={i}
                  className="ml-auto rounded-md bg-hit-pink-400 px-2 text-hit-pink-950"
                >
                  {label}
                </span>
              ))}
            </p>
          );
        })}
        <Board
          frames={frames}
          at={at}
          handLimit={animation.handLimit}
          highlighted={highlighted}
          onOpenZone={setZone}
        />
      </div>
      {zone && (
        <ZoneDialog
          zone={zone}
          frame={frame}
          onClose={() => setZone(undefined)}
        />
      )}
    </>
  );
}

export default function AnimationDialog({
  combo,
  cards,
  onClose,
}: {
  combo: AlmostIncluded;
  cards: DeckCard[];
  onClose: () => void;
}) {
  const names = combo.uses.flatMap((u) => u.card?.name ?? []);
  // The combo dialog's stand-in for a missing card has no type or text
  const missing = names.filter(
    (name) => !cards.some((c) => c.name === name && c.type),
  );

  // Cards the deck lacks, on the Add 1 tab
  const { data: missingCards, isLoading } = useQuery({
    queryKey: ["animation-cards", missing],
    queryFn: async () => (await getCardData(missing)).cards,
    enabled: missing.length > 0,
  });

  const allCards = useMemo(
    () => [
      ...(missingCards ?? []),
      ...cards,
      // Found by name alone if the card search has no image for it
      ...names.map((name) => ({
        id: name,
        name,
        image: cardNameToImageSrc(name),
        oracle_text: "",
        type: "",
      })),
    ],
    [cards, missingCards, combo.id],
  );
  const { data: animation, isError } = useQuery({
    queryKey: ["combo-animation", combo.id, missing],
    queryFn: () => loadAnimation(combo, allCards),
    enabled: !isLoading,
  });

  return (
    <Modal
      title={names.join(" + ")}
      onClose={onClose}
      className="max-w-6xl max-sm:m-0 max-sm:h-dvh max-sm:max-h-dvh max-sm:w-screen max-sm:max-w-none max-sm:rounded-none max-sm:border-0"
    >
      {isError ? (
        <p>The animation could not be loaded.</p>
      ) : !animation ? (
        <Loading size="lg" message="Loading animation" />
      ) : (
        <Player combo={combo} animation={animation} cards={allCards} />
      )}
    </Modal>
  );
}
