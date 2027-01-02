import axios from "axios";

export const API_URL = import.meta.env.VITE_API_URL;

export const client = axios.create({ withCredentials: true });

export const isHttpStatus = (e: unknown, status: number): boolean =>
  axios.isAxiosError(e) && e.response?.status === status;

/** The server's own explanation of a failed request, when it gave one. */
export const errorDetail = (e: unknown, fallback: string): string => {
  const detail = axios.isAxiosError(e) ? e.response?.data?.detail : undefined;
  return typeof detail === "string" ? detail : fallback;
};
