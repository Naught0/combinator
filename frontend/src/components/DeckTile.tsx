import type { ReactNode } from "react";
import { Link } from "react-router";
import { faTriangleExclamation } from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";

const pill =
  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold";

/** A deck in a grid: its art, name and what's known about it. Knows nothing
 * about where the deck comes from. */
export function DeckTile({
  to,
  name,
  backgroundImage,
  details,
  comboCount,
  bracket,
  illegal,
  actions,
}: {
  to: string;
  name: string;
  backgroundImage?: string | null;
  /** Shown on one line; empty entries are skipped */
  details: (string | null | undefined)[];
  comboCount?: number | null;
  bracket?: number | null;
  illegal?: boolean;
  /** Buttons over the top right corner, outside the tile's link */
  actions?: ReactNode;
}) {
  return (
    <div className="group relative flex min-h-40 transition duration-200 hover:-translate-y-0.5">
      <Link
        to={to}
        className="relative flex w-full flex-col justify-end overflow-hidden rounded-xl border border-zinc-700 bg-zinc-950 text-zinc-100 transition duration-200 visited:text-zinc-200 hover:text-white hover:no-underline group-hover:border-matisse-500 group-hover:shadow-lg group-hover:shadow-black/40"
      >
        {backgroundImage && (
          <img
            src={backgroundImage}
            alt=""
            loading="lazy"
            className="absolute inset-0 h-full w-full object-cover object-[center_25%] transition-transform duration-300 group-hover:scale-105"
          />
        )}
        {/* Art shows clean up top and fades to a solid base under the text */}
        <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/80 to-zinc-950/10" />
        <div
          className={`relative flex flex-col gap-2 p-4 ${actions ? "pt-14" : ""}`}
        >
          <p
            className="line-clamp-2 break-words font-serif text-xl font-bold leading-tight [text-shadow:0_1px_3px_rgb(0_0_0/0.8)]"
            title={name}
          >
            {name}
          </p>
          <p className="text-sm text-zinc-300">
            {details.filter(Boolean).join(" · ")}
          </p>
          {(comboCount != null || !!bracket || illegal) && (
            <div className="flex flex-wrap gap-1.5">
              {comboCount != null && (
                <span
                  className={`${pill} bg-matisse-600 text-zinc-50`}
                  title="Combos in this deck"
                >
                  {comboCount} {comboCount === 1 ? "combo" : "combos"}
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
              {illegal && (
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
      {actions && (
        <div className="absolute right-2 top-2 flex gap-1.5">{actions}</div>
      )}
    </div>
  );
}
