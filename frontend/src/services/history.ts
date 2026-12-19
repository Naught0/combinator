import { API_URL, client } from "./api";

export type HistoryKind = "deck" | "user" | "url";

export type HistoryEntry = {
  kind: HistoryKind;
  value: string;
  title: string | null;
  source: string | null;
  visited_at: string;
};

export async function getHistory(): Promise<HistoryEntry[]> {
  const res = await client.get<HistoryEntry[]>(`${API_URL}/api/me/history`);
  return res.data;
}

export async function putHistory(entry: {
  kind: HistoryKind;
  value: string;
  title?: string | null;
  source?: string | null;
}): Promise<void> {
  await client.put(`${API_URL}/api/me/history`, entry);
}

export async function deleteHistory(
  kind?: HistoryKind,
  value?: string,
): Promise<void> {
  await client.delete(`${API_URL}/api/me/history`, {
    params: { kind, value },
  });
}
