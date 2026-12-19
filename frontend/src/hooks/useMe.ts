import { useQuery } from "@tanstack/react-query";
import { getMe } from "../services/auth";
import { queryKeys } from "../services/queryKeys";

/** `data` is null when logged out; a failed request (network/5xx) sets
 * `isError` instead so callers can tell it apart from logged out. */
export function useMe() {
  return useQuery({
    queryKey: queryKeys.me,
    queryFn: getMe,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
}
