import { faStar as faFavorited } from "@fortawesome/free-solid-svg-icons";
import { faStar } from "@fortawesome/free-regular-svg-icons";
import {
  isSameFavorite,
  useFavorites,
  useSetFavorite,
} from "@/hooks/useFavorites";
import { useMe } from "@/hooks/useMe";
import { getLoginUrl } from "@/services/auth";
import type { Favorite } from "@/services/favorites";
import { ActionButton } from "./ui/action-button";

/** Stars a user or deck, which puts it on the home page. */
export function FavoriteButton(favorite: Favorite) {
  const { data: me } = useMe();
  const { data: favorites } = useFavorites();
  const setFavorite = useSetFavorite();

  // Still finding out whether they're logged in, or have it favorited
  if (me === undefined || (me && !favorites)) return null;

  const on = !!me && !!favorites?.some((f) => isSameFavorite(f, favorite));
  const label = !me
    ? "Log in to favorite"
    : on
      ? "Remove from favorites"
      : "Add to favorites";
  return (
    <ActionButton
      icon={on ? faFavorited : faStar}
      className={
        on
          ? "border-amber-300/60 bg-amber-300/10 text-amber-300 hover:border-amber-300 hover:bg-amber-300/20 hover:text-amber-200"
          : undefined
      }
      aria-label={label}
      title={label}
      disabled={setFavorite.isPending}
      onClick={() =>
        me
          ? setFavorite.mutate({ favorite, on: !on })
          : window.location.assign(getLoginUrl())
      }
    />
  );
}
