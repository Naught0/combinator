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
    <div className="min-w-0">
      <p className="mb-1 font-bold leading-snug sm:text-lg">{title}</p>
      <ul className="list text-sm">
        {items.map((item, i) => (
          <li key={i}>
            <Words>{item}</Words>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** What the combo needs and what it does, side by side or stacked on phones */
function Overview({ lists }: { lists: ListProps[] }) {
  return (
    <div className="grid max-h-44 gap-x-8 gap-y-3 overflow-y-auto sm:grid-cols-2">
      {lists
        .filter(({ items }) => items.length > 0)
        .map((list) => (
          <List key={list.title} {...list} />
        ))}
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
  /** Shown with the results before the first step */
  prerequisites: ListProps;
  /** Shown again after the last step */
  results: ListProps;
}) {
  const longestCaption = frames.reduce(
    (longest, { caption }) =>
      caption.length > longest.length ? caption : longest,
    "",
  );
  const isStep = frame.step >= 0 && frame.step !== RESULTS_STEP;
  const overview = [prerequisites, results];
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
        <div aria-hidden className="invisible">
          <Overview lists={overview} />
        </div>
        <div className="self-center" aria-live="polite">
          {isStep ? (
            step(
              <Words acting={frame.acting}>{steps[frame.step]}</Words>,
              frame.caption,
              abilityText(frame),
            )
          ) : (
            <Overview lists={frame.step < 0 ? overview : [results]} />
          )}
        </div>
      </div>
    </div>
  );
}
