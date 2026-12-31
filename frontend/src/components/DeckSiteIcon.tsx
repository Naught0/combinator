import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faLink, faList } from "@fortawesome/free-solid-svg-icons";
import { cn } from "@/lib/utils";

const siteIcons: Partial<Record<DeckSource, string>> = {
  moxfield: "/moxfield-icon.png",
  archidekt: "/archidekt-icon.png",
  mtggoldfish: "/mtggoldfish-icon.png",
};

/** A deck site's icon, or a same-sized stand-in when there's no site. */
export function DeckSiteIcon({
  source,
  className,
}: {
  source?: DeckSource;
  className?: string;
}) {
  const src = source && siteIcons[source];
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-5 shrink-0 select-none items-center justify-center text-zinc-400",
        className,
      )}
    >
      {src ? (
        <img src={src} alt="" className="size-full rounded-sm" />
      ) : (
        <FontAwesomeIcon icon={source === "paste" ? faList : faLink} />
      )}
    </span>
  );
}
