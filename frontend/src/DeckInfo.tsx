import {
  faChevronRight,
  faRotate,
  faShare,
  faSpinner,
  faUpRightFromSquare,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { Hyperlink } from "./Hyperlink";
import { toast } from "sonner";
import { Button } from "./components/ui/button";
import { Badge } from "./components/ui/badge";
import { formats } from "./util/moxfield";
import { isCommanderFormat } from "./DeckFormat";
import { HoverableCard } from "./HoverableCard";
import { GameChangerBadge } from "./components/GameChangerBadge";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "./components/ui/tooltip";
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
  updating,
  onRefresh,
  refreshing,
  refreshBlocked,
}: {
  meta: DeckMeta;
  cards?: DeckCard[];
  formatEditable?: boolean;
  onFormatChange?: (format: string | null) => void;
  updating?: boolean;
  onRefresh?: () => void;
  refreshing?: boolean;
  refreshBlocked?: boolean;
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
      <div className="flex flex-grow flex-col items-start">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h1 className="font-serif text-3xl font-black md:text-4xl">
            {meta.name}
          </h1>
          {onRefresh && (
            <Tooltip>
              <TooltipTrigger asChild>
                {/* the span keeps the tooltip working while the button is disabled */}
                <span className="inline-flex">
                  <button
                    type="button"
                    aria-label="Refresh deck"
                    disabled={refreshing || refreshBlocked || updating}
                    onClick={onRefresh}
                    className="inline-flex size-8 md:size-10 items-center justify-center rounded-full text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent text-2xl"
                  >
                    <FontAwesomeIcon
                      icon={faRotate}
                      spin={refreshing || updating}
                    />
                  </button>
                </span>
              </TooltipTrigger>
              <TooltipContent>
                {refreshing
                  ? "Refreshing deck…"
                  : updating
                    ? "Checking for updates…"
                    : refreshBlocked
                      ? "Refreshed recently. Try again in a bit"
                      : "Refresh deck"}
              </TooltipContent>
            </Tooltip>
          )}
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
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-zinc-400">
          {formatEditable && (
            <Select
              value={meta.format ?? "none"}
              onValueChange={(v) => onFormatChange?.(v === "none" ? null : v)}
            >
              <SelectTrigger
                className="h-7 w-48 text-xs"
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
            <Badge className="rounded-full border-zinc-600 bg-zinc-700 px-2.5 py-0.5 text-xs font-semibold capitalize text-zinc-100">
              {meta.format.replace(/_/g, " ")}
            </Badge>
          )}
          {isCommanderFormat(meta.format) && !!meta.bracket && (
            <Badge
              title="Commander bracket"
              className="rounded-full border-zinc-600 bg-zinc-700 px-2.5 py-0.5 text-xs font-semibold text-zinc-100"
            >
              Bracket {meta.bracket}
            </Badge>
          )}
        </div>
        <div className="inline-flex items-center gap-3">
          <span>
            by{" "}
            {meta.url ? (
              <Hyperlink href={meta.url} className="text-zinc-200">
                {meta.author}
              </Hyperlink>
            ) : (
              <span className="text-zinc-200">{meta.author}</span>
            )}
          </span>
          {meta.url && (
            <>
              <span aria-hidden>·</span>
              <Hyperlink
                href={meta.url}
                className="inline-flex items-center gap-1 text-zinc-400 hover:text-zinc-200"
              >
                View on {new URL(meta.url).hostname}
                <FontAwesomeIcon
                  icon={faUpRightFromSquare}
                  className="h-3 w-3"
                />
              </Hyperlink>
              <span aria-hidden>·</span>
              <Button
                className="inline-flex items-center gap-1 hover:text-zinc-200"
                size="sm"
                variant="link"
                onClick={doShareUrl}
              >
                <FontAwesomeIcon className="text-zinc-400" icon={faShare} />
                <span className="text-zinc-400">Share</span>
              </Button>
            </>
          )}
        </div>
        {gameChangers.length > 0 && (
          <details className="group mt-2 w-full max-w-lg overflow-hidden rounded-xl border border-zinc-700 bg-zinc-800/50 text-sm">
            <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 font-medium text-zinc-200 hover:bg-zinc-700/40 [&::-webkit-details-marker]:hidden">
              <FontAwesomeIcon
                icon={faChevronRight}
                className="h-3 w-3 text-zinc-400 transition-transform group-open:rotate-90"
              />
              <GameChangerBadge />
              Game Changers
              <span className="rounded-full bg-zinc-700 px-2 py-0.5 text-xs text-zinc-200">
                {gameChangers.length}
              </span>
            </summary>
            <div className="flex flex-wrap gap-x-4 gap-y-1 pb-1 mb-2 pl-4 mt-1 ml-4 pr-3 pt-1 border-l-2 border-l-zinc-300">
              {gameChangers.map((c) => (
                <HoverableCard key={c.id} cardName={c.name} image={c.image} />
              ))}
            </div>
          </details>
        )}
      </div>
    </div>
  );
};
