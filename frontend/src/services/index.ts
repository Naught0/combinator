import type { AxiosError } from "axios";
import { cachedClient } from "./cachedRequest";

export const getMoxfieldUserExists = async (userName: string) => {
  await cachedClient.head<boolean>(
    `${import.meta.env.VITE_API_URL}/api/user/moxfield/${userName}/exists`,
  );
  return true;
};

export const getMoxfieldUserData = async (
  body: Record<string, string | string[]>,
) => {
  const { data } = await cachedClient.post<MoxfieldDecksResults>(
    import.meta.env.VITE_API_URL + "/api/user",
    body,
  );
  return data;
};

export const getDeckById = async (source: DeckSource, id: string) => {
  const { data } = await cachedClient.get<DeckData>(
    `${import.meta.env.VITE_API_URL}/api/deck/${source}/${id}`,
  );
  return data;
};

export const parseDeckUrl = async (url: string): Promise<DeckData> => {
  const { data } = await cachedClient.get<DeckData>(
    import.meta.env.VITE_API_URL + "/api/deck/parse_url",
    {
      params: { url },
    },
  );
  return data;
};

type Card = {
  card: string;
  quantity: number;
};

export const getComboData = async (json: {
  main: Card[];
  commanders: Card[];
}): Promise<Results> => {
  const { data } = await cachedClient.post<Results>(
    import.meta.env.VITE_API_URL + "/api/combo",
    json,
    {
      headers: { "Content-Type": "application/json" },
    },
  );
  return data;
};

export const getCardData = async (cards: string[]): Promise<CardResponse> => {
  const { data } = await cachedClient.post<CardResponse>(
    import.meta.env.VITE_API_URL + "/api/card/search",
    { cards },
    {
      headers: { "Content-Type": "application/json" },
    },
  );
  return data;
};

export const postDeckMeta = async (
  source: DeckSource,
  id: string,
  sig: string,
) => {
  const { data } = await cachedClient.post<{
    combo_count: number;
    game_changer_count: number;
    hash: string;
    cached: boolean;
  }>(
    `${import.meta.env.VITE_API_URL}/api/deck/${source}/${id}/meta`,
    { sig },
    { withCredentials: true },
  );
  return data;
};

export const getStoredCombos = async (hash: string): Promise<Results | null> => {
  try {
    const { data } = await cachedClient.get<Results>(
      `${import.meta.env.VITE_API_URL}/api/combos/${hash}`,
    );
    return data;
  } catch (e) {
    if ((e as AxiosError).response?.status === 404) return null;
    throw e;
  }
};

export interface IndexStatus {
  status: "none" | "running" | "done" | "failed";
  total: number;
  done: number;
  failed: number;
  pending: number;
  locked_until: number | null;
  enabled: boolean;
}

export const getIndexStatus = async (userName: string) => {
  const { data } = await cachedClient.get<IndexStatus>(
    `${import.meta.env.VITE_API_URL}/api/user/moxfield/${userName}/index`,
  );
  return data;
};

export const startIndex = async (userName: string) => {
  const { data } = await cachedClient.post<IndexStatus>(
    `${import.meta.env.VITE_API_URL}/api/user/moxfield/${userName}/index`,
    null,
    { withCredentials: true },
  );
  return data;
};

export interface RefreshResult {
  checked: boolean;
  changed: number;
  new: number;
  retry_after: number;
}

export const refreshUserDecks = async (userName: string) => {
  const { data } = await cachedClient.post<RefreshResult>(
    `${import.meta.env.VITE_API_URL}/api/user/moxfield/${userName}/refresh`,
    null,
    { withCredentials: true },
  );
  return data;
};
