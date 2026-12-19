import { API_URL, client as cachedClient, isHttpStatus } from "./api";

const seg = encodeURIComponent;

export const getMoxfieldUserExists = async (userName: string) => {
  await cachedClient.head(
    `${API_URL}/api/user/moxfield/${seg(userName)}/exists`,
  );
  return true;
};

export const getMoxfieldUserData = async (
  body: Record<string, string | string[]>,
  live = false,
) => {
  const { data } = await cachedClient.post<MoxfieldDecksResults>(
    API_URL + "/api/user" + (live ? "?live=1" : ""),
    body,
  );
  return data;
};

export const getDeckById = async (source: DeckSource, id: string) => {
  const { data } = await cachedClient.get<DeckData>(
    `${API_URL}/api/deck/${seg(source)}/${seg(id)}`,
  );
  return data;
};

export const refreshDeck = async (source: DeckSource, id: string) => {
  const { data } = await cachedClient.post<DeckData>(
    `${API_URL}/api/deck/${seg(source)}/${seg(id)}/refresh`,
  );
  return data;
};

export const getCachedDeck = async (source: DeckSource, id: string) => {
  const { data } = await cachedClient.get<DeckData>(
    `${API_URL}/api/deck/${seg(source)}/${seg(id)}/cached`,
  );
  return data;
};

export const parseDeckUrl = async (url: string): Promise<DeckData> => {
  const { data } = await cachedClient.get<DeckData>(
    API_URL + "/api/deck/parse_url",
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
    API_URL + "/api/combo",
    json,
    {
      headers: { "Content-Type": "application/json" },
    },
  );
  return data;
};

export const getCardData = async (cards: string[]): Promise<CardResponse> => {
  const { data } = await cachedClient.post<CardResponse>(
    API_URL + "/api/card/search",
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
  }>(`${API_URL}/api/deck/${seg(source)}/${seg(id)}/meta`, { sig });
  return data;
};

export const getStoredCombos = async (
  hash: string,
): Promise<Results | null> => {
  try {
    const { data } = await cachedClient.get<Results>(
      `${API_URL}/api/combos/${seg(hash)}`,
    );
    return data;
  } catch (e) {
    if (isHttpStatus(e, 404)) return null;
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
  scope: ScanScope | null;
}

/** "commander" scans only Commander decks; "all" scans every format. */
export type ScanScope = "all" | "commander";

/** `fmt` is the format being viewed; pending counts only its decks */
export const getIndexStatus = async (userName: string, fmt: string) => {
  const { data } = await cachedClient.get<IndexStatus>(
    `${API_URL}/api/user/moxfield/${seg(userName)}/index`,
    { params: { fmt } },
  );
  return data;
};

export interface MyIndexJob {
  running: boolean;
  user_name?: string;
  total?: number;
  done?: number;
  failed?: number;
}

/** The scan the logged-in user has running, if any. */
export const getMyIndex = async () => {
  const { data } = await cachedClient.get<MyIndexJob>(
    `${API_URL}/api/me/index`,
  );
  return data;
};

export const startIndex = async (
  userName: string,
  scope: ScanScope = "all",
) => {
  const { data } = await cachedClient.post<IndexStatus>(
    `${API_URL}/api/user/moxfield/${seg(userName)}/index?scope=${scope}`,
    null,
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
    `${API_URL}/api/user/moxfield/${seg(userName)}/refresh`,
    null,
  );
  return data;
};
