"use client";

import Icon from "@/components/Icon";
import "./common.css";

const GAP_START = "gap-start";
const GAP_END = "gap-end";

// The page numbers to show: all of them when there are up to 7 pages, otherwise the first,
// the last and the current page with its neighbours, with a gap marker where pages are skipped.
export function pageList(page, pages) {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const from = Math.max(2, Math.min(page - 1, pages - 4));
  const to = Math.min(pages - 1, Math.max(page + 1, 5));
  const middle = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  return [
    1,
    ...(from > 2 ? [GAP_START] : []),
    ...middle,
    ...(to < pages - 1 ? [GAP_END] : []),
    pages,
  ];
}

function PageButton({ n, page, onPage }) {
  const current = n === page;
  return (
    <button
      type="button"
      className="wk-page"
      aria-label={`Page ${n}`}
      aria-current={current ? "page" : undefined}
      onClick={current ? undefined : () => onPage(n)}
    >
      {n}
    </button>
  );
}

function StepButton({
  label, icon, disabled, onClick,
}) {
  return (
    <button
      type="button"
      className="wk-page"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon name={icon} size={16} />
    </button>
  );
}

// Previous / numbered / next paging (prototype .pager), shown only when there is more than one
// page.
export default function Pagination({
  page, pageSize, total, onPage,
}) {
  const pages = Math.ceil(total / pageSize);
  if (pages <= 1) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  return (
    <div className="wk-pagination">
      <span>{`Showing ${from}–${to} of ${total}`}</span>
      <div className="wk-pages" role="group" aria-label="Pages">
        <StepButton
          label="Previous page"
          icon="chevron_left"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
        />
        {pageList(page, pages).map((n) => (typeof n === "number"
          ? <PageButton key={n} n={n} page={page} onPage={onPage} />
          : <span key={n} className="wk-page-gap" aria-hidden="true">…</span>))}
        <StepButton
          label="Next page"
          icon="chevron_right"
          disabled={page >= pages}
          onClick={() => onPage(page + 1)}
        />
      </div>
    </div>
  );
}
