import { useEffect, useState } from "react";
import { atomWithStorage } from "jotai/utils";
import { useAtom } from "jotai";
import type { Frame } from "./frames";

/** Milliseconds a card takes to move, at normal speed */
export const MOVE_MS = 900;

/** Multiplies every duration */
export const SPEEDS = { slow: 2, normal: 1, fast: 0.5 } as const;
export type Speed = keyof typeof SPEEDS;

const animationSpeedAtom = atomWithStorage<Speed>("animationSpeed", "normal");

/** How long a frame stays before the next one, at normal speed */
function stayMs(frame: Frame, next: Frame) {
  const verb = frame.acting[0]?.verb;
  const beat = !next.auto
    ? 1700
    : next.acting[0]?.verb === "remove"
      ? 1200
      : verb === "remove"
        ? 350
        : verb === "resolve"
          ? 900
          : 1300;
  // A caption with no card moving stays long enough to read
  const isCaption = verb === "note" || verb === "phase" || verb === "addPhases";
  return isCaption ? Math.max(beat, 1000 + 35 * frame.caption.length) : beat;
}

/** Steps through the frames */
export function usePlayback(frames: Frame[]) {
  const [at, setAt] = useState(0);
  const [mode, setMode] = useState<"stopped" | "playing" | "finishing">(
    "stopped",
  );
  // The frame on which a card or ability is being read, which holds playback
  const [readingAt, setReadingAt] = useState<number>();
  const isReading = readingAt === at;
  const [speed, setSpeed] = useAtom(animationSpeedAtom);
  const pace = SPEEDS[speed] ?? SPEEDS.normal;

  const frame = frames[at];
  const next = frames.at(at + 1);
  const isMoving =
    !!next && (mode === "playing" || (mode === "finishing" && next.auto));

  useEffect(() => {
    if (!isMoving || isReading) return;
    const timer = setTimeout(
      () => setAt(at + 1),
      stayMs(frames[at], frames[at + 1]) * pace,
    );
    return () => clearTimeout(timer);
  }, [at, frames, isMoving, isReading, pace]);

  const lastOf = (move: number) => frames.findLastIndex((f) => f.move === move);
  const goTo = (index: number, then: typeof mode = "stopped") => {
    setAt(index);
    setMode(then);
  };

  return {
    at,
    frame,
    pace,
    speed,
    setSpeed,
    setIsReading: (reading: boolean) => setReadingAt(reading ? at : undefined),
    isPlaying: isMoving && mode === "playing",
    pause: () => setMode("stopped"),
    play: () => goTo(next ? at + 1 : 0, "playing"),
    restart: () => goTo(0),
    back: () => goTo(Math.max(0, lastOf(frame.move - 1))),
    step: () => {
      // Pressed again while a move plays: skip to its end
      if (isMoving) goTo(lastOf(frame.move));
      else if (next) goTo(at + 1, "finishing");
    },
  };
}
