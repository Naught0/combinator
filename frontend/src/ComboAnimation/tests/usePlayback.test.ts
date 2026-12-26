import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { usePlayback } from "../usePlayback";
import { getCombo } from "./combos";

// Its moves 1, 3 and 6 are the ones where several frames play from one press
const { frames } = getCombo("250-779");
const framesOf = (move: number) => frames.filter((f) => f.move === move).length;

const start = () => renderHook(() => usePlayback(frames)).result;
/** Longer than any frame stays at normal speed */
const LONG = 6000;
const wait = (ms = LONG) => act(() => vi.advanceTimersByTime(ms));

describe("playback", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test("does nothing until it is asked to", () => {
    const player = start();
    wait();
    expect(player.current.at).toBe(0);
  });

  test("a step plays its whole move, then waits", () => {
    const player = start();
    act(() => player.current.step());
    expect(player.current.at).toBe(1);
    for (let i = 0; i < 5; i++) wait();
    expect(player.current.at).toBe(framesOf(1));
    expect(player.current.isPlaying).toBe(false);
  });

  /** Presses Step until the given move has played to its end */
  const playThrough = (player: ReturnType<typeof start>, move: number) => {
    while (player.current.frame.move < move) {
      act(() => player.current.step());
      for (let i = 0; i < 6; i++) wait();
    }
  };

  test("a second press during a move skips to its end", () => {
    const player = start();
    playThrough(player, 2);
    act(() => player.current.step());
    const { at } = player.current;
    act(() => player.current.step());
    expect(player.current.frame.move).toBe(3);
    expect(player.current.at).toBe(at + framesOf(3) - 1);
  });

  test("back goes to the end of the previous move, restart to the start", () => {
    const player = start();
    playThrough(player, 3);
    const last = player.current.at;
    expect(framesOf(3)).toBeGreaterThan(2);
    act(() => player.current.back());
    expect(player.current.at).toBe(last - framesOf(3));
    expect(player.current.frame.move).toBe(2);
    act(() => player.current.restart());
    expect(player.current.at).toBe(0);
    act(() => player.current.back());
    expect(player.current.at).toBe(0);
  });

  test("play runs to the end and stops, then starts over", () => {
    const player = start();
    act(() => player.current.play());
    expect(player.current.isPlaying).toBe(true);
    for (let i = 0; i < frames.length; i++) wait();
    expect(player.current.at).toBe(frames.length - 1);
    expect(player.current.isPlaying).toBe(false);
    act(() => player.current.play());
    expect(player.current.at).toBe(0);
  });

  test("pause holds the current frame", () => {
    const player = start();
    act(() => player.current.play());
    act(() => player.current.pause());
    wait();
    expect(player.current.at).toBe(1);
  });

  test("reading a card holds playback until it is left", () => {
    const player = start();
    act(() => player.current.play());
    act(() => player.current.setIsReading(true));
    wait();
    expect(player.current.at).toBe(1);
    act(() => player.current.setIsReading(false));
    wait();
    expect(player.current.at).toBe(2);
  });

  test("fast takes half as long, and the speed is remembered", () => {
    const player = start();
    /** How long the first move's frame stays, to a tenth of a second */
    const stay = () => {
      act(() => player.current.restart());
      act(() => player.current.play());
      let ms = 0;
      for (; player.current.at === 1 && ms < LONG; ms += 100) wait(100);
      return ms;
    };
    const normal = stay();
    act(() => player.current.setSpeed("fast"));
    expect(Math.abs(stay() - normal / 2)).toBeLessThanOrEqual(100);
    expect(localStorage.getItem("animationSpeed")).toBe('"fast"');
    act(() => player.current.setSpeed("normal"));
  });
});
