/** Works out where every zone and card goes, in pixels, without measuring the page */
import { HIDDEN_ZONES, ZONES, type Frame, type Zone } from "./frames";

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Placement extends Box {
  order: number;
  isTapped: boolean;
  isFaceDown: boolean;
  isTucked: boolean;
  /** In one of the opponent's small zones */
  isMini: boolean;
  /** Something on the stack or in the library lies over it */
  isCovered: boolean;
  /** Size of the pile this card is on top of, from 3 up */
  pile?: number;
}

const GAP = 10;
const PADDING = 10;
const HEADER = 34;
const SMALL_ZONE_HEIGHT = 64;
const SMALL_CARD_WIDTH = 46;
const CARD_RATIO = 1.4;
const SCALES = [1, 0.92, 0.85, 0.78, 0.7, 0.63, 0.56, 0.5, 0.44, 0.4];

export const isSmall = (zone: Zone) => zone.startsWith("opponent ");

const isInUse = (frames: Frame[], zone: Zone) =>
  frames.some((f) => f.zones[zone].length > 0);

const groupBy = <T>(items: T[], key: (item: T) => string) => {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const group = groups.get(key(item));
    if (group) group.push(item);
    else groups.set(key(item), [item]);
  }
  return groups;
};

/** Cards tucked under a permanent, by its id. They still count as exiled. */
export const tuckedCards = ({ cards, zones }: Frame) =>
  groupBy(
    zones.exile.filter((id) =>
      zones.battlefield.includes(cards[id].under ?? ""),
    ),
    (id) => cards[id].under ?? "",
  );

/**
 * Permanents with the same name and state share a pile, and piles fill rows.
 * Returns the offset of each card, and whether they all fit.
 */
function layoutBattlefield(
  frame: Frame,
  { width, height }: Box,
  cardWidth: number,
  scale: number,
) {
  const w = cardWidth * scale;
  const h = w * CARD_RATIO;
  const gap = 8 * scale;
  const fan = 13 * scale;
  const tucked = tuckedCards(frame);
  const lift = tucked.size ? h * 0.17 : 0;
  const positions = new Map<string, { x: number; y: number; pile?: number }>();

  const piles = [
    ...groupBy(frame.zones.battlefield, (id) =>
      JSON.stringify([
        frame.cards[id].name,
        frame.cards[id].isToken,
        frame.counters[id],
        frame.tapped.includes(id),
        tucked.has(id) && id,
      ]),
    ).values(),
  ].map((ids) => {
    const isTapped = frame.tapped.includes(ids[0]);
    return {
      ids,
      isTapped,
      width: (isTapped ? h : w) + (ids.length - 1) * fan,
    };
  });

  const place = (pile: (typeof piles)[number], x: number, y: number) => {
    // A tapped card turns around its center
    const turned = pile.isTapped ? (h - w) / 2 : 0;
    pile.ids.forEach((id, i) => {
      const under = tucked.get(id) ?? [];
      positions.set(id, {
        x: x + i * fan + turned,
        y: y + (under.length ? lift : 0),
        pile:
          pile.ids.length > 2 && i === pile.ids.length - 1
            ? pile.ids.length
            : undefined,
      });
      under.forEach((c, j) => positions.set(c, { x: x + turned + j * 5, y }));
    });
  };

  const total = piles.reduce((sum, p) => sum + p.width + gap, -gap);
  const last = piles.at(-1)?.width ?? 0;
  const squeeze = total <= width ? 1 : (width - last) / (total - last);
  // Tapped cards have their name on the right, so nothing may overlap them
  const canOverlap = !piles.slice(0, -1).some((p) => p.isTapped);
  if (squeeze >= (canOverlap ? 0.65 : 1)) {
    let x = 0;
    for (const pile of piles) {
      place(pile, x * squeeze, 0);
      x += pile.width + gap;
    }
    return { positions, fits: h + lift <= height };
  }

  let x = 0;
  let y = 0;
  for (const pile of piles) {
    if (x && x + pile.width > width) {
      x = 0;
      y += h + lift + 6;
    }
    place(pile, x, y);
    x += pile.width + gap;
  }
  return {
    positions,
    fits: y + h + lift <= height && piles.every((p) => p.width <= width),
  };
}

