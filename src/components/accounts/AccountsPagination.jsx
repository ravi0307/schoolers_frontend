/**
 * Footer pagination for the accounts grids.
 *
 * The table is paged on the client because the service returns the whole
 * reporting window in one response. Export always uses the full filtered set,
 * not the page, so paging never changes what a CSV contains.
 */
import Pagination from "../ui/Pagination";

const PAGE_SIZES = [10, 25, 50];

export default function AccountsPagination({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
}) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const current = Math.min(Math.max(1, page), pageCount);

  return (
    <Pagination
      page={current}
      setPage={onPageChange}
      pageCount={pageCount}
      total={total}
      start={(current - 1) * pageSize}
      end={Math.min(current * pageSize, total)}
      pageSize={pageSize}
      pageSizeOptions={PAGE_SIZES}
      onPageSizeChange={onPageSizeChange}
      label=""
      alwaysShow
    />
  );
}
