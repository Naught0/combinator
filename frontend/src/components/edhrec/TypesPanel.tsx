import { useMemo } from "react";
import type { DeckInsights, EdhrecCommander } from "@/services/edhrec";
import { cardKey, countTypes } from "@/util/commander";
import { Panel } from "./Panel";

// No lands: a linked deck lists each card once, so its basics can't be counted
const TYPES = [
  ["creature", "Creatures"],
  ["instant", "Instants"],
  ["sorcery", "Sorceries"],
  ["artifact", "Artifacts"],
  ["enchantment", "Enchantments"],
  ["planeswalker", "Planeswalkers"],
] as const;

const Bar = ({ part, className }: { part: number; className: string }) => (
  <div
    className={`h-1.5 min-w-0.5 rounded-full ${className}`}
    style={{ width: `${part * 100}%` }}
  />
);

export function TypesPanel({
  commander,
  insights,
  cards,
  commanders,
}: {
  commander: EdhrecCommander;
  insights: DeckInsights;
  cards: DeckCard[];
  commanders: string[];
}) {
  const yours = useMemo(() => {
    const leaders = new Set(commanders.map(cardKey));
    return countTypes(cards.filter((c) => !leaders.has(cardKey(c.name))));
  }, [cards, commanders]);
  const max = Math.max(
    1,
    ...TYPES.flatMap(([t]) => [yours[t] ?? 0, commander.types[t] ?? 0]),
  );

  return (
    <Panel
      title="Next to the average deck"
      aside={
        <span className="inline-flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-matisse-400" /> Yours
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2 rounded-full bg-zinc-500" /> Average
          </span>
        </span>
      }
    >
      <p className="text-sm text-zinc-300">
        <b className="text-zinc-50">{insights.in_common}</b> of your{" "}
        {insights.deck_size} different cards are regulars in {commander.name}{" "}
        decks
      </p>
      <dl className="flex flex-col gap-2.5 text-sm">
        {TYPES.map(([type, label]) => {
          const mine = yours[type] ?? 0;
          const average = commander.types[type] ?? 0;
          if (!mine && !average) return null;
          return (
            <div key={type} className="flex items-center gap-3">
              <dt className="w-28 shrink-0 text-zinc-300">{label}</dt>
              <dd className="flex min-w-0 flex-1 items-center gap-3">
                <div className="flex min-w-0 flex-1 flex-col gap-1" aria-hidden>
                  <Bar part={mine / max} className="bg-matisse-400" />
                  <Bar part={average / max} className="bg-zinc-500" />
                </div>
                <span className="w-14 shrink-0 text-right tabular-nums">
                  <span className="font-semibold">{mine}</span>
                  <span className="text-zinc-500"> / {average}</span>
                </span>
              </dd>
            </div>
          );
        })}
      </dl>
    </Panel>
  );
}
