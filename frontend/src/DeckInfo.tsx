import {
  faShare,
  faUpRightFromSquare,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { Hyperlink } from "./Hyperlink";
import { toast } from "sonner";
import { Button } from "./components/ui/button";
import { Badge } from "./components/ui/badge";
import { formats } from "./util/moxfield";
import { isCommanderFormat } from "./DeckFormat";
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
}: {
  meta: DeckMeta;
  cards?: DeckCard[];
  formatEditable?: boolean;
  onFormatChange?: (format: string | null) => void;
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
        <h1 className="font-serif text-3xl font-black md:text-4xl">
          {meta.name}
        </h1>
        {(meta.format || meta.url || formatEditable) && (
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
          <details className="text-sm">
            <summary className="flex cursor-pointer items-center gap-2">
              <GameChangerBadge />
              Game Changers: {gameChangers.length}
            </summary>
            <ul className="mt-1 list-disc pl-8 text-zinc-300">
              {gameChangers.map((c) => (
                <li key={c.id}>{c.name}</li>
              ))}
            </ul>
          </details>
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
