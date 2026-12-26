/** Zones by the letter Commander Spellbook has for them */
export const START_ZONES: Record<string, AnimationZone> = {
  H: "hand",
  B: "battlefield",
  G: "graveyard",
  E: "exile",
  L: "library",
};

/** Whether the board has a place for every card. It has no command zone. */
export const canAnimate = (combo: AlmostIncluded) =>
  !!combo.description.trim() &&
  combo.uses.every((u) => u.card && u.zoneLocations[0] in START_ZONES);
