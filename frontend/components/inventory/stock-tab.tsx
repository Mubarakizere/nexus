'use client';

import { FormEvent, useEffect, useState } from 'react';
import { PaginationBar } from '@/components/pagination-bar';
import { useToast } from '@/components/toast-provider';
import { ApiError, apiRequest } from '@/lib/api';
import type {
  LocationItem,
  MaterialItem,
  PaginatedResponse,
  StockBalanceRow,
  StockConditionValue,
} from '@/lib/types';

type ModalMode = 'opening' | 'adjust' | 'transfer' | null;

const CONDITION_LABELS: Record<StockConditionValue, string> = {
  available: 'Available',
  damaged: 'Damaged',
  under_repair: 'Under Repair',
  lost: 'Lost',
};

export function StockTab({
  canManage,
  locations,
  materials,
  refreshSignal,
  onStockMutated,
}: {
  canManage: boolean;
  locations: LocationItem[];
  materials: MaterialItem[];
  refreshSignal: number;
  onStockMutated: () => void;
}) {
  const toast = useToast();
  const [rows, setRows] = useState<StockBalanceRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [search, setSearch] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [modalMode, setModalMode] = useState<ModalMode>(null);
  const [materialId, setMaterialId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [toLocationId, setToLocationId] = useState('');
  const [fromCondition, setFromCondition] = useState<StockConditionValue>('available');
  const [toCondition, setToCondition] = useState<StockConditionValue>('damaged');
  const [quantity, setQuantity] = useState('1');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const requestKey = `${page}|${search.trim()}|${locationFilter}|${lowStockOnly}|${refreshSignal}`;
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ page: String(page), per_page: '20' });
    if (search.trim()) params.set('search', search.trim());
    if (locationFilter) params.set('location_id', locationFilter);
    if (lowStockOnly) params.set('low_stock_only', '1');

    apiRequest<PaginatedResponse<StockBalanceRow>>(`/stock?${params.toString()}`)
      .then((res) => {
        if (cancelled) return;
        setRows(res.data);
        setTotal(res.meta.total);
        setLastPage(res.meta.last_page);
        setError(null);
        setLoadedKey(requestKey);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Failed to load stock balances.');
        setLoadedKey(requestKey);
      });

    return () => {
      cancelled = true;
    };
  }, [page, search, locationFilter, lowStockOnly, requestKey]);

  const openModal = (mode: ModalMode, presetRow?: StockBalanceRow) => {
    setModalMode(mode);
    setMaterialId(
      presetRow
        ? String(presetRow.material.id)
        : materials[0]
          ? String(materials[0].id)
          : '',
    );
    setLocationId(
      presetRow
        ? String(presetRow.location.id)
        : locations[0]
          ? String(locations[0].id)
          : '',
    );
    setToLocationId(locations[1] ? String(locations[1].id) : '');
    setFromCondition('available');
    setToCondition(mode === 'opening' ? 'available' : 'damaged');
    setQuantity('1');
    setReason('');
    setFormError(null);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!modalMode) return;

    setSaving(true);
    setFormError(null);

    try {
      if (modalMode === 'opening') {
        await apiRequest('/stock/opening', {
          method: 'POST',
          body: {
            material_id: Number(materialId),
            location_id: Number(locationId),
            condition: toCondition,
            quantity: Number(quantity),
            reason,
          },
        });
      } else if (modalMode === 'adjust') {
        await apiRequest('/stock/adjust', {
          method: 'POST',
          body: {
            material_id: Number(materialId),
            location_id: Number(locationId),
            from_condition: fromCondition,
            to_condition: toCondition,
            quantity: Number(quantity),
            reason,
          },
        });
      } else if (modalMode === 'transfer') {
        await apiRequest('/stock/transfer', {
          method: 'POST',
          body: {
            material_id: Number(materialId),
            from_location_id: Number(locationId),
            to_location_id: Number(toLocationId),
            quantity: Number(quantity),
            reason,
          },
        });
      }

      setModalMode(null);
      onStockMutated();
      toast.success(
        modalMode === 'opening'
          ? 'Opening stock recorded.'
          : modalMode === 'adjust'
            ? 'Stock condition updated.'
            : 'Stock transferred between yards.',
      );
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? (err.errors ? Object.values(err.errors)[0]?.[0] : undefined) ?? err.message
          : 'Failed to update stock.';
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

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
            placeholder="Filter by material name or SKU..."
            className="w-full sm:w-64 rounded-lg border border-[#bcd8e7] bg-[#f7fbfe] px-3 py-2 text-sm text-[#082e49] focus:border-[#0d9488] focus:bg-white focus:outline-none"
          />
          <select
            value={locationFilter}
            onChange={(e) => {
              setLocationFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-[#bcd8e7] bg-white px-3 py-2 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
          >
            <option value="">All yards</option>
            {locations.map((loc) => (
              <option key={loc.id} value={loc.id}>
                {loc.name}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-xs font-medium text-[#082e49] cursor-pointer">
            <input
              type="checkbox"
              checked={lowStockOnly}
              onChange={(e) => {
                setLowStockOnly(e.target.checked);
                setPage(1);
              }}
              className="h-4 w-4 rounded border-[#bcd8e7] accent-[#0d9488]"
            />
            Low stock only
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-mono text-[#557a90] mr-1">{total} rows</span>
          {canManage && (
            <>
              <button
                type="button"
                onClick={() => openModal('opening')}
                className="rounded-lg border border-[#14b8a6] bg-white px-3 py-1.5 text-xs font-semibold text-[#0f766e] hover:bg-[#f0fdfa] cursor-pointer"
              >
                + Opening Stock
              </button>
              <button
                type="button"
                onClick={() => openModal('adjust')}
                className="rounded-lg bg-[#0a3654] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0e4d73] cursor-pointer"
              >
                Adjust Condition
              </button>
              <button
                type="button"
                onClick={() => openModal('transfer')}
                className="rounded-lg border border-[#bcd8e7] bg-white px-3 py-1.5 text-xs font-medium text-[#082e49] hover:border-[#0a3654] cursor-pointer"
              >
                Transfer Yard
              </button>
            </>
          )}
        </div>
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
            Loading owned stock...
          </div>
        ) : rows.length === 0 ? (
          <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
            No stock balances found yet.
          </div>
        ) : (
          rows.map((row) => (
            <div
              key={row.id}
              className="rounded-xl border border-[#cbe2ee] bg-white p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-[#082e49] truncate">
                    {row.material.name}
                  </p>
                  <p className="text-xs text-[#557a90]">
                    <span className="font-mono text-[#0f766e]">{row.material.code}</span>
                    {' · '}
                    {row.location.name}
                  </p>
                </div>
                {row.is_low_stock && (
                  <span className="shrink-0 rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-medium text-rose-700">
                    Low
                  </span>
                )}
              </div>
              <div className="grid grid-cols-4 gap-2 text-center border-t border-[#e1f0f8] pt-2.5 text-xs">
                <div>
                  <p className="text-[10px] text-[#557a90]">In Yard</p>
                  <p className="font-mono font-semibold text-[#082e49]">
                    {row.available_qty}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-[#557a90]">Out</p>
                  <p className="font-mono font-semibold text-[#0f766e]">
                    {row.out_qty ?? 0}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-[#557a90]">Damaged</p>
                  <p className="font-mono text-[#3d637a]">
                    {row.damaged_qty + row.under_repair_qty}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-[#557a90]">Total</p>
                  <p className="font-mono font-medium text-[#082e49]">{row.total_qty}</p>
                </div>
              </div>
              {canManage && (
                <div className="flex justify-end border-t border-[#e1f0f8] pt-2.5">
                  <button
                    type="button"
                    onClick={() => openModal('adjust', row)}
                    className="rounded-md border border-[#bcd8e7] px-3 py-1 text-xs font-medium text-[#0a3654]"
                  >
                    Adjust Condition
                  </button>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Desktop Compact Table */}
      <div className="hidden md:block rounded-xl border border-[#cbe2ee] bg-white overflow-hidden">
        <table className="w-full table-fixed text-left text-sm">
          <thead className="border-b border-[#cbe2ee] bg-[#f4fafe] text-xs font-mono uppercase text-[#557a90]">
            <tr>
              <th className="w-[28%] px-3 py-2.5">Material</th>
              <th className="w-[18%] px-3 py-2.5">Yard</th>
              <th className="w-[12%] px-3 py-2.5 text-right">In Yard</th>
              <th className="w-[10%] px-3 py-2.5 text-right">Out</th>
              <th className="w-[12%] px-3 py-2.5 text-right">Dmg / Rep</th>
              <th className="w-[9%] px-3 py-2.5 text-right">Total</th>
              {canManage && <th className="w-[11%] px-3 py-2.5 text-right">Action</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e1f0f8]">
            {loading ? (
              <tr>
                <td
                  colSpan={canManage ? 7 : 6}
                  className="px-3 py-6 text-center text-[#557a90]"
                >
                  Loading owned stock...
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td
                  colSpan={canManage ? 7 : 6}
                  className="px-3 py-6 text-center text-[#557a90]"
                >
                  No stock balances found yet. Receive a purchase or record opening stock.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id} className="hover:bg-[#f4fafe]">
                  <td className="px-3 py-2.5">
                    <p className="font-medium text-[#082e49] truncate">
                      {row.material.name}
                    </p>
                    <p className="text-xs font-mono text-[#0f766e] truncate">
                      {row.material.code} · {row.material.unit}
                    </p>
                  </td>
                  <td className="px-3 py-2.5 text-xs text-[#3d637a] truncate">
                    <span className="font-medium text-[#082e49]">
                      {row.location.name}
                    </span>{' '}
                    <span className="font-mono text-[#557a90]">
                      ({row.location.code})
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right whitespace-nowrap">
                    <span className="font-mono font-semibold text-[#082e49]">
                      {row.available_qty}
                    </span>
                    {row.is_low_stock && (
                      <span className="ml-1 rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-medium text-rose-700">
                        Low
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono font-semibold text-[#0f766e] whitespace-nowrap">
                    {row.out_qty ?? 0}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono text-xs text-[#3d637a] whitespace-nowrap">
                    {row.damaged_qty + row.under_repair_qty}
                    {row.lost_qty > 0 ? ` · ${row.lost_qty} lost` : ''}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono font-medium text-[#082e49]">
                    {row.total_qty}
                  </td>
                  {canManage && (
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openModal('adjust', row)}
                        className="rounded-md border border-[#bcd8e7] px-2 py-1 text-xs font-medium text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
                      >
                        Adjust
                      </button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <PaginationBar page={page} lastPage={lastPage} onPageChange={setPage} />

      {modalMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#041c2c]/60 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#cbe2ee] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-[#082e49]">
                {modalMode === 'opening'
                  ? 'Record Opening Stock'
                  : modalMode === 'adjust'
                    ? 'Adjust Item Condition'
                    : 'Transfer Stock Between Yards'}
              </h2>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="text-sm text-[#557a90] hover:text-[#082e49] cursor-pointer"
              >
                Close
              </button>
            </div>

            {formError && (
              <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Material
                </label>
                <select
                  required
                  value={materialId}
                  onChange={(e) => setMaterialId(e.target.value)}
                  className="w-full rounded-lg border border-[#bcd8e7] bg-white px-3 py-2 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
                >
                  {materials.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.code} — {m.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  {modalMode === 'transfer' ? 'From Yard' : 'Yard / Location'}
                </label>
                <select
                  required
                  value={locationId}
                  onChange={(e) => setLocationId(e.target.value)}
                  className="w-full rounded-lg border border-[#bcd8e7] bg-white px-3 py-2 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
                >
                  {locations.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name} ({l.code})
                    </option>
                  ))}
                </select>
              </div>

              {modalMode === 'transfer' && (
                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    Destination Yard
                  </label>
                  <select
                    required
                    value={toLocationId}
                    onChange={(e) => setToLocationId(e.target.value)}
                    className="w-full rounded-lg border border-[#bcd8e7] bg-white px-3 py-2 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
                  >
                    {locations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name} ({l.code})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {modalMode === 'adjust' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#0a3654] mb-1">
                      From Condition
                    </label>
                    <select
                      value={fromCondition}
                      onChange={(e) =>
                        setFromCondition(e.target.value as StockConditionValue)
                      }
                      className="w-full rounded-lg border border-[#bcd8e7] bg-white px-3 py-2 text-sm text-[#082e49]"
                    >
                      {Object.entries(CONDITION_LABELS).map(([val, lbl]) => (
                        <option key={val} value={val}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#0a3654] mb-1">
                      To Condition
                    </label>
                    <select
                      value={toCondition}
                      onChange={(e) =>
                        setToCondition(e.target.value as StockConditionValue)
                      }
                      className="w-full rounded-lg border border-[#bcd8e7] bg-white px-3 py-2 text-sm text-[#082e49]"
                    >
                      {Object.entries(CONDITION_LABELS).map(([val, lbl]) => (
                        <option key={val} value={val}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {modalMode === 'opening' && (
                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    Condition Bucket
                  </label>
                  <select
                    value={toCondition}
                    onChange={(e) =>
                      setToCondition(e.target.value as StockConditionValue)
                    }
                    className="w-full rounded-lg border border-[#bcd8e7] bg-white px-3 py-2 text-sm text-[#082e49]"
                  >
                    {Object.entries(CONDITION_LABELS).map(([val, lbl]) => (
                      <option key={val} value={val}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Quantity
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 font-mono text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Reason / Note
                </label>
                <input
                  type="text"
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="e.g. Yard count, bent tubes sent to repair..."
                  className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  className="rounded-lg border border-[#bcd8e7] px-4 py-2 text-sm font-medium text-[#3d637a] hover:bg-[#eef7fc] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#0a3654] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0e4d73] disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Updating...' : 'Confirm'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
