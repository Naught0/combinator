import type { ReactNode } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faUpRightFromSquare } from "@fortawesome/free-solid-svg-icons";
import { Hyperlink } from "@/Hyperlink";
import type { EdhrecCommander } from "@/services/edhrec";
import { scryfallImage } from "@/util/commander";
import { SaltBadge } from "./SaltBadge";

const Stat = ({ value, label }: { value: string; label: string }) => (
  <span className="whitespace-nowrap">
    <b className="font-semibold text-zinc-50">{value}</b> {label}
  </span>
);

export function CommanderBanner({
  commander,
  picker,
}: {
  commander: EdhrecCommander;
  picker?: ReactNode;
}) {
  return (
    <section className="relative overflow-hidden rounded-xl border border-zinc-700 bg-zinc-950">
      {commander.id && (
        <img
          src={scryfallImage(commander.id, "art_crop")}
          alt=""
          className="absolute inset-y-0 right-0 h-full w-full object-cover object-[center_25%] sm:w-3/5"
        />
      )}
      {/* The art shows on the right and fades to a solid base under the text */}
      <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/85 to-zinc-950/50 sm:bg-gradient-to-r sm:from-40% sm:via-zinc-950/80 sm:via-60% sm:to-transparent" />
      <div className="relative flex flex-col gap-3 p-4 sm:max-w-[70%] sm:p-5">
        <h2 className="break-words font-serif text-2xl font-bold leading-tight [text-shadow:0_1px_3px_rgb(0_0_0/0.8)] md:text-3xl">
          {commander.name}
        </h2>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-zinc-300">
          {commander.rank != null && (
            <Stat
              value={`#${commander.rank.toLocaleString()}`}
              label="commander"
            />
          )}
          <Stat value={commander.decks.toLocaleString()} label="decks" />
          {commander.salt != null && <SaltBadge salt={commander.salt} />}
        </div>
        {commander.themes.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {commander.themes.map((theme) => (
              <Hyperlink
                key={theme.url}
                href={theme.url}
                title={`${theme.decks.toLocaleString()} decks`}
                className="rounded-full border border-zinc-600 bg-zinc-900/80 px-2.5 py-0.5 text-xs font-semibold text-zinc-200 transition-colors hover:border-matisse-400 hover:text-white hover:no-underline"
              >
                {theme.name}
              </Hyperlink>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Hyperlink
            href={commander.url}
            className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-semibold"
          >
            See it on EDHREC
            <FontAwesomeIcon icon={faUpRightFromSquare} className="h-3 w-3" />
          </Hyperlink>
          {picker}
        </div>
      </div>
    </section>
  );
}
