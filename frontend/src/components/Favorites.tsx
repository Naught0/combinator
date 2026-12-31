import { useState } from "react";
import { Link } from "react-router";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faStar, faUser, faXmark } from "@fortawesome/free-solid-svg-icons";
import { useFavorites, useSetFavorite } from "@/hooks/useFavorites";
import { useMe } from "@/hooks/useMe";
import type { Favorite } from "@/services/favorites";
import { DeckSiteIcon } from "./DeckSiteIcon";

// Fits a few rows; the rest are a click away
const COLLAPSED_COUNT = 10;

const favoritePath = ({ kind, value }: Favorite) => {
  if (kind === "user") return `/user/moxfield/${encodeURIComponent(value)}`;
  const [source, id] = value.split("/");
  return source === "paste"
    ? `/my-decks/${encodeURIComponent(id)}`
    : `/deck/${source}/${encodeURIComponent(id)}`;
};

function FavoriteChip({ favorite }: { favorite: Favorite }) {
  const setFavorite = useSetFavorite();
  const name = favorite.title || favorite.value;
  return (
    <li className="flex h-10 min-w-0 max-w-full items-center rounded-full border border-zinc-700 bg-zinc-900/60 transition-colors hover:border-zinc-500">
      <Link
        to={favoritePath(favorite)}
        title={name}
        className="flex h-full min-w-0 items-center gap-2 rounded-l-full pl-3 pr-1 text-sm text-zinc-200 visited:text-zinc-200 hover:text-white hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300"
      >
        {favorite.kind === "user" ? (
          <FontAwesomeIcon icon={faUser} className="shrink-0 text-zinc-400" />
        ) : (
          <DeckSiteIcon source={favorite.value.split("/")[0] as DeckSource} />
        )}
        <span className="truncate sm:max-w-56">{name}</span>
      </Link>
      <button
        type="button"
        aria-label={`Remove ${name} from favorites`}
        title="Remove from favorites"
        className="flex h-full w-9 shrink-0 items-center justify-center rounded-r-full text-xs text-zinc-500 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300"
        onClick={() => setFavorite.mutate({ favorite, on: false })}
      >
        <FontAwesomeIcon icon={faXmark} />
      </button>
    </li>
  );
}

/** The home page's shortcuts to favorite users and decks. */
export function Favorites() {
  const { data: me } = useMe();
  const { data: favorites } = useFavorites();
  const [expanded, setExpanded] = useState(false);
  if (!me || !favorites?.length) return null;

  const shown = expanded ? favorites : favorites.slice(0, COLLAPSED_COUNT);
  return (
    <section
      aria-labelledby="favorites-title"
      className="flex flex-col gap-3 rounded-2xl border border-zinc-700 bg-zinc-800/80 px-5 py-4 shadow-xl shadow-black/30 ring-1 ring-inset ring-white/5 sm:px-6"
    >
      <div className="flex items-center justify-between gap-3">
        <h2
          id="favorites-title"
          className="flex items-center gap-2 font-serif text-lg font-bold leading-tight sm:text-xl"
        >
          <FontAwesomeIcon icon={faStar} className="text-sm text-amber-300" />
          Favorites
        </h2>
        {favorites.length > COLLAPSED_COUNT && (
          <button
            type="button"
            className="text-sm text-zinc-400 underline underline-offset-2 hover:text-zinc-200"
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? "Show less" : `Show all ${favorites.length}`}
          </button>
        )}
      </div>
      <ul className="flex flex-wrap gap-2">
        {shown.map((f) => (
          <FavoriteChip key={`${f.kind}:${f.value}`} favorite={f} />
        ))}
      </ul>
    </section>
  );
}
