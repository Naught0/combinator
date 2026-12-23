import type { ReactNode } from "react";

export function Notice({
  title,
  children,
}: {
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800/80 p-6 text-center">
      <p className="font-serif text-xl font-bold md:text-2xl">{title}</p>
      {children}
    </div>
  );
}
