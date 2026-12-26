import { describe, expect, test } from "vitest";
import { buildFrames, type Frame } from "../frames";
import { generateAnimation, writeAnimation } from "../generate";
import { zoneOf } from "./combos";

type Uses = Record<string, { type: string; zones?: string }>;

const ALTAR = { Altar: { type: "Artifact" } };
const BEAR = { Bear: { type: "Creature — Bear" } };
const LOOP = [
  "Activate Altar by sacrificing Bear, adding {B}.",
  "Cast Bear from your graveyard by paying {B}.",
  "Repeat.",
];

/** A combo of made-up cards, numbered from 1 in the order given */
const makeCombo = (
  uses: Uses,
  steps: string[],
  { prerequisites = "", mana = "" } = {},
) =>
  ({
    id: "test",
    uses: Object.entries(uses).map(([name, { type, zones = "B" }], i) => ({
      card: { id: i + 1, name },
      quantity: 1,
      zoneLocations: [...zones],
    })),
    requires: [],
    produces: [{ feature: { id: 1, name: "Infinite mana" }, quantity: 1 }],
    identity: "B",
    description: steps.join("\n"),
    manaNeeded: mana,
    otherPrerequisites: prerequisites,
  }) as unknown as AlmostIncluded;

/** The combo and its cards, as the functions under test take them */
const make = (...args: Parameters<typeof makeCombo>) =>
  [
    makeCombo(...args),
    Object.entries(args[0]).map(([name, { type }]) => ({
      ...{ id: name, name, type },
      ...{ image: "", oracle_text: "" },
    })),
  ] as const;

const framesOf = ([combo, cards]: ReturnType<typeof make>) =>
  buildFrames(combo, writeAnimation(combo, cards), cards);
const last = (frames: Frame[]) => frames[frames.length - 1];
const captions = (frames: Frame[]) => frames.map((f) => f.caption);

