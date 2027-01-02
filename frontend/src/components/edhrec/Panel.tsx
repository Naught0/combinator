import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** A titled box of the EDHREC tab. */
export function Panel({
  title,
  aside,
  className,
  children,
}: {
  title: string;
  /** Shown across from the title; wraps under it on phones */
  aside?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        "flex min-w-0 flex-col gap-4 rounded-xl border border-zinc-700 bg-zinc-950/40 p-4",
        className,
      )}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="font-serif text-xl font-bold leading-none">{title}</h2>
        {aside && <span className="text-sm text-zinc-400">{aside}</span>}
      </div>
      {children}
    </section>
  );
}
