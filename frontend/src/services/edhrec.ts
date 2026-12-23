import { API_URL, client } from "./api";

const URL = `${API_URL}/api/edhrec`;

export interface EdhrecCommander {
  name: string;
  id: string | null;
  url: string;
  rank: number | null;
  decks: number;
  salt: number | null;
  themes: { name: string; url: string; decks: number }[];
  /** Average number of cards of each type */
  types: Record<string, number>;
}

export interface Suggestion {
  id: string | null;
  name: string;
  type: string | null;
  lists: ("new" | "top" | "lift")[];
  decks: number;
  /** Part of the decks that could play it that do, 0 to 1 */
  share: number | null;
  synergy: number | null;
  lift: number | null;
  salt: number | null;
}

export interface SaltyCard {
  name: string;
  salt: number;
  rank: number;
}

export interface Article {
  url: string;
  title: string;
  author: string | null;
  excerpt: string | null;
  image: string | null;
  published_at: string;
  about_commander: boolean;
  mentions: string[];
  mention_count: number;
}

export interface DeckInsights {
  commander_status: "found" | "missing" | "unavailable" | "none";
  commander: EdhrecCommander | null;
  deck_size: number;
  in_common: number;
  suggestions: Suggestion[];
  /** `ranked` is how many of the saltiest cards have a score at all */
  salt: { cards: SaltyCard[]; ranked: number };
  articles: Article[];
  /** Still being fetched for the first time; ask again shortly */
  pending: ("salt" | "articles")[];
}

export const getEdhrecStatus = async () =>
  (await client.get<{ enabled: boolean }>(`${URL}/status`)).data;

export const getDeckInsights = async (cards: string[], commanders: string[]) =>
  (await client.post<DeckInsights>(`${URL}/deck`, { cards, commanders })).data;
