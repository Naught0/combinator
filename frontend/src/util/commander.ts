/** How a card is matched across sites: some name only a two-part card's front. */
export const cardKey = (name: string) =>
  name.split("//")[0].trim().toLowerCase();

const frontType = (card: DeckCard) => card.type.split("//")[0];

export const canBeCommander = (card: DeckCard) =>
  /Legendary.*Creature/.test(frontType(card)) ||
  /can be your commander/i.test(card.oracle_text);

/** Whether two cards can lead a deck together. */
function canPair(a: DeckCard, b: DeckCard) {
  const both = (text: RegExp) =>
    text.test(a.oracle_text) && text.test(b.oracle_text);
  const either = (text: RegExp, type: RegExp) =>
    (text.test(a.oracle_text) && type.test(b.type)) ||
    (text.test(b.oracle_text) && type.test(a.type));
  return (
    both(/^Partner\b/m) ||
    both(/^Friends forever/m) ||
    either(/^Choose a Background/m, /\bBackground\b/) ||
    either(/^Doctor's companion/m, /\bTime Lord Doctor\b/)
  );
}

/** The deck's commanders, or none when it isn't clear. Decks list them first. */
export function findCommanders(deck: DeckData): string[] {
  if (deck.meta?.commanders?.length) return deck.meta.commanders.slice(0, 2);
  const [first, second] = deck.cards;
  if (!first || !canBeCommander(first)) return [];
  return second && canPair(first, second)
    ? [first.name, second.name]
    : [first.name];
}

// In EDHREC's order: an artifact creature is a creature, an artifact land a land
const PRIMARY_TYPES = [
  "creature",
  "land",
  "planeswalker",
  "battle",
  "instant",
  "sorcery",
  "artifact",
  "enchantment",
];

export function countTypes(cards: DeckCard[]) {
  const counts: Record<string, number> = {};
  for (const card of cards) {
    const line = frontType(card).toLowerCase();
    const type = PRIMARY_TYPES.find((t) => line.includes(t));
    if (type) counts[type] = (counts[type] ?? 0) + 1;
  }
  return counts;
}

/** Scryfall's picture of a card by its id, straight from their image host. */
export const scryfallImage = (
  id: string,
  /** "art" is the same picture as "art_crop", as a lighter WebP */
  size: "normal" | "art_crop" | "art",
) =>
  `https://cards.scryfall.io/${size}/front/${id[0]}/${id[1]}/${id}.${size === "art" ? "webp" : "jpg"}`;
