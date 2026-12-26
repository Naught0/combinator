import { lazy, Suspense, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faPlay } from "@fortawesome/free-solid-svg-icons";
import { cn } from "@/lib/utils";
import { canAnimate } from "./startZones";

const AnimationDialog = lazy(() => import("./AnimationDialog"));

/** The play icon that opens the combo's animation. Renders nothing if the board can't show it. */
export function PlayAnimationButton({
  combo,
  cards,
  className,
}: {
  combo: AlmostIncluded;
  cards: DeckCard[];
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  if (!canAnimate(combo)) return null;

  return (
    <>
      <button
        type="button"
        aria-label="Play animation"
        title="Play animation"
        className={cn(
          "flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-md text-base text-zinc-400 transition-colors hover:bg-zinc-700 hover:text-white",
          className,
        )}
        onClick={() => setOpen(true)}
      >
        <FontAwesomeIcon icon={faPlay} />
      </button>
      {open && (
        <Suspense fallback={null}>
          <AnimationDialog
            combo={combo}
            cards={cards}
            onClose={() => setOpen(false)}
          />
        </Suspense>
      )}
    </>
  );
}
