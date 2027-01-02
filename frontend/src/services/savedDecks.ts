import { API_URL, client } from "./api";

const URL = `${API_URL}/api/me/decks`;
const deckUrl = (id: string) => `${URL}/${encodeURIComponent(id)}`;

export interface SavedDeckSummary {
  id: string;
  source: DeckSource;
  /** the deck's id at its source; the same as `id` for pasted lists */
  deck_id: string;
  name: string;
  author: string | null;
  url: string | null;
  format: string | null;
  bracket: number | null;
  art: string | null;
  card_count: number;
  combo_count?: number | null;
  created_at: string;
  updated_at: string;
}

export interface SavedDeck extends SavedDeckSummary {
  hash: string;
  /** Only pasted lists have these: their text, cards and how many of each */
  list: string | null;
  cards: DeckCard[] | null;
  quantities: Record<string, number> | null;
}

export interface SavedDecksResults {
  pageNumber: number;
  pageSize: number;
  totalResults: number;
  totalPages: number;
  data: SavedDeckSummary[];
}

export interface PastedDeck {
  name: string;
  list: string;
  format: string | null;
}

/** What to change about a pasted deck; anything left out stays as it is. */
export interface DeckChange {
  name?: string;
  format?: string | null;
  /** card name to how many there should be; 0 takes it out */
  cards?: Record<string, number>;
}

export type NewDeck =
  PastedDeck | { url: string } | { source: DeckSource; deck_id: string };

export interface SaveResult {
  id: string;
  name: string;
  /** names in a pasted list that matched no card */
  unmatched: string[];
}

export const getSavedDecks = async (params: Record<string, string>) =>
  (await client.get<SavedDecksResults>(URL, { params })).data;

export const getSavedDeck = async (id: string) =>
  (await client.get<SavedDeck>(deckUrl(id))).data;

/** The saved id of a deck from a deck site, or null if it isn't saved. */
export const findSavedDeck = async (source: DeckSource, deckId: string) =>
  (
    await client.get<{ id: string | null }>(`${URL}/lookup`, {
      params: { source, deck_id: deckId },
    })
  ).data.id;

export const saveDeck = async (deck: NewDeck) =>
  (await client.post<SaveResult>(URL, deck)).data;

export const editDeck = async (id: string, deck: PastedDeck) =>
  (await client.put<SaveResult>(deckUrl(id), deck)).data;

export const changeDeck = async (id: string, change: DeckChange) =>
  (await client.patch<SavedDeck>(deckUrl(id), change)).data;

/** `hash` is the card list on screen, in case the deck has changed since. */
export const getSavedDeckCombos = async (id: string, hash: string) =>
  (await client.get<Results>(`${deckUrl(id)}/combos`, { params: { hash } }))
    .data;

export const syncDeck = async (id: string) =>
  (
    await client.post<{ id: string; name: string; changed: boolean }>(
      `${deckUrl(id)}/sync`,
    )
  ).data;

export const deleteDeck = async (id: string) => {
  await client.delete(deckUrl(id));
};
