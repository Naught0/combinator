import axios from "axios";

export const API_URL = import.meta.env.VITE_API_URL;

export const client = axios.create({ withCredentials: true });

export const isHttpStatus = (e: unknown, status: number): boolean =>
  axios.isAxiosError(e) && e.response?.status === status;
