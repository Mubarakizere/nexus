'use client';

import { useEffect, useState } from 'react';
import { PaginationBar } from '@/components/pagination-bar';
import { apiRequest } from '@/lib/api';
import type {
  LocationItem,
  PaginatedResponse,
  StockMovementItem,
} from '@/lib/types';

export function MovementsTab({
  locations,
  refreshSignal,
}: {
  locations: LocationItem[];
  refreshSignal: number;
}) {
  const [movements, setMovements] = useState<StockMovementItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [search, setSearch] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const requestKey = `${page}|${search.trim()}|${locationFilter}|${typeFilter}|${refreshSignal}`;
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ page: String(page), per_page: '20' });
    if (search.trim()) params.set('search', search.trim());
    if (locationFilter) params.set('location_id', locationFilter);
    if (typeFilter) params.set('movement_type', typeFilter);

    apiRequest<PaginatedResponse<StockMovementItem>>(
      `/stock/movements?${params.toString()}`,
    )
      .then((res) => {
        if (cancelled) return;
        setMovements(res.data);
        setTotal(res.meta.total);
        setLastPage(res.meta.last_page);
        setError(null);
        setLoadedKey(requestKey);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Failed to load movements.');
        setLoadedKey(requestKey);
      });

    return () => {
      cancelled = true;
    };
  }, [page, search, locationFilter, typeFilter, requestKey]);

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#cbe2ee] bg-white p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search material or reason..."
            className="w-full sm:w-64 rounded-lg border border-[#bcd8e7] bg-[#f7fbfe] px-3 py-2 text-sm text-[#082e49] focus:border-[#0d9488] focus:bg-white focus:outline-none"
          />
          <select
            value={locationFilter}
            onChange={(e) => {
              setLocationFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-[#bcd8e7] bg-white px-3 py-2 text-sm text-[#082e49]"
          >
            <option value="">All yards</option>
            {locations.map((loc) => (
              <option key={loc.id} value={loc.id}>
                {loc.name}
              </option>
            ))}
          </select>
          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-[#bcd8e7] bg-white px-3 py-2 text-sm text-[#082e49]"
          >
            <option value="">All movement types</option>
            <option value="purchase_in">Purchase Received</option>
            <option value="opening_stock">Opening Stock</option>
            <option value="condition_adjustment">Condition Adjustment</option>
            <option value="transfer_out">Yard Transfer Out</option>
            <option value="transfer_in">Yard Transfer In</option>
            <option value="rental_dispatch_out">Rental Dispatched</option>
          </select>
        </div>

        <span className="text-xs font-mono text-[#557a90]">{total} movements</span>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* Mobile Cards */}
      <div className="grid gap-3 md:hidden">
        {loading ? (
          <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
            Loading movements...
          </div>
        ) : movements.length === 0 ? (
          <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
            No movements recorded yet.
          </div>
        ) : (
          movements.map((m) => (
            <div
              key={m.id}
              className="rounded-xl border border-[#cbe2ee] bg-white p-4 space-y-2"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-[#082e49] truncate">
                    {m.material.name}
                  </p>
                  <p className="text-xs font-mono text-[#0f766e]">
                    {m.material.code} · {m.location?.name ?? 'Direct Supplier'}
                  </p>
                </div>
                <span className="font-mono text-sm font-semibold text-[#082e49] shrink-0">
                  {m.quantity}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="rounded bg-[#14b8a6]/12 border border-[#14b8a6]/30 px-2 py-0.5 font-medium text-[#0f766e]">
                  {m.movement_label}
                </span>
                <span className="font-mono text-[#557a90]">
                  {new Date(m.moved_at).toLocaleDateString()}
                </span>
              </div>
              {m.reason && <p className="text-xs text-[#3d637a]">{m.reason}</p>}
            </div>
          ))
        )}
      </div>

      {/* Desktop Compact Table */}
      <div className="hidden md:block rounded-xl border border-[#cbe2ee] bg-white overflow-hidden">
        <table className="w-full table-fixed text-left text-sm">
          <thead className="border-b border-[#cbe2ee] bg-[#f4fafe] text-xs font-mono uppercase text-[#557a90]">
            <tr>
              <th className="w-[16%] px-4 py-3">Date</th>
              <th className="w-[24%] px-4 py-3">Material</th>
              <th className="w-[15%] px-4 py-3">Yard</th>
              <th className="w-[16%] px-4 py-3">Movement</th>
              <th className="w-[9%] px-4 py-3 text-right">Qty</th>
              <th className="w-[20%] px-4 py-3">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e1f0f8]">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-[#557a90]">
                  Loading movement ledger...
                </td>
              </tr>
            ) : movements.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-[#557a90]">
                  No stock movements recorded yet.
                </td>
              </tr>
            ) : (
              movements.map((m) => (
                <tr key={m.id} className="hover:bg-[#f4fafe]">
                  <td className="px-4 py-3 font-mono text-xs text-[#557a90] truncate">
                    {new Date(m.moved_at).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3">
                    <p className="font-medium text-[#082e49] truncate">
                      {m.material.name}
                    </p>
                    <p className="text-xs font-mono text-[#0f766e]">
                      {m.material.code}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-xs text-[#3d637a] truncate">
                    {m.location?.name ?? 'Direct Supplier'}
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-block truncate max-w-full rounded bg-[#14b8a6]/12 border border-[#14b8a6]/30 px-2 py-0.5 text-[11px] font-medium text-[#0f766e]">
                      {m.movement_label}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-[#082e49]">
                    {m.quantity}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#3d637a] truncate">
                    {m.from_condition_label && m.to_condition_label
                      ? `${m.from_condition_label} → ${m.to_condition_label}`
                      : m.reason ?? m.to_condition_label ?? '—'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <PaginationBar page={page} lastPage={lastPage} onPageChange={setPage} />
    </div>
  );
}
