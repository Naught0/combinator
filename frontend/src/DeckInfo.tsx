import {
  faShare,
  faUpRightFromSquare,
} from "@fortawesome/free-solid-svg-icons";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { Hyperlink } from "./Hyperlink";
import { toast } from "sonner";
import { Button } from "./components/ui/button";
import { Badge } from "./components/ui/badge";

export const DeckInfo = ({ meta }: { meta: DeckMeta }) => {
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
          {meta.format && (
            <Badge className="rounded-full px-2 py-0 text-xs font-medium capitalize text-zinc-300">
              {meta.format.replace(/_/g, " ")}
            </Badge>
          )}
        </div>
        {meta.url && (
          <Hyperlink
            href={meta.url}
            className="inline-flex items-center gap-1 text-sm text-zinc-400 hover:text-zinc-200"
          >
            View deck on {new URL(meta.url).hostname}
            <FontAwesomeIcon icon={faUpRightFromSquare} />
          </Hyperlink>
        )}
        <p className="text-lg">
          by{" "}
          {meta.url ? (
            <Hyperlink href={meta.url}>{meta.author}</Hyperlink>
          ) : (
            meta.author
          )}
        </p>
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
