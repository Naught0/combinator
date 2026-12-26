import { HIDDEN_ZONES, manaSymbols, ZONES, type Frame } from "./frames";

const WHERE: Partial<Record<(typeof ZONES)[number], string>> = {
  battlefield: "on the battlefield",
  hand: "in your hand",
  graveyard: "in your graveyard",
  exile: "in exile",
  "opponent graveyard": "in an opponent's graveyard",
};

/** Everything the combo starts with that should stand out on the board */
export const prerequisiteIds = (start: Frame, animation: ComboAnimation) =>
  new Set([
    ...ZONES.filter((z) => !HIDDEN_ZONES.includes(z)).flatMap(
      (z) => start.zones[z],
    ),
    ...(animation.conditions ?? []).map((c) => c.id),
    ...(start.mana.length ? ["mana"] : []),
    ...(animation.highlight ?? []),
  ]);

/** The same in words. The written ones already name what has no image. */
export function prerequisiteTexts(start: Frame, combo: AlmostIncluded) {
  const { cards, zones, mana } = start;
  const isNamed = (id: string) => !!cards[id].oracleText || !!cards[id].image;
  return [
    ...ZONES.flatMap((zone) => {
      const names = zones[zone]
        .filter((id) => isNamed(id) && !cards[id].under)
        .map((id) => cards[id].name);
      return names.length && WHERE[zone]
        ? [`${names.join(" + ")} ${WHERE[zone]}`]
        : [];
    }),
    ...zones.exile
      .filter((id) => isNamed(id) && cards[id].under)
      .map(
        (id) =>
          `${cards[id].name} exiled under ${cards[cards[id].under ?? ""].name}`,
      ),
    ...(mana.length ? [`${manaSymbols(mana).join("")} available`] : []),
    ...combo.otherPrerequisites
      .split("\n")
      .map((p) => p.trim().replace(/\.$/, ""))
      .filter(Boolean),
  ];
}
