import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faBackwardStep,
  faForwardStep,
  faPause,
  faPlay,
  faRotateLeft,
} from "@fortawesome/free-solid-svg-icons";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Loading } from "@/Loading";
import { cn } from "@/lib/utils";
import { getCardData } from "@/services";
import { cardNameToImageSrc } from "@/services/scryfall";
import { loadAnimation } from "./animations";
import { Board } from "./Board";
import { buildFrames, type Zone } from "./frames";
import { Modal } from "./Modal";
import { Phases } from "./Phases";
import { prerequisiteIds, prerequisiteTexts } from "./prerequisites";
import { StepPanel } from "./StepPanel";
import { Totals } from "./Totals";
import { SPEEDS, usePlayback, type Speed } from "./usePlayback";
import { ZoneDialog } from "./ZoneDialog";

const NOTHING = new Set<string>();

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
    () => buildFrames(combo, animation, cards),
    [combo, animation, cards],
  );
  const [zone, setZone] = useState<Zone>();
  // The move a list was opened on. Any other move closes it.
  const [listAt, setListAt] = useState<number>();
  const playback = usePlayback(frames);
  const { at, frame, pace } = playback;

  const steps = combo.description.split("\n").filter((s) => s.trim());
  const lastStep = animation.steps.findLastIndex((s) => !("repeat" in s));
  const isStart = at === 0;
  const isEnd = frame.step >= lastStep;
  const isListOpen = listAt === at;
  const list = isStart
    ? { title: "Prerequisites", items: prerequisiteTexts(frame, combo) }
    : { title: "Results", items: combo.produces.map((p) => p.feature.name) };
  const highlighted =
    isStart && isListOpen ? prerequisiteIds(frame, animation) : NOTHING;
  const listButton = (isStart || isEnd) && list.items.length > 0 && (
    <Button
      size="sm"
      variant="default"
      aria-pressed={isListOpen}
      onClick={() => {
        playback.pause();
        setListAt(isListOpen ? undefined : at);
      }}
    >
      {isListOpen ? "Hide" : "Show"} {list.title}
    </Button>
  );
  const previous = frames[Math.max(0, at - 1)];

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="primary"
          className="w-24"
          onClick={playback.isPlaying ? playback.pause : playback.play}
        >
          <FontAwesomeIcon icon={playback.isPlaying ? faPause : faPlay} />
          {playback.isPlaying ? "Pause" : "Play"}
        </Button>
        <Button size="sm" disabled={isStart} onClick={playback.back}>
          <FontAwesomeIcon icon={faBackwardStep} />
          Back
        </Button>
        <Button
          size="sm"
          disabled={at === frames.length - 1}
          onClick={playback.step}
        >
          Step
          <FontAwesomeIcon icon={faForwardStep} />
        </Button>
        <Button
          size="sm"
          aria-label="Restart"
          disabled={isStart}
          onClick={playback.restart}
        >
          <FontAwesomeIcon icon={faRotateLeft} />
        </Button>
        <SegmentedControl<Speed>
          size="sm"
          className="w-fit capitalize"
          value={playback.speed}
          onChange={playback.setSpeed}
          items={(Object.keys(SPEEDS) as Speed[]).map((value) => ({
            value,
            label: value,
          }))}
        />
        {/* On a phone it would squeeze the step's text */}
        <div className="ml-auto sm:hidden">{listButton}</div>
        <span
          className={cn(
            "ml-auto text-sm tabular-nums text-zinc-400",
            listButton && "max-sm:hidden",
          )}
        >
          {frame.move} of {frames[frames.length - 1].move}
        </span>
      </div>
      <StepPanel
        frames={frames}
        frame={frame}
        steps={steps}
        list={isListOpen ? list : undefined}
      >
        <div className="hidden shrink-0 sm:block">{listButton}</div>
      </StepPanel>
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
          pace={pace}
          handLimit={animation.handLimit}
          highlighted={highlighted}
          onReading={playback.setIsReading}
          onOpenZone={(z) => {
            playback.pause();
            setZone(z);
          }}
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
