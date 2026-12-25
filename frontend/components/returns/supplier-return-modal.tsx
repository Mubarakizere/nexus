'use client';

import { FormEvent, useState } from 'react';
import { useToast } from '@/components/toast-provider';
import { ApiError, apiRequest } from '@/lib/api';
import type { SupplierReturnRow } from '@/lib/types';

function localToday(): string {
  const dt = new Date();
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function SupplierReturnModal({
  row,
  onClose,
  onRecorded,
}: {
  row: SupplierReturnRow;
  onClose: () => void;
  onRecorded: () => void;
}) {
  const toast = useToast();
  const [quantity, setQuantity] = useState(String(row.remaining_supplier_return_qty));
  const [returnedAt, setReturnedAt] = useState(() => localToday());
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const qty = Number.parseInt(quantity, 10) || 0;
    if (qty <= 0 || qty > row.remaining_supplier_return_qty) {
      setError(`Enter a quantity between 1 and ${row.remaining_supplier_return_qty}.`);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const res = await apiRequest<{ message: string }>(
        `/order-allocations/${row.id}/supplier-return`,
        {
          method: 'POST',
          body: {
            quantity: qty,
            returned_at: returnedAt || null,
            notes: notes.trim() || null,
          },
        }
      );
      toast.success(res.message);
      onRecorded();
    } catch (err: unknown) {
      const msg =
        err instanceof ApiError
          ? (err.errors ? Object.values(err.errors)[0]?.[0] : undefined) ?? err.message
          : 'Unable to record supplier return.';
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[55] flex items-center justify-center bg-[#041c2c]/65 p-3 print:hidden"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-[#cbe2ee] bg-white shadow-2xl overflow-hidden"
      >
        <div className="border-b border-[#e1f0f8] px-5 py-4 flex items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#082e49]">
              Return Stock to Supplier
            </h2>
            <p className="text-xs text-[#557a90]">
              {row.supplier_name} · {row.order_number}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[#cbe2ee] px-2.5 py-1 text-xs text-[#3d637a] cursor-pointer"
          >
            Close
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 text-xs">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-rose-800">
              {error}
            </div>
          )}

          <div className="rounded-xl border border-[#cbe2ee] bg-[#f4fafe] p-3 space-y-1">
            <p className="font-semibold text-sm text-[#082e49]">
              {row.material_name} ({row.material_code})
            </p>
            <p className="text-[#557a90]">
              Returned from customer: <strong>{row.returned_from_customer_qty}</strong> ·
              Remaining to supplier:{' '}
              <strong className="font-mono text-[#0a3654]">
                {row.remaining_supplier_return_qty} {row.unit}
              </strong>
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-[#082e49] mb-1">
                Quantity Returned
              </label>
              <input
                type="number"
                required
                min="1"
                max={row.remaining_supplier_return_qty}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 font-mono text-sm text-[#082e49]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#082e49] mb-1">
                Return Date
              </label>
              <input
                type="date"
                required
                value={returnedAt}
                onChange={(e) => setReturnedAt(e.target.value)}
                className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
              />
            </div>
          </div>

          <div>
            <label className="block font-medium text-[#082e49] mb-1">
              Handover / Gate Note (Optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Supplier yard receipt, driver..."
              className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#bcd8e7] px-3.5 py-2 text-xs text-[#3d637a] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#14b8a6] px-4 py-2 text-xs font-semibold text-[#04282b] hover:bg-[#2dd4bf] disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Mark Returned to Supplier'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
