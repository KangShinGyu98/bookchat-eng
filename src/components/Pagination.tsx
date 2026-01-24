import './Pagination.css';

interface PaginationProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}

export default function Pagination({
  currentPage,
  totalPages,
  onPageChange,
}: PaginationProps) {
  const page = Math.max(1, currentPage);
  const last = Math.max(1, totalPages);
  const windowSize = 2;

  const start = Math.max(1, page - windowSize);
  const end = Math.min(last, page + windowSize);

  const pages: (number | 'ellipsis')[] = [];

  // First page
  if (start > 1) {
    pages.push(1);
  }

  // Ellipsis before
  if (start > 2) {
    pages.push('ellipsis');
  }

  // Middle pages
  for (let p = start; p <= end; p++) {
    pages.push(p);
  }

  // Ellipsis after
  if (end < last - 1) {
    pages.push('ellipsis');
  }

  // Last page
  if (end < last) {
    pages.push(last);
  }

  return (
    <nav className="pagination" aria-label="Pagination">
      {/* First */}
      <button
        className="pagination-btn"
        onClick={() => onPageChange(1)}
        disabled={page === 1}
        aria-label="First page"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <polyline points="11 17 6 12 11 7" />
          <polyline points="18 17 13 12 18 7" />
        </svg>
      </button>

      {/* Previous */}
      <button
        className="pagination-btn"
        onClick={() => onPageChange(Math.max(1, page - 1))}
        disabled={page === 1}
        aria-label="Previous page"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <polyline points="15 18 9 12 15 6" />
        </svg>
      </button>

      {/* Page numbers */}
      {pages.map((p, idx) =>
        p === 'ellipsis' ? (
          <span key={`ellipsis-${idx}`} className="pagination-ellipsis">
            ...
          </span>
        ) : (
          <button
            key={p}
            className={`pagination-btn pagination-number ${p === page ? 'active' : ''}`}
            onClick={() => onPageChange(p)}
            aria-current={p === page ? 'page' : undefined}
          >
            {p}
          </button>
        )
      )}

      {/* Next */}
      <button
        className="pagination-btn"
        onClick={() => onPageChange(Math.min(last, page + 1))}
        disabled={page === last}
        aria-label="Next page"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <polyline points="9 18 15 12 9 6" />
        </svg>
      </button>

      {/* Last */}
      <button
        className="pagination-btn"
        onClick={() => onPageChange(last)}
        disabled={page === last}
        aria-label="Last page"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <polyline points="13 17 18 12 13 7" />
          <polyline points="6 17 11 12 6 7" />
        </svg>
      </button>
    </nav>
  );
}
