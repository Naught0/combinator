import { ReactNode } from "react";
import type { Frame } from "./frames";
import { Words } from "./words";

function List({ title, items }: { title: string; items: string[] }) {
  return (
    <>
      <p className="font-bold leading-snug sm:text-lg">{title}</p>
      <ul className="list gap-x-8 text-sm sm:columns-2">
        {items.map((item, i) => (
          <li key={i} className="break-inside-avoid">
            <Words>{item}</Words>
          </li>
        ))}
      </ul>
    </>
  );
}

/** The written step being played, with what is moving right now under it */
export function StepPanel({
  frames,
  frame,
  steps,
  list,
  children,
}: {
  frames: Frame[];
  frame: Frame;
  /** The combo's written steps */
  steps: string[];
  /** Prerequisites or results, shown in place of the step */
  list?: { title: string; items: string[] };
  children?: ReactNode;
}) {
  const longestCaption = frames.reduce(
    (longest, { caption }) =>
      caption.length > longest.length ? caption : longest,
    "",
  );
  const text = steps[frame.step] ?? "Starting position";
  const step = (heading: ReactNode, caption: string) => (
    <>
      <p className="font-bold leading-snug sm:text-lg">{heading}</p>
      <p className="text-xs text-zinc-600 sm:text-sm">
        <Words>{caption}</Words>
      </p>
    </>
  );

  return (
    <div className="flex min-h-[98px] shrink-0 items-center gap-3 rounded-xl bg-zinc-100 p-3 text-zinc-900 sm:gap-4">
      {frame.step >= 0 && (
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
        <div className="self-center" aria-live="polite">
          {list ? (
            <List {...list} />
          ) : (
            step(
              <Words acting={frame.acting}>{text}</Words>,
              frame.step < 0
                ? "Press Play, or Step to go one move at a time."
                : frame.caption,
            )
          )}
        </div>
      </div>
      {children}
    </div>
  );
}
