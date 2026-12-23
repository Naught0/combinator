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
            <Skeleton
              key={k}
              className="flex min-h-40 w-full flex-1 rounded-xl"
            />
          ))
        : children}
    </div>
  );
}
