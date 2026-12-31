import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { errorDetail } from "@/services/api";
import {
  addFavorite,
  getFavorites,
  removeFavorite,
  type Favorite,
} from "@/services/favorites";
import { queryKeys } from "@/services/queryKeys";
import { useMe } from "./useMe";

/** Usernames ignore case; deck ids don't. */
export const isSameFavorite = (
  a: Pick<Favorite, "kind" | "value">,
  b: Pick<Favorite, "kind" | "value">,
) =>
  a.kind === b.kind &&
  (a.kind === "user"
    ? a.value.toLowerCase() === b.value.toLowerCase()
    : a.value === b.value);

export function useFavorites() {
  const { data: me } = useMe();
  return useQuery({
    queryKey: queryKeys.favorites,
    queryFn: getFavorites,
    enabled: !!me,
    staleTime: 0,
  });
}

/** Adds or removes a favorite, showing the change before the server answers. */
export function useSetFavorite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ favorite, on }: { favorite: Favorite; on: boolean }) =>
      on ? addFavorite(favorite) : removeFavorite(favorite),
    onMutate: async ({ favorite, on }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.favorites });
      queryClient.setQueryData<Favorite[]>(queryKeys.favorites, (old = []) => {
        const others = old.filter((f) => !isSameFavorite(f, favorite));
        return on ? [favorite, ...others] : others;
      });
    },
    onError: (e) => toast.error(errorDetail(e, "Couldn't update favorites")),
    // also puts back a change that failed
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: queryKeys.favorites }),
  });
}
