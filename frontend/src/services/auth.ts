import type { QueryClient } from "@tanstack/react-query";
import { cachedClient } from "./cachedRequest";

export type Me = {
  id: number;
  username: string;
  avatar_url: string | null;
  created_at: string;
};

const API_URL = import.meta.env.VITE_API_URL;

export const loginUrl = `${API_URL}/api/auth/discord/login`;

export async function getMe(): Promise<Me | null> {
  try {
    const res = await cachedClient.get<Me>(`${API_URL}/api/auth/me`, {
      withCredentials: true,
    });
    return res.data;
  } catch (e) {
    if (axios401(e)) return null;
    throw e;
  }
}

function axios401(e: unknown): boolean {
  return (
    typeof e === "object" &&
    e !== null &&
    "response" in e &&
    (e as { response?: { status?: number } }).response?.status === 401
  );
}

export async function logout(queryClient: QueryClient): Promise<void> {
  await cachedClient.post(
    `${API_URL}/api/auth/logout`,
    {},
    { withCredentials: true },
  );
  await queryClient.invalidateQueries({ queryKey: ["me"] });
}

export async function deleteAccount(queryClient: QueryClient): Promise<void> {
  await cachedClient.delete(`${API_URL}/api/auth/me`, {
    withCredentials: true,
  });
  queryClient.setQueryData(["me"], null);
}
