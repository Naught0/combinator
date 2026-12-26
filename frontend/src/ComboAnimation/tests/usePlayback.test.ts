import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { usePlayback } from "../usePlayback";
import { getCombo } from "./combos";

const { frames } = getCombo("250-779");
const start = () => renderHook(() => usePlayback(frames)).result;

describe("playback", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  test("each press moves one frame, and nothing plays by itself", () => {
    const player = start();
    for (const at of [0, 1, 2]) {
      act(() => vi.advanceTimersByTime(60_000));
      expect(player.current.at).toBe(at);
      act(() => player.current.next());
    }
  });

  test("back goes one frame back, restart to the start", () => {
    const player = start();
    for (let i = 0; i < 3; i++) act(() => player.current.next());
    act(() => player.current.back());
    expect(player.current.at).toBe(2);
    act(() => player.current.restart());
    expect(player.current.isStart).toBe(true);
    act(() => player.current.back());
    expect(player.current.at).toBe(0);
  });

  test("stops at the last frame", () => {
    const player = start();
    for (let i = 0; i < frames.length + 3; i++)
      act(() => player.current.next());
    expect(player.current.at).toBe(frames.length - 1);
    expect(player.current.isEnd).toBe(true);
  });
});
