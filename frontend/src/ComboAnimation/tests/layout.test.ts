import { describe, expect, test } from "vitest";
import { ZONES } from "../frames";
import { layoutFrame, measureBoard } from "../layout";
import { getCombo, titles, zoneOf } from "./combos";

const SCREENS = [
  ["a computer", 1118, 520],
  ["a phone", 358, 560],
] as const;

describe.each(SCREENS)("on %s", (_, width, height) => {
  test.each(titles)("%s fits on the board", (_, id) => {
    const { frames } = getCombo(id);
    const size = measureBoard(frames, width, height);
    for (const frame of frames) {
      const placements = layoutFrame(frame, size);
      for (const card of ZONES.flatMap((z) => frame.zones[z])) {
        const zone = zoneOf(frame, card);
        const box = zone && size.zones[zone];
        const at = placements.get(card);
        if (!box || !at) throw new Error(`${card} has no place`);
        // Tucked cards lie under a permanent, small ones are cut off
        if (at.isTucked || at.isMini) continue;
        expect(at.x).toBeGreaterThanOrEqual(box.x);
        expect(at.y).toBeGreaterThanOrEqual(box.y);
        expect(at.x + at.width).toBeLessThanOrEqual(box.x + box.width + 1);
        expect(at.y + at.height).toBeLessThanOrEqual(box.y + box.height + 1);
      }
    }
  });

  test("no zone goes past the edge", () => {
    const { frames } = getCombo("936-1290");
    const size = measureBoard(frames, width, height);
    for (const box of Object.values(size.zones)) {
      expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
      expect(box.y + box.height).toBeLessThanOrEqual(size.height + 1);
    }
  });
});

describe("cards on the board", () => {
  const place = (id: string, at: number) => {
    const { frames } = getCombo(id);
    const frame = frames.at(at);
    if (!frame) throw new Error("No such frame");
    return layoutFrame(frame, measureBoard(frames, 1118, 520));
  };

  test("the opponent's zones show only when a combo uses them", () => {
    const zones = (id: string) =>
      Object.keys(measureBoard(getCombo(id).frames, 1118, 520).zones).filter(
        (z) => z.startsWith("opponent"),
      );
    expect(zones("2577-4050")).toEqual([]);
    expect(zones("936-1290")).toEqual([
      "opponent library",
      "opponent graveyard",
    ]);
  });

  test("the library is face down", () => {
    expect(place("742-1295", 0).get("library-30")?.isFaceDown).toBe(true);
    expect(place("742-1295", 0).get("742")?.isFaceDown).toBe(false);
  });

  test("tapped cards are turned", () => {
    expect(place("3750-4945", 0).get("4945")?.isTapped).toBe(true);
    expect(place("3750-4945", -1).get("4945")?.isTapped).toBe(false);
  });

  test("an exiled card is tucked under the card that exiled it", () => {
    expect(place("4821-5261", 0).get("4821")?.isTucked).toBe(true);
  });

  test("three permanents of a kind share a pile with a count", () => {
    const piles = [...place("4821-5261", 0).values()].map((p) => p.pile);
    expect(piles.filter(Boolean)).toEqual([3]);
  });
});
