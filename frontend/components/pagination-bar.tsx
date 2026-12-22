'use client';

export function PaginationBar({
  page,
  lastPage,
  onPageChange,
}: {
  page: number;
  lastPage: number;
  onPageChange: (nextPage: number) => void;
}) {
  if (lastPage <= 1) return null;

  return (
    <div className="rounded-xl border border-[#cbe2ee] bg-white px-4 py-3 flex items-center justify-between text-xs text-[#3d637a]">
      <span>
        Page {page} of {lastPage}
      </span>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="rounded border border-[#bcd8e7] px-2.5 py-1 disabled:opacity-40 cursor-pointer"
        >
          Previous
        </button>
        <button
          type="button"
          disabled={page >= lastPage}
          onClick={() => onPageChange(page + 1)}
          className="rounded border border-[#bcd8e7] px-2.5 py-1 disabled:opacity-40 cursor-pointer"
        >
          Next
        </button>
      </div>
    </div>
  );
}
