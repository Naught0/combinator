import type { ComboCard } from "@/util/comboInsights";
import { cardKey } from "@/util/commander";
import { CardMeter } from "./CardMeter";
import { Panel } from "./Panel";

const SHOWN = 6;

/** The cards the deck's combos lean on. */
export function ComboCore({
  pieces,
  total,
  cards,
}: {
  pieces: ComboCard[];
  /** Combos in the deck */
  total: number;
  cards: DeckCard[];
}) {
  const images = new Map(cards.map((c) => [cardKey(c.name), c.image]));
  const [top] = pieces;
  const lost = top?.combos.length ?? 0;
  return (
    <Panel
      title="Combo core"
      aside={total > 0 && `${total} ${total === 1 ? "combo" : "combos"}`}
    >
      {top ? (
        <>
          <p className="text-sm text-zinc-300">
            {lost > 1 ? (
              <>
                Lose <b className="text-zinc-50">{top.name}</b> and{" "}
                {lost === total ? "every combo goes" : `${lost} combos go`} with
                it
              </>
            ) : (
              "No single card holds your combos together"
            )}
          </p>
          <ul className="flex list-none flex-col gap-2.5">
            {pieces.slice(0, SHOWN).map((piece) => (
              <CardMeter
                key={piece.name}
                name={piece.name}
                image={images.get(cardKey(piece.name))}
                value={`${piece.combos.length} of ${total}`}
                part={piece.combos.length / total}
                barClassName="bg-matisse-400"
              />
            ))}
          </ul>
        </>
      ) : (
        <p className="text-sm text-zinc-300">No combos in this deck yet</p>
      )}
    </Panel>
  );
}
