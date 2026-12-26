import { replaceManaSymbols } from "@/manaFontMap";
import { cn } from "@/lib/utils";
import { manaSymbols, type FloatingMana, type Frame } from "./frames";

function Change({ by }: { by: number }) {
  return (
    <span className="inline-block min-w-7 pl-1 font-bold">
      {by !== 0 && `${by > 0 ? "+" : "−"}${Math.abs(by)}`}
    </span>
  );
}

/** More than six of one symbol are written as a number */
function shortSymbols(mana: FloatingMana[]) {
  const symbols = manaSymbols(mana);
  return [...new Set(symbols)]
    .map((s) => {
      const count = symbols.filter((x) => x === s).length;
      return count > 6 ? `${s} ×${count}` : s.repeat(count);
    })
    .join("");
}

/** Floating mana, storm count and life, each only in combos that use it */
export function Totals({
  frames,
  frame,
  previous,
  steps,
  highlighted,
}: {
  frames: Frame[];
  frame: Frame;
  previous: Frame;
  steps: string[];
  highlighted: Set<string>;
}) {
  const usesMana = frames.some((f) => f.mana.length > 0);
  const usesStorm = steps.some((s) => /\bstorm\b/i.test(s));
  const players = Object.keys(frame.life) as Player[];
  if (!usesMana && !usesStorm && !players.length) return null;

  const sources = new Map<string, FloatingMana[]>();
  for (const mana of frame.mana) {
    const key = JSON.stringify([mana.from, mana.only]);
    sources.set(key, [...(sources.get(key) ?? []), mana]);
  }
  // The ring is drawn inside, as the edge of the scrolling area would cut it off
  const box = (id?: string) =>
    cn(
      "rounded-lg px-2 py-1",
      id && highlighted.has(id) && "ring-2 ring-inset ring-yellow-300",
    );

  return (
    <div
      className={cn(
        "flex min-h-9 shrink-0 flex-wrap items-center gap-x-4 gap-y-1 text-sm text-zinc-300",
        // Room for a second row, so the board stays put as mana comes and goes
        usesMana && (usesStorm || players.length > 0) && "max-sm:min-h-[76px]",
      )}
    >
      {usesMana && (
        <div
          className={cn("flex flex-wrap items-baseline gap-x-2", box("mana"))}
        >
          <span>
            Floating mana{" "}
            <strong className="text-base text-zinc-50">
              {frame.mana.length}
            </strong>
            <Change by={frame.mana.length - previous.mana.length} />
          </span>
          {[...sources].map(([key, mana]) => (
            <span key={key}>
              {replaceManaSymbols(shortSymbols(mana))}{" "}
              {mana[0].from ? `from ${mana[0].from}` : "available at the start"}
              {mana[0].only && (
                <strong className="text-hit-pink-200">, {mana[0].only}</strong>
              )}
            </span>
          ))}
        </div>
      )}
      {usesStorm && (
        <span
          className={box()}
          title="Spells cast this turn. Copies are not cast, so they do not count."
        >
          Storm count{" "}
          <strong className="text-base text-zinc-50">{frame.storm}</strong>
          <Change by={frame.storm - previous.storm} />
        </span>
      )}
      {players.length > 0 && (
        <div className="flex gap-2 sm:ml-auto">
          {players.map((who) => {
            const life = frame.life[who] ?? 0;
            const by = life - (previous.life[who] ?? life);
            return (
              <span
                key={who}
                className={cn(
                  box(`life:${who}`),
                  by > 0 && "text-green-400",
                  by < 0 && "text-red-400",
                )}
              >
                <span className="capitalize">{who}</span>{" "}
                <strong className="text-lg">{life}</strong> life
                <Change by={by} />
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}
