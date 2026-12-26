import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import type { Frame } from "./frames";

/** The turn phases this combo depends on */
export function Phases({ frame }: { frame: Frame }) {
  const current = useRef<HTMLLIElement>(null);
  const { phases, phaseAt, newPhases } = frame;

  useEffect(() => {
    current.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [phaseAt]);

  if (!phases.length) return null;
  return (
    <ol
      aria-label="Turn phases"
      className="flex shrink-0 list-none gap-1.5 overflow-x-auto"
    >
      {phases.map(({ name, added }, i) => (
        <li
          key={i}
          ref={i === phaseAt ? current : undefined}
          aria-current={i === phaseAt ? "step" : undefined}
          className={cn(
            "flex h-10 shrink-0 flex-col justify-center rounded-lg border-2 border-zinc-700 px-3 text-sm font-bold capitalize leading-tight text-zinc-300",
            i < phaseAt && "opacity-60",
            i === phaseAt && "border-zinc-100 bg-zinc-100 text-zinc-900",
            i > phaseAt && i <= phaseAt + newPhases && "border-hit-pink-400",
          )}
        >
          {added && <small className="text-[10px]">Additional</small>}
          {name}
        </li>
      ))}
    </ol>
  );
}
