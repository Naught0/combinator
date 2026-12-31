import type { SavedDeckSummary } from "@/services/savedDecks";

/** The formats combos can be checked against, as the server names them. */
export const savedDeckFormats: { value: string; display: string }[] = [
  { value: "commander", display: "Commander / EDH" },
  { value: "pauper_commander", display: "Pauper Commander" },
  { value: "predh", display: "PreDH" },
  { value: "oathbreaker", display: "Oathbreaker" },
  { value: "brawl", display: "Brawl" },
  { value: "standard_brawl", display: "Standard Brawl" },
  { value: "standard", display: "Standard" },
  { value: "pioneer", display: "Pioneer" },
  { value: "modern", display: "Modern" },
  { value: "legacy", display: "Legacy" },
  { value: "vintage", display: "Vintage" },
  { value: "pauper", display: "Pauper" },
  { value: "premodern", display: "Premodern" },
  { value: "alchemy", display: "Alchemy" },
];

export const sourceNames: Record<DeckSource, string> = {
  moxfield: "Moxfield",
  archidekt: "Archidekt",
  mtggoldfish: "MTGGoldfish",
  paste: "Card list",
};

export const savedDeckPath = (deck: SavedDeckSummary) =>
  deck.source === "paste"
    ? `/my-decks/${deck.id}`
    : `/deck/${deck.source}/${encodeURIComponent(deck.deck_id)}`;

export const userPath = (name: string) =>
  `/user/moxfield/${encodeURIComponent(name)}`;
