import { Loading } from "@/Loading";
import { cardKey, scryfallImage } from "@/util/commander";

/** Shown until the first answer, over the commander's art once we know who it is. */
export function EdhrecLoading({
  commanders,
  cards,
}: {
  commanders: string[];
  cards: DeckCard[];
}) {
  const id =
    commanders.length > 0 &&
    cards.find((c) => cardKey(c.name) === cardKey(commanders[0]))?.id;
  return (
    <div
      role="status"
      className="relative flex min-h-64 items-center justify-center overflow-hidden rounded-xl border border-zinc-700 bg-zinc-950 p-6 sm:min-h-80"
    >
      {id && (
        <>
          <img
            src={scryfallImage(id, "art_crop")}
            alt=""
            className="absolute inset-0 h-full w-full object-cover object-[center_25%]"
          />
          <div className="absolute inset-0 bg-zinc-950/70" />
        </>
      )}
      <Loading
        className="relative font-serif font-bold [text-shadow:0_1px_3px_rgb(0_0_0/0.8)]"
        message={
          commanders.length > 0
            ? `Loading EDHREC data for ${commanders.join(" + ")}`
            : "Loading EDHREC data"
        }
      />
    </div>
  );
}
