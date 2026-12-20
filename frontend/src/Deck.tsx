import { faTriangleExclamation } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { FC } from "react";
import { Link } from "react-router";
import { isCommanderFormat } from "./DeckFormat";
import { formats } from "./util/moxfield";

interface Props {
  deck: Deck;
}

const formatName = (format: string) =>
  format === "none"
    ? null
    : (formats.find((f) => f.value === format)?.display ?? format);

const pill =
  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold";

export const Deck: FC<Props> = ({ deck }) => {
  const bracket = isCommanderFormat(deck.format)
    ? deck.bracket || deck.autoBracket
    : null;
  const details = [
    formatName(deck.format),
    `${deck.mainboardCount} cards`,
    new Date(deck.lastUpdatedAtUtc).toLocaleDateString(undefined, {
      month: "short",
      year: "numeric",
    }),
  ].filter(Boolean);

  return (
    <Link
      to={`/user/moxfield/${deck.authors[0].userName}/deck/${deck.publicId}`}
      className="group relative flex min-h-40 flex-col justify-end overflow-hidden rounded-xl border border-zinc-700 bg-zinc-950 text-zinc-100 transition duration-200 visited:text-zinc-200 hover:-translate-y-0.5 hover:border-matisse-500 hover:text-white hover:no-underline hover:shadow-lg hover:shadow-black/40"
    >
      {deck.mainCardId && (
        <img
          src={`https://assets.moxfield.net/cards/card-${deck.mainCardId}-art_crop.webp`}
          alt=""
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover object-[center_25%] transition-transform duration-300 group-hover:scale-105"
        />
      )}
      {/* Art shows clean up top and fades to a solid base under the text */}
      <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/80 to-zinc-950/10" />
      <div className="relative flex flex-col gap-2 p-4">
        <p
          className="line-clamp-2 font-serif text-xl font-bold leading-tight [text-shadow:0_1px_3px_rgb(0_0_0/0.8)]"
          title={deck.name}
        >
          {deck.name}
        </p>
        <p className="text-sm text-zinc-300">{details.join(" · ")}</p>
        {(deck.combo_count != null || !!bracket || !deck.isLegal) && (
          <div className="flex flex-wrap gap-1.5">
            {deck.combo_count != null && (
              <span
                className={`${pill} bg-matisse-600 text-zinc-50`}
                title="Combos in this deck"
              >
                {deck.combo_count} {deck.combo_count === 1 ? "combo" : "combos"}
              </span>
            )}
            {!!bracket && (
              <span
                className={`${pill} border border-zinc-600 bg-zinc-900/80 text-zinc-200`}
                title="Commander bracket"
              >
                Bracket {bracket}
              </span>
            )}
            {!deck.isLegal && (
              <span
                className={`${pill} border border-rose-500/50 bg-rose-950/80 text-rose-200`}
              >
                <FontAwesomeIcon icon={faTriangleExclamation} />
                Not legal
              </span>
            )}
          </div>
        )}
      </div>
    </Link>
  );
};
