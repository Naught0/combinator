import { cachedClient } from "./cachedRequest";

const API_URL = import.meta.env.VITE_API_URL;

export type HistoryKind = "deck" | "user" | "url";

export type HistoryEntry = {
  kind: HistoryKind;
  value: string;
  title: string | null;
  source: string | null;
  visited_at: string;
};

export async function getHistory(kind?: HistoryKind): Promise<HistoryEntry[]> {
  const res = await cachedClient.get<HistoryEntry[]>(
    `${API_URL}/api/me/history`,
    { params: kind ? { kind } : undefined, withCredentials: true },
  );
  return res.data;
}

export async function putHistory(entry: {
  kind: HistoryKind;
  value: string;
  title?: string | null;
  source?: string | null;
}): Promise<void> {
  await cachedClient.put(`${API_URL}/api/me/history`, entry, {
    withCredentials: true,
  });
}

export async function deleteHistory(
  kind?: HistoryKind,
  value?: string,
): Promise<void> {
  await cachedClient.delete(`${API_URL}/api/me/history`, {
    params: { kind, value },
    withCredentials: true,
  });
}
