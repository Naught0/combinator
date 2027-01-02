import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";

/** The grid deck tiles sit in, with placeholders while they load. */
export function UserDecksContainer({
  loading,
  pageSize,
  children,
}: {
  loading?: boolean;
  pageSize: number;
  children: ReactNode;
}) {
  return (
    <div className="wrap grid grid-cols-1 gap-3 md:grid-cols-2 md:gap-3 lg:grid-cols-3">
      {loading
        ? [...Array(pageSize).keys()].map((k) => (
            // Fades in late, so a quick load doesn't flash placeholders
            <div
              key={k}
              className="delay-300 duration-300 animate-in fade-in-0 fill-mode-both"
            >
              <Skeleton className="h-40 rounded-xl" />
            </div>
          ))
        : children}
    </div>
  );
}
