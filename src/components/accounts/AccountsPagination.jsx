/**
 * Footer pagination for the accounts grids.
 *
 * The table is paged on the client because the service returns the whole
 * reporting window in one response. Export always uses the full filtered set,
 * not the page, so paging never changes what a CSV contains.
 */
import styles from "./AccountsPagination.module.css";

const PAGE_SIZES = [10, 25, 50];

/** Page numbers to render, with gaps when the list is long. */
function pageList(page, pageCount) {
  if (pageCount <= 7) {
    return Array.from({ length: pageCount }, (_, index) => index + 1);
  }
  const wanted = new Set([1, pageCount, page - 1, page, page + 1]);
  if (page <= 3) [2, 3, 4].forEach((value) => wanted.add(value));
  if (page >= pageCount - 2) {
    [pageCount - 3, pageCount - 2, pageCount - 1].forEach((value) => wanted.add(value));
  }
  const sorted = [...wanted]
    .filter((value) => value >= 1 && value <= pageCount)
    .sort((a, b) => a - b);
  const result = [];
  let previous = 0;
  for (const value of sorted) {
    if (previous && value - previous > 1) result.push(`gap-${value}`);
    result.push(value);
    previous = value;
  }
  return result;
}

export default function AccountsPagination({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
}) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, page), pageCount);
  const start = total === 0 ? 0 : (current - 1) * pageSize + 1;
  const end = Math.min(current * pageSize, total);

  return (
    <div className={styles.footer}>
      <span className={styles.range}>
        Showing {start}–{end} of {total}
      </span>

      <div className={styles.controls}>
        <label className={styles.pageSize}>
          <span>Rows per page</span>
          <select
            value={pageSize}
            onChange={(event) => onPageSizeChange(Number(event.target.value))}
            aria-label="Rows per page"
          >
            {PAGE_SIZES.map((size) => (
              <option key={size} value={size}>{size}</option>
            ))}
          </select>
        </label>

        <div className={styles.pager}>
          <button
            type="button"
            className={styles.arrow}
            onClick={() => onPageChange(current - 1)}
            disabled={current <= 1}
            aria-label="Previous page"
          >
            ‹
          </button>

          {pageList(current, pageCount).map((item) => (
            typeof item === "string" ? (
              <span key={item} className={styles.gap} aria-hidden="true">…</span>
            ) : (
              <button
                key={item}
                type="button"
                className={`${styles.page} ${item === current ? styles.pageActive : ""}`.trim()}
                onClick={() => onPageChange(item)}
                aria-current={item === current ? "page" : undefined}
                aria-label={`Page ${item}`}
              >
                {item}
              </button>
            )
          ))}

          <button
            type="button"
            className={styles.arrow}
            onClick={() => onPageChange(current + 1)}
            disabled={current >= pageCount}
            aria-label="Next page"
          >
            ›
          </button>
        </div>
      </div>
    </div>
  );
}
