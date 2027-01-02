import { Button } from "./button";

/** "1–50 of 120 (300 total)" and the previous/next buttons under a long list. */
export function Pager({
  page,
  pageSize,
  shown,
  total,
  onPage,
}: {
  /** Zero-based, already clamped. */
  page: number;
  pageSize: number;
  /** Rows after filtering. */
  shown: number;
  total: number;
  onPage: (page: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(shown / pageSize));
  const start = page * pageSize;
  return (
    <div className="flex items-center justify-between text-xs text-muted">
      {/* Announced, so filtering isn't a silent change for screen readers. */}
      <span role="status">
        {shown === 0
          ? `0 of ${total}`
          : `${start + 1}–${Math.min(shown, start + pageSize)} of ${shown}` +
            (shown === total ? "" : ` (${total} total)`)}
      </span>
      {pages > 1 && (
        <span className="flex items-center gap-2">
          <Button
            variant="secondary"
            onClick={() => onPage(page - 1)}
            disabled={page === 0}
            aria-label="Previous page"
          >
            Prev
          </Button>
          <span>
            {page + 1} / {pages}
          </span>
          <Button
            variant="secondary"
            onClick={() => onPage(page + 1)}
            disabled={page >= pages - 1}
            aria-label="Next page"
          >
            Next
          </Button>
        </span>
      )}
    </div>
  );
}
