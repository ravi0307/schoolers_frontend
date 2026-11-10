import { useEffect, useMemo, useState } from "react";

export const PAGE_SIZE = 25;

const EMPTY_LIST = [];

export function usePagination(items, pageSize = PAGE_SIZE) {
  const list = items || EMPTY_LIST;
  const [page, setPage] = useState(1);
  const pageCount = Math.max(1, Math.ceil(list.length / pageSize));

  useEffect(() => {
    setPage(1);
  }, [list.length, pageSize]);

  useEffect(() => {
    if (page > pageCount) setPage(pageCount);
  }, [page, pageCount]);

  const start = (page - 1) * pageSize;
  const pageItems = useMemo(
    () => list.slice(start, start + pageSize),
    [list, start, pageSize],
  );

  return {
    page,
    setPage,
    pageCount,
    pageItems,
    pageSize,
    total: list.length,
    start,
    end: Math.min(start + pageSize, list.length),
  };
}

function pageNumbers(page, pageCount) {
  if (pageCount <= 7) {
    return Array.from({ length: pageCount }, (_, i) => i + 1);
  }
  const pages = new Set([1, pageCount, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pageCount));
  return [...pages].sort((a, b) => a - b);
}

export default function Pagination({
  className = "",
  page,
  setPage,
  pageCount,
  total,
  start,
  end,
  pageSize = PAGE_SIZE,
  pageSizeOptions,
  onPageSizeChange,
  alwaysShow = false,
  label = "",
}) {
  if (!total) return null;
  if (!alwaysShow && (!pageSizeOptions || pageSizeOptions.length === 0) && (total <= pageSize || pageCount <= 1)) {
    return null;
  }

  const numbers = pageNumbers(page, pageCount);

  return (
    <div className={`pager ${className}`.trim()}>
      <span className="pager-info">
        Showing {start + 1}–{end} of {total}{label ? ` ${label}` : ""}
      </span>
      <div className="pager-controls">
        {pageSizeOptions?.length > 0 && onPageSizeChange && (
          <label className="pager-size">
            <span>Rows per page</span>
            <select
              value={pageSize}
              onChange={(event) => onPageSizeChange(Number(event.target.value))}
              aria-label="Rows per page"
            >
              {pageSizeOptions.map((size) => (
                <option key={size} value={size}>{size}</option>
              ))}
            </select>
          </label>
        )}
        <button
          type="button"
          className="btn ghost sm"
          disabled={page <= 1}
          onClick={() => setPage(page - 1)}
          aria-label="Previous page"
        >
          ‹
        </button>
        {numbers.map((n, index) => {
          const prev = numbers[index - 1];
          return (
            <span key={n} className="pager-num-wrap">
              {prev && n - prev > 1 && <span className="pager-ellipsis">…</span>}
              <button
                type="button"
                className={`btn ghost sm pager-num${page === n ? " is-active" : ""}`}
                aria-current={page === n ? "page" : undefined}
                onClick={() => setPage(n)}
              >
                {n}
              </button>
            </span>
          );
        })}
        <button
          type="button"
          className="btn ghost sm"
          disabled={page >= pageCount}
          onClick={() => setPage(page + 1)}
          aria-label="Next page"
        >
          ›
        </button>
      </div>
    </div>
  );
}
