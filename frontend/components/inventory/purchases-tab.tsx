'use client';

import { FormEvent, useEffect, useState } from 'react';
import { PaginationBar } from '@/components/pagination-bar';
import { useToast } from '@/components/toast-provider';
import { ApiError, apiRequest } from '@/lib/api';
import type {
  LocationItem,
  MaterialItem,
  PaginatedResponse,
  PurchaseRecord,
  SupplierItem,
} from '@/lib/types';

interface PurchaseLineDraft {
  material_id: string;
  quantity: string;
  unit_cost: string;
}

export function PurchasesTab({
  canManage,
  currency,
  suppliers,
  locations,
  materials,
  refreshSignal,
  onPurchaseCreated,
}: {
  canManage: boolean;
  currency: string;
  suppliers: SupplierItem[];
  locations: LocationItem[];
  materials: MaterialItem[];
  refreshSignal: number;
  onPurchaseCreated: () => void;
}) {
  const toast = useToast();
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [search, setSearch] = useState('');
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [referenceNo, setReferenceNo] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<PurchaseLineDraft[]>([]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const requestKey = `${page}|${search.trim()}|${refreshSignal}`;
  const loading = loadedKey !== requestKey;

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({ page: String(page), per_page: '15' });
    if (search.trim()) params.set('search', search.trim());

    apiRequest<PaginatedResponse<PurchaseRecord>>(`/purchases?${params.toString()}`)
      .then((res) => {
        if (cancelled) return;
        setPurchases(res.data);
        setTotal(res.meta.total);
        setLastPage(res.meta.last_page);
        setError(null);
        setLoadedKey(requestKey);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Failed to load purchases.');
        setLoadedKey(requestKey);
      });

    return () => {
      cancelled = true;
    };
  }, [page, search, requestKey]);

  const openModal = () => {
    setReferenceNo('');
    setSupplierId(suppliers[0] ? String(suppliers[0].id) : '');
    setLocationId(locations[0] ? String(locations[0].id) : '');
    setPurchaseDate(new Date().toISOString().slice(0, 10));
    setNotes('');
    setLines([
      {
        material_id: materials[0] ? String(materials[0].id) : '',
        quantity: '10',
        unit_cost: '0',
      },
    ]);
    setFormError(null);
    setModalOpen(true);
  };

  const draftTotal = lines.reduce(
    (sum, line) => sum + Number(line.quantity || 0) * Number(line.unit_cost || 0),
    0,
  );

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setFormError(null);

    try {
      await apiRequest('/purchases', {
        method: 'POST',
        body: {
          reference_no: referenceNo.trim() || null,
          supplier_id: Number(supplierId),
          location_id: Number(locationId),
          purchase_date: purchaseDate,
          currency,
          notes: notes.trim() || null,
          items: lines.map((l) => ({
            material_id: Number(l.material_id),
            quantity: Number(l.quantity),
            unit_cost: Number(l.unit_cost),
          })),
        },
      });

      setModalOpen(false);
      onPurchaseCreated();
      toast.success('Purchase received into owned stock.');
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? (err.errors ? Object.values(err.errors)[0]?.[0] : undefined) ?? err.message
          : 'Unable to record purchase.';
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#cbe2ee] bg-white p-4 flex flex-wrap items-center justify-between gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search reference or supplier..."
          className="w-full sm:w-72 rounded-lg border border-[#bcd8e7] bg-[#f7fbfe] px-3 py-2 text-sm text-[#082e49] focus:border-[#0d9488] focus:bg-white focus:outline-none"
        />

        <div className="flex items-center gap-3">
          <span className="text-xs font-mono text-[#557a90]">{total} purchases</span>
          {canManage && (
            <button
              type="button"
              onClick={openModal}
              className="rounded-lg bg-[#14b8a6] px-3.5 py-2 text-xs font-semibold text-[#04282b] hover:bg-[#2dd4bf] transition-colors cursor-pointer"
            >
              + Receive Purchase
            </button>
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
            Loading purchases...
          </div>
        ) : purchases.length === 0 ? (
          <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
            No purchases recorded yet.
          </div>
        ) : (
          purchases.map((p) => (
            <div
              key={p.id}
              className="rounded-xl border border-[#cbe2ee] bg-white p-4 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-xs font-semibold text-[#082e49]">
                    {p.reference_no}
                  </p>
                  <p className="text-sm font-medium text-[#082e49]">
                    {p.supplier.name}
                  </p>
                </div>
                <span className="font-mono text-xs text-[#557a90]">
                  {p.purchase_date}
                </span>
              </div>
              <p className="text-xs text-[#3d637a]">
                {p.location.name} ·{' '}
                {p.items
                  .map((item) => `${item.quantity} × ${item.material?.code ?? 'Item'}`)
                  .join(', ')}
              </p>
              <div className="flex items-center justify-between border-t border-[#e1f0f8] pt-2">
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                    p.payment_status === 'paid'
                      ? 'bg-emerald-50 text-emerald-700'
                      : p.payment_status === 'partial'
                        ? 'bg-amber-50 text-amber-800'
                        : 'bg-rose-50 text-rose-700'
                  }`}
                >
                  {p.payment_status}
                </span>
                <span className="font-mono text-sm font-semibold text-[#0f766e]">
                  {p.total_cost.toLocaleString()} {p.currency}
                </span>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Desktop Compact Table */}
      <div className="hidden md:block rounded-xl border border-[#cbe2ee] bg-white overflow-hidden">
        <table className="w-full table-fixed text-left text-sm">
          <thead className="border-b border-[#cbe2ee] bg-[#f4fafe] text-xs font-mono uppercase text-[#557a90]">
            <tr>
              <th className="w-[18%] px-4 py-3">Reference</th>
              <th className="w-[13%] px-4 py-3">Date</th>
              <th className="w-[22%] px-4 py-3">Supplier</th>
              <th className="w-[17%] px-4 py-3">Yard</th>
              <th className="w-[14%] px-4 py-3">Items</th>
              <th className="w-[16%] px-4 py-3 text-right">Total / Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e1f0f8]">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-[#557a90]">
                  Loading received purchases...
                </td>
              </tr>
            ) : purchases.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-[#557a90]">
                  No purchases recorded yet.
                </td>
              </tr>
            ) : (
              purchases.map((p) => (
                <tr key={p.id} className="hover:bg-[#f4fafe]">
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-[#082e49] truncate">
                    {p.reference_no}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-[#557a90]">
                    {p.purchase_date}
                  </td>
                  <td className="px-4 py-3 text-[#082e49] truncate">
                    {p.supplier.name}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#3d637a] truncate">
                    {p.location.name}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#3d637a] truncate">
                    {p.items
                      .map(
                        (item) =>
                          `${item.quantity} × ${item.material?.code ?? 'Item'}`,
                      )
                      .join(', ')}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-[#082e49] whitespace-nowrap">
                    {p.total_cost.toLocaleString()} {p.currency}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <PaginationBar page={page} lastPage={lastPage} onPageChange={setPage} />

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#041c2c]/60 p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-[#cbe2ee] bg-white p-6 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-[#082e49]">
                Receive Purchased Stock
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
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
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    Supplier
                  </label>
                  <select
                    required
                    value={supplierId}
                    onChange={(e) => setSupplierId(e.target.value)}
                    className="w-full rounded-lg border border-[#bcd8e7] bg-white px-3 py-2 text-sm text-[#082e49]"
                  >
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    Receiving Yard
                  </label>
                  <select
                    required
                    value={locationId}
                    onChange={(e) => setLocationId(e.target.value)}
                    className="w-full rounded-lg border border-[#bcd8e7] bg-white px-3 py-2 text-sm text-[#082e49]"
                  >
                    {locations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name} ({l.code})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    Purchase Date
                  </label>
                  <input
                    type="date"
                    required
                    value={purchaseDate}
                    onChange={(e) => setPurchaseDate(e.target.value)}
                    className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 font-mono text-sm text-[#082e49]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    Reference No (optional)
                  </label>
                  <input
                    type="text"
                    value={referenceNo}
                    onChange={(e) => setReferenceNo(e.target.value)}
                    placeholder="Auto-generated if blank"
                    className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 font-mono text-sm text-[#082e49]"
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold uppercase text-[#3d637a]">
                    Purchased Materials
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      setLines((prev) => [
                        ...prev,
                        {
                          material_id: materials[0] ? String(materials[0].id) : '',
                          quantity: '1',
                          unit_cost: '0',
                        },
                      ])
                    }
                    className="text-xs font-medium text-[#0f766e] hover:underline cursor-pointer"
                  >
                    + Add Line
                  </button>
                </div>

                {lines.map((line, index) => (
                  <div
                    key={index}
                    className="grid grid-cols-12 gap-2 items-center rounded-lg border border-[#d6eaf5] bg-[#f4fafe] p-2.5"
                  >
                    <div className="col-span-12 sm:col-span-5">
                      <select
                        required
                        value={line.material_id}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((row, idx) =>
                              idx === index ? { ...row, material_id: e.target.value } : row,
                            ),
                          )
                        }
                        className="w-full rounded border border-[#bcd8e7] bg-white px-2.5 py-1.5 text-xs text-[#082e49]"
                      >
                        {materials.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.code} — {m.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="col-span-4 sm:col-span-2">
                      <input
                        type="number"
                        min="1"
                        required
                        placeholder="Qty"
                        value={line.quantity}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((row, idx) =>
                              idx === index ? { ...row, quantity: e.target.value } : row,
                            ),
                          )
                        }
                        className="w-full rounded border border-[#bcd8e7] bg-white px-2.5 py-1.5 font-mono text-xs text-[#082e49]"
                      />
                    </div>
                    <div className="col-span-6 sm:col-span-4">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        required
                        placeholder={`Unit cost (${currency})`}
                        value={line.unit_cost}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((row, idx) =>
                              idx === index ? { ...row, unit_cost: e.target.value } : row,
                            ),
                          )
                        }
                        className="w-full rounded border border-[#bcd8e7] bg-white px-2.5 py-1.5 font-mono text-xs text-[#082e49]"
                      />
                    </div>
                    <div className="col-span-2 sm:col-span-1 text-right">
                      {lines.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setLines((prev) => prev.filter((_, idx) => idx !== index))
                          }
                          className="text-xs text-rose-600 hover:underline cursor-pointer"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Notes
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Delivery docket or invoice note..."
                  className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                />
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[#e1f0f8]">
                <p className="text-sm font-semibold text-[#082e49]">
                  Total:{' '}
                  <span className="font-mono text-[#0f766e]">
                    {draftTotal.toLocaleString()} {currency}
                  </span>
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="rounded-lg border border-[#bcd8e7] px-4 py-2 text-sm font-medium text-[#3d637a] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-lg bg-[#0a3654] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0e4d73] disabled:opacity-60 cursor-pointer"
                  >
                    {saving ? 'Receiving...' : 'Receive into Stock'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
