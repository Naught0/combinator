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
        <h1 className="font-serif text-3xl font-black md:text-4xl">
          {meta.name}
        </h1>
        {(meta.format || meta.url) && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            {meta.format && (
              <Badge className="rounded-full border-matisse-500 bg-matisse-600 px-3 py-0.5 text-xs font-semibold capitalize text-zinc-50">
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
