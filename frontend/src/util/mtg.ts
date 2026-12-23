export const cardTypes: CardType[] = [
  "artifact",
  "battle",
  "conspiracy",
  "creature",
  "enchantment",
  "instant",
  "land",
  "phenomenon",
  "planeswalker",
  "plane",
  "scheme",
  "sorcery",
  "tribal",
  "vanguard",
] as const;

export function determineCardSuperType(fullTypeLine: string) {
  // a two-part card goes with its front
  const typeLine = fullTypeLine.split("//")[0];
  for (const type of cardTypes) {
    if (typeLine.toLowerCase().includes(type)) {
      return type;
    }
  }

  return "unknown";
}