/** Sizes that stay the same through the whole combo */
export function measureBoard(
  frames: Frame[],
  width: number,
  /** Height to fit in where possible */
  maxHeight: number,
) {
  const isPhone = width < 560;
  const small = ZONES.filter((z) => isSmall(z) && isInUse(frames, z));
  const top = small.length ? SMALL_ZONE_HEIGHT + GAP : 0;
  const slack = HEADER + (isPhone ? 14 : 30);
  const rowCount = isPhone ? 4 : 2;
  const rowHeight = (maxHeight - top - GAP * (rowCount - 1)) / rowCount;
  const tallest = (rowHeight - slack) / CARD_RATIO;
  const cardWidth = Math.round(
    isPhone
      ? Math.max(56, Math.min(76, width * 0.21, tallest))
      : Math.max(78, Math.min(140, width * 0.145, tallest)),
  );
  const zoneHeight = Math.round(cardWidth * CARD_RATIO + slack);
  const column = (width - GAP * (isPhone ? 1 : 3)) / (isPhone ? 2 : 4);

  const zones: Partial<Record<Zone, Box>> = {};
  const smallWidth = Math.min(
    230,
    (width - GAP * (small.length - 1)) / small.length,
  );
  small.forEach((zone, i) => {
    zones[zone] = {
      x: i * (smallWidth + GAP),
      y: 0,
      width: smallWidth,
      height: SMALL_ZONE_HEIGHT,
    };
  });

  const rows: [Zone, number][][] = isPhone
    ? [
        [["battlefield", 2]],
        [
          ["stack", 1],
          ["exile", 1],
        ],
        [["hand", 2]],
        [
          ["library", 1],
          ["graveyard", 1],
        ],
      ]
    : [
        [
          ["battlefield", 2],
          ["stack", 1],
          ["exile", 1],
        ],
        [
          ["hand", 2],
          ["library", 1],
          ["graveyard", 1],
        ],
      ];
  let y = top;
  /** Heights of the lines between rows */
  const dividers: number[] = [];
  for (const row of rows) {
    if (y) dividers.push(y - GAP / 2);
    let x = 0;
    for (const [zone, span] of row) {
      const zoneWidth = column * span + GAP * (span - 1);
      zones[zone] = { x, y, width: zoneWidth, height: zoneHeight };
      x += zoneWidth + GAP;
    }
    y += zoneHeight + GAP;
  }

  const battlefield = inside(zones.battlefield as Box);
  // One size for the whole combo, so cards don't shrink while it plays
  const scale =
    SCALES.find((s) =>
      frames.every((f) => layoutBattlefield(f, battlefield, cardWidth, s).fits),
    ) ?? SCALES[SCALES.length - 1];

  return { width, height: y - GAP, cardWidth, scale, zones, dividers };
}
export type BoardSize = ReturnType<typeof measureBoard>;

/** Zones that hold one pile of cards, drawn as a place for a card */
const PILE_ZONES: Zone[] = ["stack", "exile", "library", "graveyard"];

/** The outline of a card where a zone's pile goes */
export function pileOutline(zone: Zone, size: BoardSize): Box | undefined {
  const box = size.zones[zone];
  if (!box || !PILE_ZONES.includes(zone)) return;
  const { x, y } = inside(box);
  return { x, y, width: size.cardWidth, height: size.cardWidth * CARD_RATIO };
}

const inside = ({ x, y, width, height }: Box): Box => ({
  x: x + PADDING,
  y: y + HEADER,
  width: width - 2 * PADDING,
  height: height - HEADER - 8,
});

