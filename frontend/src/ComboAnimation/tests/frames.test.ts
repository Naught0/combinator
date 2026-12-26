import { describe, expect, test } from "vitest";
import { buildFrames, ZONES, type Frame } from "../frames";
import { cards, getCombo, pressed, titles, zoneOf } from "./combos";

/** One line per frame. Frames that follow without a press are indented. */
const describeFrame = (frame: Frame) => {
  const zones = ZONES.filter((z) => frame.zones[z].length).map(
    (z) => `${z} ${frame.zones[z].length}`,
  );
  const labels = frame.acting.flatMap((a) => a.label ?? []);
  return [
    `${frame.auto ? "    " : ""}${frame.move}. ${frame.caption || "Start"}`,
    labels.join(", "),
    zones.join(", "),
  ].join(" | ");
};

describe.each(titles)("%s", (_, id) => {
  const { combo, animation, frames } = getCombo(id);

  test("plays the same moves as before", () => {
    expect(frames.map(describeFrame)).toMatchSnapshot();
  });

  test("has an entry for every written step, and shows each one", () => {
    const written = combo.description.split("\n").filter((s) => s.trim());
    expect(animation.steps).toHaveLength(written.length);
    expect(new Set(frames.map((f) => f.step))).toEqual(
      new Set([-1, ...written.keys()]),
    );
  });

  test("starts with each card where Commander Spellbook puts it", () => {
    const zones: Record<string, string> = {
      H: "hand",
      B: "battlefield",
      G: "graveyard",
      E: "exile",
      L: "library",
    };
    for (const { card, zoneLocations } of combo.uses) {
      expect(zoneOf(frames[0], String(card?.id))).toBe(zones[zoneLocations[0]]);
    }
  });

  test("never has a card in two zones, or one it knows nothing about", () => {
    for (const frame of frames) {
      const ids = ZONES.flatMap((z) => frame.zones[z]);
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) expect(frame.cards[id]?.name).toBeTruthy();
    }
  });

  test("only moves one press at a time", () => {
    frames.slice(1).forEach((frame, i) => {
      expect(frame.move - frames[i].move).toBe(frame.auto ? 0 : 1);
    });
  });
});

describe("loops", () => {
  test("play two rounds, from the step they repeat from", () => {
    const { frames } = getCombo("690-3966");
    const rounds = frames.filter((f) => f.round === 2).map((f) => f.step);
    // "Repeat from step 2"
    expect([...new Set(rounds)]).toEqual([1, 2]);
    expect(Math.max(...frames.map((f) => f.round))).toBe(2);
  });
});

describe("abilities", () => {
  test("activating one with its cost and mana is one move", () => {
    const { frames } = getCombo("2577-4050");
    const [move, ...rest] = pressed(frames, 1);
    expect(rest).toEqual([]);
    expect(move.acting.map((a) => a.verb)).toEqual([
      "activate",
      "sacrifice",
      "mana",
    ]);
    expect(zoneOf(move, "2577")).toBe("graveyard");
    expect(move.mana.map((m) => m.symbol)).toEqual(["B"]);
  });

  test("several mana abilities in a step play from one press", () => {
    const { frames } = getCombo("4821-5261");
    expect(pressed(frames, 1).map((f) => f.mana.length)).toEqual([1, 2, 3]);
  });

  test("a trigger waits on the stack until a press resolves it", () => {
    const { frames } = getCombo("690-3966");
    const [trigger] = pressed(frames, 2);
    expect(trigger.zones.stack).toEqual(["bond-trigger"]);
    expect(trigger.cards["bond-trigger"]).toMatchObject({
      name: "Sanguine Bond",
      ability: "trigger",
      source: "690",
      text: expect.stringContaining("Whenever you gain life"),
    });
    expect(pressed(frames, 3)[0].zones.stack).toEqual([]);
  });
});

describe("totals", () => {
  test("mana pays for spells and comes from the card that made it", () => {
    const { frames } = getCombo("2577-4050");
    expect(pressed(frames, 1)[0].mana[0].from).toBe("Phyrexian Altar");
    expect(pressed(frames, 2)[0].mana).toEqual([]);
  });

  test("the mana a combo needs is there from the start", () => {
    const { combo, frames } = getCombo("742-1295");
    expect(combo.manaNeeded).toBe("{U}{U}{B}");
    expect(frames[0].mana.map((m) => m.symbol)).toEqual(["U", "U", "B"]);
    expect(frames[frames.length - 1].mana).toEqual([]);
  });

  test("life starts at 40 and only shows in combos that change it", () => {
    const { frames } = getCombo("690-3966");
    expect(frames[0].life).toEqual({ you: 40, opponent: 40 });
    expect(frames[frames.length - 1].life).toEqual({ you: 43, opponent: 38 });
    expect(getCombo("2577-4050").frames[0].life).toEqual({});
  });

  test("the storm count follows spells cast, not copies", () => {
    const { frames } = getCombo("1368-3518-4856");
    const storm = (move: number) => pressed(frames, move).at(-1)?.storm;
    expect([storm(1), storm(2), storm(4), storm(6), storm(15)]).toEqual([
      0, 1, 2, 2, 4,
    ]);
    // Three spells came before the second Brain Freeze
    expect(
      pressed(frames, 14)
        .at(-1)
        ?.zones.stack.filter((c) => /copy/.test(c)),
    ).toHaveLength(3);
  });

  test("counters a card starts with stay on it", () => {
    const { frames } = getCombo("936-1290");
    for (const frame of frames) {
      expect(frame.counters["1290"]).toEqual({ quest: 3 });
    }
  });
});

describe("zones", () => {
  test("an opponent's cards go to the opponent's zones", () => {
    const { frames } = getCombo("936-1290");
    const last = frames[frames.length - 1];
    expect(last.zones["opponent library"]).toHaveLength(27);
    expect(last.zones["opponent graveyard"]).toHaveLength(3);
    expect(last.zones.graveyard).toEqual([]);
  });

  test("dredge returns the card to the hand instead of drawing", () => {
    const { frames } = getCombo("250-779");
    const last = pressed(frames, 3).at(-1) as Frame;
    expect(zoneOf(last, "779")).toBe("hand");
    expect(last.zones.hand).toHaveLength(8);
    expect(last.zones.library).toHaveLength(28);
  });

  test("a card seen going into the library stays known", () => {
    const { combo } = getCombo("2577-4050");
    const move = (action: AnimationAction[]) =>
      buildFrames(
        combo,
        {
          steps: [action],
          objects: [
            { id: "filler", name: "Library card", zone: "library", count: 3 },
          ],
        },
        cards,
      ).at(-1) as Frame;
    const toLibrary = {
      do: "move",
      card: "2577",
      from: "battlefield",
      to: "library",
    } as const;
    expect(move([toLibrary]).known).toEqual({ 2577: "visible" });
    expect(move([toLibrary, { do: "shuffle" }]).known).toEqual({
      2577: "shuffled",
    });
  });
});

describe("turn phases", () => {
  test("added phases come right after the current one", () => {
    const { frames } = getCombo("3750-4945");
    expect(frames[0].phaseAt).toBe(0);
    const added = pressed(frames, 4).at(-1) as Frame;
    expect(added.phases.map((p) => [p.name, !!p.added])).toEqual([
      ["combat", false],
      ["postcombat main", false],
      ["combat", true],
      ["postcombat main", true],
    ]);
    expect(added.newPhases).toBe(2);
    expect(pressed(frames, 6).at(-1)?.phaseAt).toBe(3);
  });
});
