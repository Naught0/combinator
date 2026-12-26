import { useState } from "react";
import type { Frame } from "./frames";

/** Milliseconds a card takes to move */
export const MOVE_MS = 900;

/** Goes through the frames one press at a time. Nothing plays by itself. */
export function usePlayback(frames: Frame[]) {
  const [at, setAt] = useState(0);
  const last = frames.length - 1;

  return {
    at,
    frame: frames[at],
    isStart: at === 0,
    isEnd: at === last,
    next: () => setAt((i) => Math.min(last, i + 1)),
    back: () => setAt((i) => Math.max(0, i - 1)),
    restart: () => setAt(0),
  };
}
