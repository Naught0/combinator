import { API_URL, client } from "./api";

const URL = `${API_URL}/api/edhrec`;

export interface EdhrecCommander {
  name: string;
  id: string | null;
  url: string;
  rank: number | null;
  decks: number;
  salt: number | null;
  /** Average number of cards of each type */
  types: Record<string, number>;
}

/** A card on the commander's EDHREC page, whether or not the deck has it. */
export interface PlayedCard {
  id: string | null;
  name: string;
  /** Part of the decks that could play it that do, 0 to 1 */
  share: number | null;
  synergy: number | null;
}

export interface Article {
  url: string;
  title: string;
  author: string | null;
  excerpt: string | null;
  image: string | null;
  published_at: string;
  /** The deck's card that makes it relevant */
  about: string;
}

export interface DeckInsights {
  commander_status: "found" | "missing" | "unavailable" | "none";
  commander: EdhrecCommander | null;
  played: PlayedCard[];
  salt: {
    /** The deck's cards that have a score, saltiest first */
    cards: { name: string; salt: number }[];
    /** Every score there is, by card key; only the saltiest cards have one */
    scores: Record<string, number>;
  };
  articles: Article[];
  /** Still being fetched for the first time; ask again shortly */
  pending: ("salt" | "articles")[];
}

export const getEdhrecStatus = async () =>
  (await client.get<{ enabled: boolean }>(`${URL}/status`)).data;

/** `focus`: up to two of the deck's key cards, to find articles about. */
export const getDeckInsights = async (
  cards: string[],
  commanders: string[],
  focus: string[],
) =>
  (await client.post<DeckInsights>(`${URL}/deck`, { cards, commanders, focus }))
    .data;
