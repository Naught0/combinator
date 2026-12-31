import { Link } from "react-router";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowRight, faBookmark } from "@fortawesome/free-solid-svg-icons";
import { useMe } from "@/hooks/useMe";
import { useSavedDecks } from "@/hooks/useSavedDecks";

const SHOWN = { pageSize: "3" };
// How each card in the little fan of deck art sits, front one last
const FAN = [
  "-rotate-12 -translate-x-1 translate-y-1",
  "-rotate-2",
  "rotate-6 translate-x-1 translate-y-0.5",
];

/** The home page's way into My Decks. Shows only when logged in. */
export function MyDecksLink() {
  const { data: me } = useMe();
  const { data } = useSavedDecks(SHOWN);
  if (!me) return null;

  const total = data?.totalResults;
  const art = (data?.data ?? []).flatMap((d) => (d.art ? [d.art] : []));

  return (
    <Link
      to="/my-decks"
      className="group relative flex items-center gap-4 overflow-hidden rounded-2xl border border-zinc-700 bg-zinc-800/80 px-5 py-4 text-zinc-100 shadow-xl shadow-black/30 ring-1 ring-inset ring-white/5 transition-colors visited:text-zinc-100 hover:border-hit-pink-300/60 hover:text-white hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-300 sm:px-6"
    >
      {art[0] && (
        <>
          <img
            src={art[0]}
            alt=""
            className="absolute inset-0 h-full w-full object-cover object-[center_30%] opacity-25 transition duration-300 group-hover:scale-105 group-hover:opacity-40"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-zinc-800 via-zinc-800/85 to-zinc-800/30" />
        </>
      )}
      <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-hit-pink-300/15 text-hit-pink-300 ring-1 ring-inset ring-hit-pink-300/30">
        <FontAwesomeIcon icon={faBookmark} />
      </span>
      <span className="relative flex min-w-0 flex-1 flex-col">
        <span className="font-serif text-lg font-bold leading-tight sm:text-xl">
          My Decks
        </span>
        <span className="truncate text-sm text-zinc-300">
          {total
            ? `${total} saved deck${total === 1 ? "" : "s"}`
            : "Save links and card lists in one place"}
        </span>
      </span>
      {art.length > 1 && (
        <span aria-hidden className="relative hidden shrink-0 sm:flex">
          {art.map((src, i) => (
            <img
              key={i}
              src={src}
              alt=""
              className={`h-12 w-10 rounded-md border border-zinc-600 object-cover shadow-md shadow-black/50 transition-transform duration-200 group-hover:-translate-y-0.5 ${i ? "-ml-4" : ""} ${FAN[i]}`}
            />
          ))}
        </span>
      )}
      <FontAwesomeIcon
        icon={faArrowRight}
        className="relative shrink-0 text-zinc-400 transition group-hover:translate-x-1 group-hover:text-hit-pink-300"
      />
    </Link>
  );
}
