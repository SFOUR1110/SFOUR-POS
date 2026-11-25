import { useEffect, useMemo, useState } from 'react';

export const PAGE_SIZES = [20, 50, 100] as const;
export type PageSize = (typeof PAGE_SIZES)[number];

export function usePagedList<T>(items: readonly T[], resetKey?: unknown) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSizeState] = useState<PageSize>(20);
  const total = items.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, pageCount);

  useEffect(() => {
    setPage(1);
  }, [resetKey]);

  useEffect(() => {
    if (page > pageCount) setPage(pageCount);
  }, [page, pageCount]);

  const pageItems = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return items.slice(start, start + pageSize);
  }, [items, safePage, pageSize]);

  const from = total === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const to = total === 0 ? 0 : from + pageItems.length - 1;

  function setPageSize(size: PageSize) {
    setPageSizeState(size);
    setPage(1);
  }

  return {
    page: safePage,
    setPage,
    pageCount,
    pageItems,
    total,
    from,
    to,
    pageSize,
    setPageSize,
  };
}

export function ListPager({
  page,
  pageCount,
  total,
  from,
  to,
  pageSize,
  onPage,
  onPageSize,
}: {
  page: number;
  pageCount: number;
  total: number;
  from: number;
  to: number;
  pageSize: PageSize;
  onPage: (page: number) => void;
  onPageSize: (size: PageSize) => void;
}) {
  if (total === 0) return null;
  const shown = to - from + 1;
  return (
    <div className="list-pager">
      <div className="list-pager-sizes">
        {PAGE_SIZES.map((n) => (
          <button
            key={n}
            type="button"
            className={n === pageSize ? 'is-active' : undefined}
            onClick={() => onPageSize(n)}
          >
            {n}
          </button>
        ))}
      </div>
      {pageCount > 1 && (
        <div className="list-pager-nav">
          <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)}>
            Previous
          </button>
          <button type="button" disabled={page >= pageCount} onClick={() => onPage(page + 1)}>
            Next
          </button>
        </div>
      )}
      <span className="list-pager-count">{shown} of {total}</span>
    </div>
  );
}
