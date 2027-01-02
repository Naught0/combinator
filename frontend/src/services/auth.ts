import type { QueryClient } from "@tanstack/react-query";
import { API_URL, client, isHttpStatus } from "./api";
import { queryKeys } from "./queryKeys";

export type Me = {
  id: number;
  username: string;
  avatar_url: string | null;
  created_at: string;
};

/** Login link that brings the user back to the page they are on. */
export const getLoginUrl = () => {
  const here = window.location.pathname + window.location.search;
  return `${API_URL}/api/auth/discord/login?next=${encodeURIComponent(here)}`;
};

export async function getMe(): Promise<Me | null> {
  try {
    const res = await client.get<Me>(`${API_URL}/api/auth/me`);
    return res.data;
  } catch (e) {
    if (isHttpStatus(e, 401)) return null;
    throw e;
  }
}

export async function logout(queryClient: QueryClient): Promise<void> {
  await client.post(`${API_URL}/api/auth/logout`, {});
  queryClient.removeQueries({ queryKey: queryKeys.history });
  queryClient.removeQueries({ queryKey: queryKeys.savedDecks });
  queryClient.removeQueries({ queryKey: queryKeys.savedUsers });
  await queryClient.invalidateQueries({ queryKey: queryKeys.me });
}

export async function deleteAccount(queryClient: QueryClient): Promise<void> {
  await client.delete(`${API_URL}/api/auth/me`);
  queryClient.setQueryData(queryKeys.me, null);
  queryClient.removeQueries({ queryKey: queryKeys.savedDecks });
  queryClient.removeQueries({ queryKey: queryKeys.savedUsers });
}
