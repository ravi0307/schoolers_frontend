import { useEffect, useMemo, useState } from "react";

export const PAGE_SIZE = 25;

const EMPTY_LIST = [];

/**
 * Pager state for APIs that return a page of rows plus the server-side total.
 * `resetKey` should change whenever filters change, but not on refresh, so a
 * refresh keeps the parent on the page they were reading.
 */
export function useServerPagination({
  page,
  setPage,
  items,
  total = 0,
  resetKey,
  pageSize = PAGE_SIZE,
}) {
  const count = Math.max(0, Number(total) || 0);
  const pageCount = Math.max(1, Math.ceil(count / pageSize));

  useEffect(() => {
    setPage(1);
  }, [resetKey, setPage]);

  // While a query is loading or has failed, `total` is unknown. Clamping to a
  // one-page fallback would silently jump back to page 1 and hide the error.
  useEffect(() => {
    if (count > 0 && page > pageCount) setPage(pageCount);
  }, [count, page, pageCount, setPage]);

  const start = (page - 1) * pageSize;
  return {
    page,
    setPage,
    pageCount,
    pageItems: items || EMPTY_LIST,
    pageSize,
    total: count,
    start,
    end: Math.min(start + (items?.length || 0), count),
  };
}

export function usePagination(items, pageSize = PAGE_SIZE, resetKey) {
  const list = items || EMPTY_LIST;
  const [page, setPage] = useState(1);
  const pageCount = Math.max(1, Math.ceil(list.length / pageSize));
  // Callers whose data briefly clears during a refetch should pass a stable
  // reset key; otherwise a 5 -> 0 -> 5 flicker silently jumps back to page 1.
  const pageResetKey = resetKey === undefined ? list.length : resetKey;

  useEffect(() => {
    setPage(1);
  }, [pageResetKey, pageSize]);

  useEffect(() => {
    // Do not clamp while the list is briefly empty (e.g. a refetch with
    // clearOnChange); the reset key above owns genuine resets.
    if (list.length > 0 && page > pageCount) setPage(pageCount);
  }, [list.length, page, pageCount]);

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
  pageSizeLabel = "Rows per page",
  showFirstLast = false,
  disabled = false,
  summary,
  formatNumber = (value) => value,
  navigationLabel = "Pagination",
  surface = "light",
}) {
  if (!total && !alwaysShow && !summary) return null;
  if (!alwaysShow && (!pageSizeOptions || pageSizeOptions.length === 0) && (total <= pageSize || pageCount <= 1)) {
    return null;
  }

  const numbers = pageNumbers(page, pageCount);
  const firstItem = total ? start + 1 : 0;
  const rangeLabel = summary
    ?? `Showing ${formatNumber(firstItem)}–${formatNumber(end)} of ${formatNumber(total)}${label ? ` ${label}` : ""}`;

  return (
    <div
      className={`pager ${className}`.trim()}
      role="navigation"
      aria-label={navigationLabel}
      data-ui-surface={surface}
    >
      <span className="pager-info" aria-live="polite">{rangeLabel}</span>
      <div className="pager-controls">
        {pageSizeOptions?.length > 0 && onPageSizeChange && (
          <label className="pager-size">
            <span>{pageSizeLabel}</span>
            <select
              value={pageSize}
              disabled={disabled}
              onChange={(event) => onPageSizeChange(Number(event.target.value))}
              aria-label={pageSizeLabel}
            >
              {pageSizeOptions.map((size) => (
                <option key={size} value={size}>{size}</option>
              ))}
            </select>
          </label>
        )}
        {showFirstLast && (
          <button
            type="button"
            className="btn ghost sm pager-first"
            disabled={disabled || page <= 1}
            onClick={() => setPage(1)}
            aria-label="First page"
          >
            «
          </button>
        )}
        <button
          type="button"
          className="btn ghost sm"
          disabled={disabled || page <= 1}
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
                disabled={disabled}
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
          disabled={disabled || page >= pageCount}
          onClick={() => setPage(page + 1)}
          aria-label="Next page"
        >
          ›
        </button>
        {showFirstLast && (
          <button
            type="button"
            className="btn ghost sm pager-last"
            disabled={disabled || page >= pageCount}
            onClick={() => setPage(pageCount)}
            aria-label="Last page"
          >
            »
          </button>
        )}
      </div>
    </div>
  );
}
