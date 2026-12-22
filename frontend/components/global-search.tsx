'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { apiRequest } from '@/lib/api';
import type { GlobalSearchGroupKey, GlobalSearchResponse } from '@/lib/types';

function useGlobalSearch() {
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<GlobalSearchResponse | null>(null);
  const [settledQuery, setSettledQuery] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const trimmed = query.trim();
  const loading = trimmed !== '' && settledQuery !== trimmed;

  useEffect(() => {
    if (trimmed === '') return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      apiRequest<GlobalSearchResponse>(`/search?q=${encodeURIComponent(trimmed)}`)
        .then((data) => {
          if (cancelled) return;
          setResult(data);
          setError(null);
          setSettledQuery(trimmed);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          setError(err instanceof Error ? err.message : 'Search failed.');
          setSettledQuery(trimmed);
        });
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [trimmed]);

  return {
    query,
    setQuery,
    trimmed,
    loading,
    result: trimmed === '' ? null : result,
    error: trimmed === '' ? null : error,
  };
}

function SearchIcon({ className = 'h-4 w-4 text-[#0d9488]' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      className={className}
      stroke="currentColor"
      strokeWidth="1.6"
    >
      <circle cx="7" cy="7" r="4.5" />
      <path d="M10.5 10.5L14 14" strokeLinecap="round" />
    </svg>
  );
}

function SearchResultsBody({
  trimmed,
  loading,
  error,
  result,
  activeGroup,
  onSelectGroup,
  onNavigate,
  highlightHref,
}: {
  trimmed: string;
  loading: boolean;
  error: string | null;
  result: GlobalSearchResponse | null;
  activeGroup: GlobalSearchGroupKey | 'all';
  onSelectGroup: (key: GlobalSearchGroupKey | 'all') => void;
  onNavigate?: () => void;
  highlightHref?: string;
}) {
  const groups = result?.groups ?? [];
  const effectiveGroup: GlobalSearchGroupKey | 'all' =
    activeGroup !== 'all' && groups.some((g) => g.key === activeGroup)
      ? activeGroup
      : 'all';

  const visibleGroups =
    effectiveGroup === 'all'
      ? groups
      : groups.filter((g) => g.key === effectiveGroup);

  if (error) {
    return (
      <div className="px-4 py-3 text-xs text-rose-700 bg-rose-50/70 border-t border-[#e1f0f8]">
        {error}
      </div>
    );
  }

  if (loading && (!result || result.query !== trimmed)) {
    return (
      <div className="px-4 py-5 text-xs text-[#557a90] border-t border-[#e1f0f8]">
        Searching across workspace...
      </div>
    );
  }

  if (!result || result.total === 0) {
    return (
      <div className="px-4 py-5 text-xs text-[#557a90] border-t border-[#e1f0f8]">
        No matching records for <span className="font-semibold text-[#082e49]">&ldquo;{trimmed}&rdquo;</span>.
      </div>
    );
  }

  return (
    <div className="border-t border-[#e1f0f8]">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-[#eef7fc]/70 px-4 py-2 border-b border-[#e1f0f8]">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onSelectGroup('all')}
            className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
              effectiveGroup === 'all'
                ? 'bg-[#0a3654] text-white'
                : 'border border-[#cbe2ee] bg-white text-[#3d637a] hover:border-[#0d9488]'
            }`}
          >
            All ({result.total})
          </button>
          {groups.map((group) => (
            <button
              key={group.key}
              type="button"
              onClick={() => onSelectGroup(group.key)}
              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                effectiveGroup === group.key
                  ? 'bg-[#0a3654] text-white'
                  : 'border border-[#cbe2ee] bg-white text-[#3d637a] hover:border-[#0d9488]'
              }`}
            >
              {group.label} ({group.items.length})
            </button>
          ))}
        </div>
        {loading && (
          <span className="text-[11px] text-[#0d9488] font-medium">Updating...</span>
        )}
      </div>

      <div className="max-h-96 overflow-y-auto divide-y divide-[#eef7fc]">
        {visibleGroups.map((group) => (
          <div key={group.key} className="px-4 py-3 space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#557a90]">
              {group.label}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {group.items.map((item, idx) => {
                const key = `${group.key}-${item.id}-${idx}`;
                const isHighlighted = highlightHref === `${group.key}:${item.id}`;
                return (
                  <Link
                    key={key}
                    href={item.href}
                    onClick={onNavigate}
                    className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 transition-colors ${
                      isHighlighted
                        ? 'border-[#0d9488] bg-[#eef7fc]'
                        : 'border-[#e1f0f8] bg-white hover:border-[#0d9488] hover:bg-[#eef7fc]/60'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#082e49]">
                        {item.title}
                      </p>
                      <p className="truncate text-xs text-[#557a90]">{item.subtitle}</p>
                    </div>
                    <span className="shrink-0 rounded-md border border-[#cbe2ee] bg-[#eef7fc] px-2 py-0.5 font-mono text-[11px] font-medium text-[#0a3654]">
                      {item.meta}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function DashboardGlobalSearch() {
  const { query, setQuery, trimmed, loading, result, error } = useGlobalSearch();
  const [activeGroup, setActiveGroup] = useState<GlobalSearchGroupKey | 'all'>('all');

  return (
    <section
      aria-label="Global search"
      className="rounded-2xl border border-[#cbe2ee] bg-white shadow-xs overflow-hidden"
    >
      <div className="flex items-center gap-3 px-4 py-3">
        <SearchIcon className="h-4 w-4 shrink-0 text-[#0d9488]" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search materials, categories, suppliers, yards, purchases, users..."
          aria-label="Search across workspace"
          className="w-full min-w-0 bg-transparent text-sm text-[#082e49] placeholder:text-[#6f93a8] focus:outline-none"
        />
        {trimmed !== '' && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setActiveGroup('all');
            }}
            className="shrink-0 rounded-md border border-[#cbe2ee] px-2 py-1 text-[11px] font-medium text-[#3d637a] hover:border-[#0a3654] hover:text-[#082e49] cursor-pointer"
          >
            Clear
          </button>
        )}
      </div>

      {trimmed !== '' && (
        <SearchResultsBody
          trimmed={trimmed}
          loading={loading}
          error={error}
          result={result}
          activeGroup={activeGroup}
          onSelectGroup={setActiveGroup}
        />
      )}
    </section>
  );
}

export function SpotlightSearchModal({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const { query, setQuery, trimmed, loading, result, error } = useGlobalSearch();
  const [activeGroup, setActiveGroup] = useState<GlobalSearchGroupKey | 'all'>('all');
  const [cursor, setCursor] = useState(0);

  const groups = result?.groups ?? [];
  const effectiveGroup: GlobalSearchGroupKey | 'all' =
    activeGroup !== 'all' && groups.some((g) => g.key === activeGroup)
      ? activeGroup
      : 'all';
  const visibleGroups =
    effectiveGroup === 'all'
      ? groups
      : groups.filter((g) => g.key === effectiveGroup);

  const flatEntries = visibleGroups.flatMap((group) =>
    group.items.map((item) => ({ key: `${group.key}:${item.id}`, href: item.href }))
  );
  const clampedCursor = Math.min(cursor, Math.max(0, flatEntries.length - 1));
  const highlightedEntry = flatEntries[clampedCursor];

  useEffect(() => {
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' && flatEntries.length > 0) {
      event.preventDefault();
      setCursor((c) => (c + 1) % flatEntries.length);
    } else if (event.key === 'ArrowUp' && flatEntries.length > 0) {
      event.preventDefault();
      setCursor((c) => (c - 1 + flatEntries.length) % flatEntries.length);
    } else if (event.key === 'Enter' && highlightedEntry) {
      event.preventDefault();
      onClose();
      router.push(highlightedEntry.href);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#041c2c]/60 px-4 pt-16 sm:pt-24"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Global workspace search"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl border border-[#cbe2ee] bg-white shadow-2xl overflow-hidden"
      >
        <div className="flex items-center gap-3 px-4 py-3.5">
          <SearchIcon className="h-4 w-4 shrink-0 text-[#0d9488]" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setCursor(0);
            }}
            onKeyDown={handleInputKeyDown}
            placeholder="Search materials, categories, suppliers, yards, purchases, users..."
            className="w-full min-w-0 bg-transparent text-sm text-[#082e49] placeholder:text-[#6f93a8] focus:outline-none"
          />
          {trimmed !== '' && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setCursor(0);
              }}
              className="shrink-0 rounded-md border border-[#cbe2ee] px-2 py-1 text-[11px] font-medium text-[#3d637a] hover:text-[#082e49] cursor-pointer"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-md border border-[#cbe2ee] bg-[#eef7fc] px-2 py-1 font-mono text-[11px] text-[#3d637a] hover:border-[#0a3654] cursor-pointer"
          >
            ESC
          </button>
        </div>

        {trimmed === '' ? (
          <div className="border-t border-[#e1f0f8] bg-[#eef7fc]/50 px-4 py-3 text-xs text-[#557a90]">
            Type a code, name, supplier, yard, invoice/PO number, or user email.
          </div>
        ) : (
          <SearchResultsBody
            trimmed={trimmed}
            loading={loading}
            error={error}
            result={result}
            activeGroup={activeGroup}
            onSelectGroup={(group) => {
              setActiveGroup(group);
              setCursor(0);
            }}
            onNavigate={onClose}
            highlightHref={highlightedEntry?.key}
          />
        )}
      </div>
    </div>
  );
}
