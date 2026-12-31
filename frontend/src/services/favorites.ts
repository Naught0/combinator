import { API_URL, client } from "./api";

const URL = `${API_URL}/api/me/favorites`;

export interface Favorite {
  kind: "deck" | "user";
  /** a Moxfield username, or "source/id" for a deck */
  value: string;
  title: string | null;
}

export const getFavorites = async () =>
  (await client.get<Favorite[]>(URL)).data;

export const addFavorite = async (favorite: Favorite) => {
  await client.put(URL, favorite);
};

export const removeFavorite = async ({ kind, value }: Favorite) => {
  await client.delete(URL, { params: { kind, value } });
};