describe("reading steps", () => {
  test("a loop plays two rounds and ends where it began", () => {
    const frames = framesOf(make({ ...ALTAR, ...BEAR }, LOOP));
    expect(Math.max(...frames.map((f) => f.round))).toBe(2);
    expect(zoneOf(last(frames), "2")).toBe("battlefield");
    expect(last(frames).mana).toEqual([]);
  });

  test("what follows the costs is what the ability does", () => {
    const steps = [
      "Activate Rock by tapping it, adding {4}.",
      "Activate Rock by paying {3}, untapping it.",
      "Repeat.",
    ];
    const frames = framesOf(make({ Rock: { type: "Artifact" } }, steps));
    const paid = frames.find((f) => f.caption === "Activate Rock, paying {3}");
    expect(paid?.zones.stack).toEqual(["1-activated"]);
    expect(paid?.tapped).toEqual(["1"]);
    expect(last(frames).tapped).toEqual([]);
  });

  test("a loop says what limits it", () => {
    const loop = (effect: string) =>
      writeAnimation(
        ...make({ Engine: { type: "Artifact" } }, [
          `Engine triggers, ${effect}.`,
          "Repeat.",
        ]),
      ).steps[1];
    expect(loop("causing you to draw a card")).toMatchObject({
      repeat: { note: "Repeats until your library is empty" },
    });
    expect(loop("creating a Treasure token")).toMatchObject({
      repeat: { note: "Repeats without limit" },
    });
  });

  test("a target is pointed out", () => {
    const frames = framesOf(
      make({ ...ALTAR, ...BEAR }, [
        "Activate Altar by tapping it, targeting Bear.",
      ]),
    );
    expect(last(frames).acting).toContainEqual({
      ...{ card: "2", verb: "note", label: "Target" },
    });
  });

  test("a legend goes by its short name", () => {
    const uses = {
      ...ALTAR,
      "Bruna, the Fading Light": { type: "Legendary Creature — Angel" },
    };
    const combo = make(uses, ["Activate Altar by sacrificing Bruna."]);
    expect(zoneOf(last(framesOf(combo)), "2")).toBe("graveyard");
  });

  test("a card starts in the zone the steps work from", () => {
    const uses = { ...ALTAR, Bear: { ...BEAR.Bear, zones: "HB" } };
    expect(zoneOf(framesOf(make(uses, LOOP))[0], "2")).toBe("battlefield");
  });

  test("the first trigger to resolve is on top of the stack", () => {
    const uses = {
      ...ALTAR,
      ...BEAR,
      Drain: { type: "Enchantment" },
      Maker: { type: "Enchantment" },
    };
    const frames = framesOf(
      make(uses, [
        "Activate Altar by sacrificing Bear.",
        "When Bear dies, Drain and Maker trigger.",
        "Resolve the Drain trigger, causing each opponent to lose 1 life.",
        "Resolve the Maker trigger, creating a Treasure token.",
      ]),
    );
    const both = frames.find((f) => f.zones.stack.length === 2);
    expect(both?.zones.stack).toEqual(["4-trigger", "3-trigger"]);
    expect(last(frames).life.opponent).toBe(39);
    expect(last(frames).zones.battlefield).toContain("treasure");
  });

  test("a printed mana cost is what the later costs leave", () => {
    const uses = {
      Ritual: { type: "Instant", zones: "H" },
      Bear: { ...BEAR.Bear, zones: "H" },
    };
    const combo = make(
      uses,
      ["Cast Ritual by paying its mana cost.", "Cast Bear by paying {1}{G}."],
      { mana: "{2}{G}{U}" },
    );
    expect(captions(framesOf(combo))).toContain("Cast Ritual, paying {1}{U}");
  });

  test("+1/+1 and -1/-1 counters remove each other", () => {
    const uses = { ...ALTAR, ...BEAR };
    const frames = framesOf(
      make(uses, [
        "Activate Altar by sacrificing Bear.",
        "When Bear dies, its undying ability triggers, returning it from your graveyard to the battlefield with a +1/+1 counter on it.",
        "Bear triggers, putting a -1/-1 counter on it.",
      ]),
    );
    expect(last(frames).counters["2"] ?? {}).toEqual({});
  });
});

describe("a combo is not played in full", () => {
  const none = (...args: Parameters<typeof make>) =>
    expect(() => writeAnimation(...make(...args))).toThrow();

  test("if any words are unclear", () => {
    none({ ...ALTAR, ...BEAR }, [
      LOOP[0].replace(".", " for each Elf."),
      ...LOOP.slice(1),
    ]);
    none({ ...ALTAR, ...BEAR }, ["Do something clever.", ...LOOP]);
  });

  test("if a card isn't where a step needs it", () => {
    none({ ...ALTAR, Bear: { ...BEAR.Bear, zones: "G" } }, LOOP);
  });

  test("if a cost can't be paid", () => {
    none({ ...ALTAR, ...BEAR }, [
      LOOP[0],
      LOOP[1].replace("{B}", "{B}{B}"),
      LOOP[2],
    ]);
  });

  test("if its loop doesn't come back around", () => {
    none({ ...ALTAR, ...BEAR }, [LOOP[0], LOOP[2]]);
    none({ Rock: { type: "Artifact" } }, [
      "Activate Rock by tapping it, adding {C}.",
      "Repeat.",
    ]);
  });

  test("if its loop uses up what it started with", () => {
    none(
      ALTAR,
      ["Activate Altar by sacrificing a creature, adding {B}.", "Repeat."],
      { prerequisites: "You control two creatures." },
    );
  });

  test('if "it" could be either of two cards', () => {
    none({ ...ALTAR, ...BEAR }, [
      "Activate Altar by tapping it.",
      "Cast Bear.",
      "When Bear enters, Altar triggers, blinking it.",
    ]);
  });

  test("if a spell's type isn't known", () => {
    none({ Mystery: { type: "", zones: "H" } }, ["Cast Mystery."]);
  });
});

