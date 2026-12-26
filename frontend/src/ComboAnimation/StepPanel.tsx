import type { ReactNode } from "react";
import type { Frame } from "./frames";
import { Words } from "./words";

/** The step of the frame after the combo, which shows its results */
export const RESULTS_STEP = Infinity;

interface ListProps {
  title: string;
  items: string[];
}

function List({ title, items }: ListProps) {
  return (
    <div className="max-h-32 overflow-y-auto">
      <p className="font-bold leading-snug sm:text-lg">{title}</p>
      <ul className="list gap-x-8 text-sm sm:columns-2">
        {items.map((item, i) => (
          <li key={i} className="break-inside-avoid">
            <Words>{item}</Words>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The rules text of the ability that has just gone on the stack */
function abilityText({ acting, zones, cards }: Frame) {
  if (!acting.some((a) => /^(activate|trigger)$/.test(a.verb))) return;
  return cards[zones.stack.at(-1) ?? ""]?.text;
}

/** The written step being played, with what is moving right now under it */
export function StepPanel({
  frames,
  frame,
  steps,
  prerequisites,
  results,
}: {
  frames: Frame[];
  frame: Frame;
  /** The combo's written steps */
  steps: string[];
  /** Shown before the first step */
  prerequisites: ListProps;
  /** Shown after the last step */
  results: ListProps;
}) {
  const longestCaption = frames.reduce(
    (longest, { caption }) =>
      caption.length > longest.length ? caption : longest,
    "",
  );
  const isStep = frame.step >= 0 && frame.step !== RESULTS_STEP;
  const list = frame.step < 0 ? prerequisites : results;
  const hasAbilities = frames.some(abilityText);
  const step = (heading: ReactNode, caption: string, ability?: string) => (
    <>
      <p className="font-bold leading-snug sm:text-lg">{heading}</p>
      <p className="text-xs text-zinc-400 sm:text-sm">
        <Words>{caption}</Words>
      </p>
      {hasAbilities && (
        <p
          className="mt-1 line-clamp-2 min-h-[2lh] text-xs italic text-zinc-400"
          title={ability}
        >
          {ability && <Words>{ability}</Words>}
        </p>
      )}
    </>
  );

  return (
    <div className="flex min-h-[98px] shrink-0 items-center gap-3 rounded-xl border border-zinc-700 bg-zinc-800 p-3 text-zinc-100 sm:gap-4">
      {isStep && (
        <div className="shrink-0 rounded-lg bg-hit-pink-400 px-2.5 py-1.5 text-center text-xs font-bold text-hit-pink-950">
          Step
          <strong className="block text-3xl leading-none">
            {frame.step + 1}
          </strong>
          {frame.round ? `round ${frame.round}` : `of ${steps.length}`}
        </div>
      )}
      <div className="grid min-w-0 flex-1 *:col-start-1 *:row-start-1">
        {/* Every step holds its height, so the board stays put */}
        {steps.map((s, i) => (
          <div key={i} aria-hidden className="invisible">
            {step(<Words>{s}</Words>, longestCaption)}
          </div>
        ))}
        {[prerequisites, results].map((l) => (
          <div key={l.title} aria-hidden className="invisible">
            <List {...l} />
          </div>
        ))}
        <div className="self-center" aria-live="polite">
          {isStep ? (
            step(
              <Words acting={frame.acting}>{steps[frame.step]}</Words>,
              frame.caption,
              abilityText(frame),
            )
          ) : (
            <List {...list} />
          )}
        </div>
      </div>
    </div>
  );
}
