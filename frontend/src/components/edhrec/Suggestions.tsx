import { useMemo, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCircleNotch, faPlus } from "@fortawesome/free-solid-svg-icons";
import { HoverableCard } from "@/HoverableCard";
import { useDeckEditorContext } from "@/hooks/useDeckEditor";
import type { Suggestion } from "@/services/edhrec";
import { cardKey, scryfallImage } from "@/util/commander";
import { ActionButton } from "../ui/action-button";
import { Label } from "../ui/label";
import { SegmentedControl } from "../ui/segmented-control";
import { Switch } from "../ui/switch";
import { Panel } from "./Panel";
import { SaltBadge } from "./SaltBadge";

const PAGE = 12;
type View = "fit" | "popular" | "new" | "combos";

const EXPLAINED: Record<View, string> = {
  fit: "Played with this commander far more than elsewhere",
  popular: "In the most decks with this commander",
  new: "Recent cards finding a home here",
  combos: "One card away from a combo in your deck",
};

const percent = (n: number) => `${Math.round(n * 100)}%`;

function SuggestionTile({
  card,
  combos,
}: {
  card: Suggestion;
  combos: number;
}) {
  const editor = useDeckEditorContext();
  const adding = !!editor?.isPending(card.name);
  const synergy = Math.round((card.synergy ?? 0) * 100);
  return (
    <li className="flex min-w-0 items-stretch overflow-hidden rounded-xl border border-zinc-700 bg-zinc-900 transition-colors hover:border-zinc-500">
      <div className="w-20 shrink-0 bg-zinc-800 sm:w-24">
        {card.id && (
          <img
            src={scryfallImage(card.id, "art_crop")}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover"
          />
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5 px-3 py-2.5">
        <HoverableCard
          cardName={card.name}
          image={card.id ? scryfallImage(card.id, "normal") : undefined}
          className="block min-w-0 truncate font-serif text-base font-bold"
        />
        <p className="text-xs text-zinc-400">
          {card.share != null && <>In {percent(card.share)} of decks</>}
          {synergy !== 0 && (
            <span className="whitespace-nowrap">
              {" · "}
              {synergy > 0 ? "+" : "−"}
              {Math.abs(synergy)}% synergy
            </span>
          )}
        </p>
        {(combos > 0 || card.salt != null) && (
          <div className="flex flex-wrap gap-1.5">
            {combos > 0 && (
              <span className="inline-flex items-center rounded-full bg-matisse-600 px-2 py-0.5 text-xs font-semibold text-zinc-50">
                +{combos} {combos === 1 ? "combo" : "combos"}
              </span>
            )}
            {card.salt != null && <SaltBadge salt={card.salt} />}
          </div>
        )}
      </div>
      {editor && (
        <button
          type="button"
          aria-label={`Add ${card.name} to the deck`}
          disabled={adding}
          onClick={() => editor.setQuantity(card.name, 1)}
          className="flex w-11 shrink-0 items-center justify-center border-l border-zinc-700 text-matisse-200 transition-colors hover:bg-matisse-600 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-zinc-300 disabled:opacity-60"
        >
          <FontAwesomeIcon
            icon={adding ? faCircleNotch : faPlus}
            spin={adding}
          />
        </button>
      )}
    </li>
  );
}

export function Suggestions({
  suggestions,
  comboCounts,
}: {
  suggestions: Suggestion[];
  /** Card key → how many combos adding it completes */
  comboCounts: Map<string, number>;
}) {
  const [view, setView] = useState<View>("fit");
  const [skipSalty, setSkipSalty] = useState(false);
  const [shown, setShown] = useState(PAGE);

  const cards = useMemo(() => {
    const combos = (c: Suggestion) => comboCounts.get(cardKey(c.name)) ?? 0;
    const by = (value: (c: Suggestion) => number) =>
      [...suggestions].sort((a, b) => value(b) - value(a));
    const sorted = {
      fit: () => by((c) => c.synergy ?? 0),
      popular: () => by((c) => c.share ?? 0),
      new: () => by((c) => c.share ?? 0).filter((c) => c.lists.includes("new")),
      combos: () => by(combos).filter((c) => combos(c) > 0),
    }[view]();
    return skipSalty ? sorted.filter((c) => c.salt == null) : sorted;
  }, [suggestions, comboCounts, view, skipSalty]);

  return (
    <Panel title="Cards to consider" aside={EXPLAINED[view]}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <SegmentedControl<View>
          size="sm"
          // tighter on phones, or the four don't fit in 360px
          className="[&>button]:px-2 sm:[&>button]:px-3"
          value={view}
          onChange={(v) => {
            setView(v);
            setShown(PAGE);
          }}
          items={[
            { value: "fit", label: "Best fit" },
            { value: "popular", label: "Popular" },
            { value: "new", label: "New" },
            { value: "combos", label: "Combos" },
          ]}
        />
        <div className="flex items-center gap-2">
          <Switch
            id="skipSalty"
            checked={skipSalty}
            onCheckedChange={setSkipSalty}
          />
          <Label
            htmlFor="skipSalty"
            className="cursor-pointer text-sm text-zinc-300"
          >
            Skip salty cards
          </Label>
        </div>
      </div>
      {cards.length === 0 ? (
        <p className="py-4 text-center text-sm text-zinc-400">
          {view === "combos"
            ? "None of EDHREC's picks complete a combo here. The Add 1 tab has every card that does"
            : "Nothing to suggest here"}
        </p>
      ) : (
        <ul className="grid list-none grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {cards.slice(0, shown).map((card) => (
            <SuggestionTile
              key={card.name}
              card={card}
              combos={comboCounts.get(cardKey(card.name)) ?? 0}
            />
          ))}
        </ul>
      )}
      {cards.length > shown && (
        <ActionButton
          icon={faPlus}
          className="self-center"
          onClick={() => setShown(shown + PAGE)}
        >
          Show more
        </ActionButton>
      )}
    </Panel>
  );
}
