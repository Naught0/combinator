import { API_URL, client } from "./api";

/** Settings by their localStorage key; only ones that were ever changed */
export type SavedSettings = Record<string, unknown>;

export async function getSettings(): Promise<SavedSettings> {
  const res = await client.get<SavedSettings>(`${API_URL}/api/me/settings`);
  return res.data;
}

/** Saves these and leaves the account's other settings as they are */
export async function patchSettings(changes: SavedSettings): Promise<void> {
  await client.patch(`${API_URL}/api/me/settings`, changes);
}
