import { API_URL, client } from "./api";

const URL = `${API_URL}/api/me/users`;

/** A Moxfield user kept under Saved. */
export interface SavedUser {
  name: string;
  saved_at: string;
}

export const getSavedUsers = async () =>
  (await client.get<SavedUser[]>(URL)).data;

export const saveUser = async (name: string) => {
  await client.put(URL, { name });
};

export const removeSavedUser = async (name: string) => {
  await client.delete(URL, { params: { name } });
};
