import { useSearchParams } from "react-router";
import { Paginate } from "@/Paginate/Paginate";
import { applyParams } from "./hooks/useRemoveDefaultParams";

/** Page buttons that keep the page number in the URL. */
export function DeckListPagination({
  pageNumber,
  totalPages,
}: {
  pageNumber: number;
  totalPages: number;
}) {
  const [, setSearchParams] = useSearchParams();
  return (
    <div className="m-auto mt-2 flex w-fit items-center justify-center rounded-full border border-zinc-700 bg-zinc-950/60 p-1">
      <Paginate
        pageIndex={pageNumber - 1}
        setIndex={(i) =>
          setSearchParams((prev) =>
            applyParams(prev, { pageNumber: String(i + 1) }),
          )
        }
        totalPages={totalPages}
      />
    </div>
  );
}
