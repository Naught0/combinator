import { useMemo, useState } from "react";
import { Link } from "react-router";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCircleNotch,
  faPlus,
  faUpRightFromSquare,
} from "@fortawesome/free-solid-svg-icons";
import { HoverableCard } from "@/HoverableCard";
import { Hyperlink } from "@/Hyperlink";
import { useDeckEditorContext } from "@/hooks/useDeckEditor";
import type { PlayedCard } from "@/services/edhrec";
import { cardNameToImageSrc } from "@/services/scryfall";
import { comboResults, type ComboCard } from "@/util/comboInsights";
import { cardKey, scryfallImage } from "@/util/commander";
import { Label } from "../ui/label";
import { SegmentedControl } from "../ui/segmented-control";
import { Switch } from "../ui/switch";
import { ComboPreview } from "./ComboPreview";
import { Panel } from "./Panel";
import { SaltBadge } from "./SaltBadge";

const SHOWN = 6;
type View = "combos" | "fit";

/** Most played with this commander first, and cards without a percentage last */
const byShare = (a?: PlayedCard, b?: PlayedCard) =>
  (b?.share ?? -1) - (a?.share ?? -1);

const moreLink =
  "inline-flex h-9 w-fit items-center gap-2 self-center whitespace-nowrap rounded-full border border-zinc-700 bg-zinc-800/80 px-4 text-sm font-semibold text-zinc-200 transition-colors hover:border-matisse-400 hover:bg-matisse-600/20 hover:text-white hover:no-underline";

interface Upgrade {
  name: string;
  combos: AlmostIncluded[];
  played?: PlayedCard;
  salt?: number;
}

function UpgradeTile({
  card,
  cards,
  compared,
}: {
  card: Upgrade;
  /** The deck's cards */
  cards: DeckCard[];
  /** We know what other decks with this commander play */
  compared: boolean;
}) {
  const editor = useDeckEditorContext();
  const adding = !!editor?.isPending(card.name);
  const { played, combos, salt } = card;
  const id = played?.id;
  return (
    <li className="flex min-w-0 items-stretch overflow-hidden rounded-xl border border-zinc-700 bg-zinc-900">
      <div className="relative w-20 shrink-0 bg-zinc-800 sm:w-24">
        <img
          src={
            id
              ? scryfallImage(id, "art_crop")
              : cardNameToImageSrc(card.name, "art_crop")
          }
          alt=""
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover"
        />
      </div>
      <div className="flex min-w-0 flex-1 flex-col items-start justify-center gap-1.5 px-3 py-2.5">
        <HoverableCard
          cardName={card.name}
          image={id ? scryfallImage(id, "normal") : undefined}
          className="block max-w-full truncate font-serif text-base font-bold"
        />
        {combos.length > 0 && (
          <p className="line-clamp-2 text-xs text-zinc-300">
            {comboResults(combos).slice(0, 2).join(", ")}
          </p>
        )}
        {compared && (
          <p className="text-xs text-zinc-400">
            {played?.share != null
              ? `In ${Math.round(played.share * 100)}% of decks with this commander`
              : "Not a usual pick for this commander"}
          </p>
        )}
        {(combos.length > 0 || salt != null) && (
          <div className="flex flex-wrap items-center gap-1.5">
            {combos.length > 0 && (
              <ComboPreview
                cardName={card.name}
                combos={combos}
                cards={cards}
              />
            )}
            {salt != null && <SaltBadge salt={salt} />}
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

/** Cards to add: ones that complete combos, or ones that suit the commander. */
export function Upgrades({
  completers,
  played,
  scores,
  cards,
  commanderUrl,
  addOneLink,
}: {
  completers: ComboCard[];
  played: PlayedCard[];
  /** Salt by card key */
  scores: Record<string, number>;
  cards: DeckCard[];
  /** Its EDHREC page; without one there are only combos to go by */
  commanderUrl?: string;
  addOneLink: string;
}) {
  const [picked, setPicked] = useState<View>();
  const [skipSalty, setSkipSalty] = useState(false);
  const view =
    commanderUrl &&
    (picked ?? (completers.length > 0 ? "combos" : "fit")) === "fit"
      ? "fit"
      : "combos";

  const upgrades = useMemo(() => {
    const deck = new Set(cards.map((c) => cardKey(c.name)));
    const known = new Map(played.map((c) => [cardKey(c.name), c]));
    const combos = new Map(completers.map((c) => [cardKey(c.name), c.combos]));
    const upgrade = (name: string): Upgrade => {
      const key = cardKey(name);
      return {
        name,
        combos: combos.get(key) ?? [],
        played: known.get(key),
        salt: scores[key],
      };
    };
    const list =
      view === "combos"
        ? completers
            .map((c) => upgrade(c.name))
            .sort(
              (a, b) =>
                byShare(a.played, b.played) ||
                b.combos.length - a.combos.length,
            )
        : played
            .filter((c) => !deck.has(cardKey(c.name)))
            .sort(
              (a, b) => byShare(a, b) || (b.synergy ?? 0) - (a.synergy ?? 0),
            )
            .map((c) => upgrade(c.name));
    return list
      .filter((c) => !skipSalty || c.salt === undefined)
      .slice(0, SHOWN);
  }, [cards, played, completers, scores, view, skipSalty]);

  return (
    <Panel
      title="Cards to consider"
      aside={
        view === "combos"
          ? "One card that completes a combo you nearly have"
          : "Most played with this commander"
      }
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        {commanderUrl && (
          <SegmentedControl<View>
            size="sm"
            value={view}
            onChange={setPicked}
            items={[
              { value: "combos", label: "Completes combos" },
              { value: "fit", label: "Best fit" },
            ]}
          />
        )}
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
      {upgrades.length === 0 ? (
        <p className="py-4 text-center text-sm text-zinc-400">
          {view === "combos"
            ? "No single card completes a combo here"
            : "Nothing to suggest here"}
        </p>
      ) : (
        <ul className="grid list-none grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {upgrades.map((card) => (
            <UpgradeTile
              key={card.name}
              card={card}
              cards={cards}
              compared={!!commanderUrl}
            />
          ))}
        </ul>
      )}
      {view === "fit" && commanderUrl ? (
        <Hyperlink href={commanderUrl} className={moreLink}>
          See more on EDHREC
          <FontAwesomeIcon icon={faUpRightFromSquare} className="h-3 w-3" />
        </Hyperlink>
      ) : (
        completers.length > SHOWN && (
          <Link to={addOneLink} className={moreLink}>
            See every combo in Add 1
          </Link>
        )
      )}
    </Panel>
  );
}