export function layoutFrame(frame: Frame, size: BoardSize) {
  const placements = new Map<string, Placement>();
  const tucked = tuckedCards(frame);
  const isTucked = new Set([...tucked.values()].flat());
  const { cardWidth, scale } = size;
  const cardHeight = cardWidth * CARD_RATIO;
  const abilityHeight = Math.max(38, Math.round(cardHeight * 0.34));
  let order = 0;

  const add = (id: string, box: Box, rest: Partial<Placement> = {}) =>
    placements.set(id, {
      ...box,
      order: ++order,
      isTapped: frame.tapped.includes(id),
      isFaceDown: false,
      isTucked: isTucked.has(id),
      isMini: false,
      isCovered: false,
      ...rest,
    });

  for (const zone of ZONES) {
    const box = size.zones[zone];
    if (!box) continue;
    const area = inside(box);

    if (zone === "battlefield") {
      const { positions } = layoutBattlefield(frame, area, cardWidth, scale);
      const ids = frame.zones.battlefield.flatMap((id) => [
        ...(tucked.get(id) ?? []),
        id,
      ]);
      for (const id of ids) {
        const { x, y, pile } = positions.get(id) ?? { x: 0, y: 0 };
        add(
          id,
          {
            x: area.x + x,
            y: area.y + y,
            width: cardWidth * scale,
            height: cardHeight * scale,
          },
          { pile },
        );
      }
      continue;
    }

    const ids = frame.zones[zone].filter((id) => !isTucked.has(id));
    const last = ids.length - 1;
    const spread = (max: number, room: number) =>
      last > 0 ? Math.min(max, Math.max(0, room) / last) : 0;

    if (ids.some((id) => frame.cards[id].ability)) {
      // The stack becomes a column where each name stays in view
      const steps = ids.map((id) =>
        frame.cards[id].ability ? abilityHeight + 5 : 32,
      );
      const lastHeight = frame.cards[ids[last]].ability
        ? abilityHeight
        : cardHeight;
      const total = steps.slice(0, -1).reduce((a, b) => a + b, 0);
      const squeeze = total
        ? Math.min(1, (area.height - lastHeight) / total)
        : 1;
      let y = area.y;
      ids.forEach((id, i) => {
        const { ability } = frame.cards[id];
        add(
          id,
          {
            x: area.x,
            y,
            width: ability ? area.width : cardWidth,
            height: ability ? abilityHeight : cardHeight,
          },
          { isCovered: i < last },
        );
        y += steps[i] * squeeze;
      });
      continue;
    }

    const isHidden = HIDDEN_ZONES.includes(zone);
    if (isSmall(zone)) {
      const dx = spread(
        isHidden ? 0.3 : 14,
        area.width - SMALL_CARD_WIDTH - 44,
      );
      ids.forEach((id, i) =>
        add(
          id,
          {
            x: area.x + i * dx,
            y: box.y + 27,
            width: SMALL_CARD_WIDTH,
            height: SMALL_CARD_WIDTH * CARD_RATIO,
          },
          {
            isMini: true,
            isFaceDown: isHidden,
            isCovered: isHidden && i < last,
          },
        ),
      );
      continue;
    }

    const room = {
      x: area.width - cardWidth,
      y: area.height - cardHeight,
    };
    // Known cards below the top poke out to the left of the library
    const deep = isHidden
      ? ids.filter((id, i) => frame.known[id] === "visible" && i < last)
      : [];
    const dx = spread(
      zone === "hand" ? cardWidth + 8 : isHidden ? 0.6 : last > 11 ? 2 : 14,
      room.x,
    );
    const dy =
      zone === "hand" ? 0 : spread(isHidden ? 0.6 : last > 11 ? 1 : 22, room.y);
    const deepStep = Math.min(48, (room.y + 12) / Math.max(1, deep.length - 1));
    const indent = deep.length ? room.x - last * dx : 0;
    ids.forEach((id, i) => {
      const depth = deep.indexOf(id);
      const [x, y] =
        depth >= 0 ? [0, depth * deepStep] : [indent + i * dx, i * dy];
      add(
        id,
        {
          x: area.x + x,
          y: area.y + y,
          width: cardWidth,
          height: cardHeight,
        },
        {
          isFaceDown: isHidden && frame.known[id] !== "visible",
          isCovered: (zone === "library" || zone === "stack") && i < last,
        },
      );
    });
  }
  return placements;
}
