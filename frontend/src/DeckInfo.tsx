import {
  faShare,
  faSpinner,
  faUpRightFromSquare,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { Link } from "react-router";
import { Hyperlink } from "./Hyperlink";
import { toast } from "sonner";
import { Button } from "./components/ui/button";
import { Badge } from "./components/ui/badge";
import { formats } from "./util/moxfield";
import { isCommanderFormat } from "./DeckFormat";
import { HoverableCard } from "./HoverableCard";
import { GameChangerBadge } from "./components/GameChangerBadge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./components/ui/select";

export const DeckInfo = ({
  meta,
  cards,
  formatEditable,
  onFormatChange,
  ownerLink,
  updating,
}: {
  meta: DeckMeta;
  cards?: DeckCard[];
  formatEditable?: boolean;
  onFormatChange?: (format: string | null) => void;
  ownerLink?: { to: string; label: string };
  updating?: boolean;
}) => {
  const gameChangers = isCommanderFormat(meta.format)
    ? (cards ?? []).filter((c) => c.game_changer)
    : [];
  const doShareUrl = () => {
    navigator.clipboard.writeText(window.location.href);
    toast.success("Copied link to clipboard", {
      richColors: true,
      dismissible: true,
      closeButton: true,
    });
  };

  return (
    <div className="flex flex-col">
      <div className="flex flex-grow flex-col items-start gap-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className="font-serif text-3xl font-black md:text-4xl">
            {meta.name}
          </h1>
          {updating && (
            <span
              role="status"
              className="inline-flex items-center gap-1.5 rounded-full bg-zinc-800 px-3 py-1 text-xs text-zinc-300"
            >
              <FontAwesomeIcon icon={faSpinner} spin />
              Updating
            </span>
          )}
        </div>
        {(meta.format || meta.url || formatEditable || ownerLink) && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {formatEditable && (
              <Select
                value={meta.format ?? "none"}
                onValueChange={(v) => onFormatChange?.(v === "none" ? null : v)}
              >
                <SelectTrigger
                  className="h-8 w-52 text-xs"
                  aria-label="Deck format"
                >
                  <SelectValue placeholder="Choose format" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No format selected</SelectItem>
                  {formats
                    .filter((f) => f.value !== "any" && f.value !== "none")
                    .map((f) => (
                      <SelectItem key={f.value} value={f.value}>
                        {f.display}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            )}
            {!formatEditable && meta.format && (
              <Badge className="rounded-full border-zinc-600 bg-zinc-700 px-3 py-0.5 text-xs font-semibold capitalize text-zinc-100">
                {meta.format.replace(/_/g, " ")}
              </Badge>
            )}
            {ownerLink && (
              <Link
                to={ownerLink.to}
                className="text-sm text-zinc-400 hover:text-zinc-200"
              >
                {ownerLink.label}
              </Link>
            )}
            {meta.url && (
              <Hyperlink
                href={meta.url}
                className="inline-flex items-center gap-1 text-sm text-zinc-400 hover:text-zinc-200"
              >
                View deck on {new URL(meta.url).hostname}
                <FontAwesomeIcon icon={faUpRightFromSquare} />
              </Hyperlink>
            )}
          </div>
        )}
        <p className="text-lg">
          by{" "}
          {meta.url ? (
            <Hyperlink href={meta.url}>{meta.author}</Hyperlink>
          ) : (
            meta.author
          )}
        </p>
        {gameChangers.length > 0 && (
          <section
            aria-label="Game Changers"
            className="flex w-full max-w-3xl flex-col gap-2 rounded-xl border border-amber-400/30 bg-amber-400/5 p-3"
          >
            <h2 className="flex items-center gap-2 text-sm font-semibold text-amber-200">
              <GameChangerBadge />
              Game Changers
              <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-xs text-amber-100">
                {gameChangers.length}
              </span>
            </h2>
            <ul className="flex flex-wrap gap-1.5">
              {gameChangers.map((c) => (
                <li
                  key={c.id}
                  className="rounded-full border border-amber-400/30 bg-zinc-800/80 px-3 py-1 text-sm"
                >
                  <HoverableCard
                    cardName={c.name}
                    image={c.image}
                    className="text-amber-50 no-underline decoration-transparent hover:text-white"
                  />
                </li>
              ))}
            </ul>
          </section>
        )}
        {meta.url && (
          <Button size="sm" onClick={doShareUrl}>
            <FontAwesomeIcon icon={faShare} />
            Share
          </Button>
        )}
      </div>
    </div>
  );
};