describe("a combo that can't be played in full", () => {
  const partial = (...args: Parameters<typeof make>) => {
    const [combo, cards] = make(...args);
    return buildFrames(combo, generateAnimation(combo, cards), cards);
  };
  const steps = [LOOP[0], "Do something clever with Altar.", LOOP[1], LOOP[2]];
  const frames = partial({ ...ALTAR, ...BEAR }, steps);

  test("still shows every step, once", () => {
    expect([...new Set(frames.map((f) => f.step))]).toEqual([-1, 0, 1, 2, 3]);
    expect(Math.max(...frames.map((f) => f.round))).toBe(0);
  });

  test("points out the cards of a step it can't read", () => {
    const [shown, ...rest] = frames.filter((f) => f.step === 1);
    expect(rest).toEqual([]);
    expect(shown.acting).toEqual([{ card: "1", verb: "note" }]);
    expect(shown.zones).toEqual(frames[1].zones);
  });

  test("plays the steps it can", () => {
    expect(zoneOf(frames[1], "2")).toBe("graveyard");
    expect(zoneOf(last(frames), "2")).toBe("battlefield");
  });

  test("moves a card even if its mana came from a step it can't read", () => {
    const cast = partial({ Bear: { ...BEAR.Bear, zones: "H" } }, [
      "Get mana somehow.",
      "Cast Bear by paying {G}.",
    ]);
    expect(zoneOf(last(cast), "1")).toBe("battlefield");
  });

  test("moves the cards that keywords in an unread step name", () => {
    const board = partial({ ...ALTAR, ...BEAR }, [
      "Activate Altar by sacrificing Bear, doing something clever.",
      "Do something clever, returning Bear from your graveyard to your hand.",
      "Cleverly, exiling Bear.",
    ]);
    const zones = [0, 1, 2].map((step) =>
      zoneOf(last(board.filter((f) => f.step === step)), "2"),
    );
    expect(zones).toEqual(["graveyard", "hand", "exile"]);
    expect(captions(board)).toContain("Return Bear to hand");
  });

  test("doesn't play what a step says might not happen", () => {
    const board = partial({ ...ALTAR, ...BEAR }, [
      "If you want something clever, activate Altar by sacrificing Bear.",
    ]);
    expect(zoneOf(last(board), "2")).toBe("battlefield");
  });

  test("keeps every step when a keyword in one can't be played", () => {
    const board = partial({ ...ALTAR, ...BEAR }, [
      "Do something clever, sacrificing a Goblin token, exiling Bear.",
      "Cleverly, returning Bear from exile to your hand.",
    ]);
    const zones = [0, 1].map((step) =>
      zoneOf(last(board.filter((f) => f.step === step)), "2"),
    );
    expect(zones).toEqual(["exile", "hand"]);
  });

  test("starts with the creature a step sacrifices", () => {
    const board = partial(ALTAR, [
      "Activate Altar by sacrificing a creature, doing something clever.",
    ]);
    const [id] = board[0].zones.battlefield.filter((c) => c !== "1");
    expect(board[0].cards[id].name).toBe("Any creature");
    expect(zoneOf(last(board), id)).toBe("graveyard");
  });

  test("catches up with where the text says a card is", () => {
    const board = partial({ ...ALTAR, Bear: { ...BEAR.Bear, zones: "H" } }, [
      "Get Bear into play somehow.",
      "Activate Altar by sacrificing Bear.",
    ]);
    expect(captions(board).join()).toContain(
      "Bear is on the battlefield by now",
    );
    expect(zoneOf(last(board), "2")).toBe("graveyard");
  });

  test("leaves the board alone if a step fails halfway", () => {
    const board = partial({ ...ALTAR, ...BEAR }, [
      "Altar triggers, creating a Treasure token, doing something clever.",
    ]);
    expect(last(board).zones.battlefield).toEqual(["1", "2"]);
  });
});
