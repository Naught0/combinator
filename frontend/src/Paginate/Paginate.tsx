import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationPrevious,
  PaginationLink,
  PaginationEllipsis,
  PaginationNext,
} from "@/components/ui/pagination";

interface props {
  totalPages: number;
  pageIndex: number;
  setIndex: (n: number) => void;
}

export const Paginate: React.FC<props> = ({
  totalPages,
  pageIndex,
  setIndex,
}) => {
  const currentPage = pageIndex + 1;
  // Page numbers to display, with null marking an ellipsis
  const generatePageNumbers = () => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, i) => i + 1);
    }

    if (currentPage <= 4) {
      return [1, 2, 3, 4, 5, null, totalPages];
    }
    if (currentPage >= totalPages - 3) {
      return [
        1,
        null,
        totalPages - 4,
        totalPages - 3,
        totalPages - 2,
        totalPages - 1,
        totalPages,
      ];
    }
    return [
      1,
      null,
      currentPage - 1,
      currentPage,
      currentPage + 1,
      null,
      totalPages,
    ];
  };
  const pageNumbers = generatePageNumbers();

  return (
    <Pagination>
      <PaginationContent className="flex flex-row items-center justify-between">
        <PaginationItem>
          <PaginationPrevious
            className="rounded-full"
            onClick={(e) => {
              e.preventDefault();
              setIndex(Math.max(0, pageIndex - 1));
            }}
          />
        </PaginationItem>
        <div className="hidden md:contents">
          {pageNumbers.map((page, index) =>
            page === null ? (
              <PaginationItem key={`ellipsis-${index}`}>
                <PaginationEllipsis />
              </PaginationItem>
            ) : (
              <PaginationItem key={page}>
                <PaginationLink
                  onClick={(e) => {
                    e.preventDefault();
                    setIndex(page - 1);
                  }}
                  isActive={page === currentPage}
                  className="rounded-full"
                >
                  {page}
                </PaginationLink>
              </PaginationItem>
            ),
          )}
        </div>
        <PaginationItem>
          <PaginationNext
            className="rounded-full"
            onClick={() => setIndex(Math.min(totalPages - 1, pageIndex + 1))}
          />
        </PaginationItem>
        <span className="contents text-sm md:hidden">
          Page {pageIndex + 1} / {totalPages}
        </span>
      </PaginationContent>
    </Pagination>
  );
};
