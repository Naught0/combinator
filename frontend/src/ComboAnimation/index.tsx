import { lazy, Suspense, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faPlay } from "@fortawesome/free-solid-svg-icons";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { findAnimation } from "./animations";

const AnimationDialog = lazy(() => import("./AnimationDialog"));

/** Opens the combo's animation. Renders nothing for combos without one. */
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
  const load = findAnimation(combo);
  if (!load) return null;

  return (
    <>
      <Button
        className={cn("w-full", className)}
        onClick={() => setOpen(true)}
        size="sm"
        variant="primary"
      >
        <FontAwesomeIcon icon={faPlay} />
        Play animation
      </Button>
      {open && (
        <Suspense fallback={null}>
          <AnimationDialog
            combo={combo}
            cards={cards}
            load={load}
            onClose={() => setOpen(false)}
          />
        </Suspense>
      )}
    </>
  );
}
