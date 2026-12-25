'use client';

import { FormEvent, useState } from 'react';
import { useToast } from '@/components/toast-provider';
import { ApiError, apiRequest } from '@/lib/api';
import type { RentalOrderSummary, ReturnInspectionRecord } from '@/lib/types';

function localToday(): string {
  const dt = new Date();
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

interface ReturnLineInput {
  order_allocation_id: number;
  material_name: string;
  material_code: string;
  unit: string;
  source_label: string;
  origin: string;
  remaining_out: number;
  unit_replacement_value: number;
  returned_good_qty: string;
  damaged_qty: string;
  under_repair_qty: string;
  lost_qty: string;
  auto_balance_good: boolean;
  repair_fee: string;
  replacement_fee: string;
  notes: string;
}

export function ReturnInspectionModal({
  order,
  onClose,
  onRecorded,
}: {
  order: RentalOrderSummary;
  onClose: () => void;
  onRecorded: (inspection: ReturnInspectionRecord) => void;
}) {
  const toast = useToast();

  const [returnDate, setReturnDate] = useState(() => localToday());
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [lines, setLines] = useState<ReturnLineInput[]>(() => {
    const list: ReturnLineInput[] = [];
    for (const item of order.items ?? []) {
      const unitRep = Number(item.material?.replacement_value ?? 0);
      for (const alloc of item.allocations) {
        const remainingOut = Math.max(0, alloc.dispatched_qty - alloc.returned_qty);
        if (remainingOut <= 0) continue;
        list.push({
          order_allocation_id: alloc.id,
          material_name: item.material?.name ?? 'Material',
          material_code: item.material?.code ?? '',
          unit: item.material?.unit ?? 'Unit',
          source_label: alloc.source_type === 'owned' ? 'Owned' : 'Supplier',
          origin:
            alloc.source_type === 'owned'
              ? `${alloc.location?.name ?? 'Yard'} (${alloc.location?.code ?? ''})`
              : alloc.supplier?.name ?? 'Supplier',
          remaining_out: remainingOut,
          unit_replacement_value: unitRep,
          returned_good_qty: String(remainingOut),
          damaged_qty: '0',
          under_repair_qty: '0',
          lost_qty: '0',
          auto_balance_good: true,
          repair_fee: '0',
          replacement_fee: '0',
          notes: '',
        });
      }
    }
    return list;
  });

  const updateLine = (allocId: number, patch: Partial<ReturnLineInput>) => {
    setLines((prev) =>
      prev.map((row) => {
        if (row.order_allocation_id !== allocId) return row;
        const next: ReturnLineInput = { ...row, ...patch };

        if (patch.returned_good_qty !== undefined && patch.auto_balance_good !== true) {
          next.auto_balance_good = false;
        }

        const damaged = Number.parseInt(next.damaged_qty, 10) || 0;
        const underRepair = Number.parseInt(next.under_repair_qty, 10) || 0;
        const lost = Number.parseInt(next.lost_qty, 10) || 0;

        if (next.auto_balance_good) {
          next.returned_good_qty = String(
            Math.max(0, next.remaining_out - (damaged + underRepair + lost))
          );
        }

        if (patch.lost_qty !== undefined && row.unit_replacement_value > 0) {
          next.replacement_fee = String(lost * row.unit_replacement_value);
        }

        return next;
      })
    );
    setFormError(null);
  };

  const hasOverLimit = lines.some((l) => {
    const sum =
      (Number.parseInt(l.returned_good_qty, 10) || 0) +
      (Number.parseInt(l.damaged_qty, 10) || 0) +
      (Number.parseInt(l.under_repair_qty, 10) || 0) +
      (Number.parseInt(l.lost_qty, 10) || 0);
    return sum > l.remaining_out;
  });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (hasOverLimit) {
      setFormError('Accounted total cannot exceed outstanding units on site.');
      return;
    }

    const payloadItems = lines
      .map((l) => ({
        order_allocation_id: l.order_allocation_id,
        returned_good_qty: Number.parseInt(l.returned_good_qty, 10) || 0,
        damaged_qty: Number.parseInt(l.damaged_qty, 10) || 0,
        under_repair_qty: Number.parseInt(l.under_repair_qty, 10) || 0,
        lost_qty: Number.parseInt(l.lost_qty, 10) || 0,
        repair_fee: Number.parseFloat(l.repair_fee) || 0,
        replacement_fee: Number.parseFloat(l.replacement_fee) || 0,
        notes: l.notes.trim() || null,
      }))
      .filter(
        (l) =>
          l.returned_good_qty +
            l.damaged_qty +
            l.under_repair_qty +
            l.lost_qty >
          0
      );

    if (payloadItems.length === 0) {
      setFormError('Enter at least 1 returned, damaged, repair, or lost unit.');
      return;
    }

    setSaving(true);
    setFormError(null);

    try {
      const res = await apiRequest<{
        message: string;
        return_inspection: ReturnInspectionRecord;
      }>(`/rental-orders/${order.id}/returns`, {
        method: 'POST',
        body: {
          return_date: returnDate,
          notes: notes.trim() || null,
          items: payloadItems,
        },
      });
      toast.success(res.message);
      onRecorded(res.return_inspection);
    } catch (err: unknown) {
      const msg =
        err instanceof ApiError
          ? (err.errors ? Object.values(err.errors)[0]?.[0] : undefined) ?? err.message
          : 'Unable to record return inspection.';
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[55] flex items-center justify-center bg-[#041c2c]/65 p-3 sm:p-5 print:hidden"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl rounded-2xl border border-[#cbe2ee] bg-white shadow-2xl max-h-[92vh] flex flex-col overflow-hidden"
      >
        <div className="border-b border-[#e1f0f8] px-6 py-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#082e49]">
              Record Return Inspection · {order.order_number}
            </h2>
            <p className="text-xs text-[#557a90]">
              {order.customer?.name} · Closes stock loop for good, damaged, under-repair, and lost units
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

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          {formError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
              {formError}
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#082e49]">
                Actual Return Date
              </label>
              <input
                type="date"
                required
                value={returnDate}
                onChange={(e) => setReturnDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#082e49]">
                Inspection Notes (Optional)
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Truck unloading condition, partial batch..."
                className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
              />
            </div>
          </div>

          {lines.length === 0 ? (
            <p className="rounded-xl border border-[#e1f0f8] px-4 py-5 text-center text-xs text-[#557a90]">
              All dispatched units for this order have already been accounted for.
            </p>
          ) : (
            <div className="space-y-3">
              {lines.map((line) => {
                const enteredSum =
                  (Number.parseInt(line.returned_good_qty, 10) || 0) +
                  (Number.parseInt(line.damaged_qty, 10) || 0) +
                  (Number.parseInt(line.under_repair_qty, 10) || 0) +
                  (Number.parseInt(line.lost_qty, 10) || 0);
                const overLimit = enteredSum > line.remaining_out;

                return (
                  <div
                    key={line.order_allocation_id}
                    className={`rounded-xl border p-4 space-y-3 text-xs ${
                      overLimit
                        ? 'border-rose-300 bg-rose-50/40'
                        : 'border-[#cbe2ee] bg-[#f4fafe]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-sm text-[#082e49]">
                          {line.material_name} ({line.material_code})
                        </p>
                        <p className="text-[#557a90]">
                          {line.source_label}: {line.origin} · Outstanding:{' '}
                          <span className="font-mono font-bold text-[#0a3654]">
                            {line.remaining_out} {line.unit}
                          </span>
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {!line.auto_balance_good && (
                          <button
                            type="button"
                            onClick={() =>
                              updateLine(line.order_allocation_id, {
                                auto_balance_good: true,
                              })
                            }
                            className="rounded border border-[#bcd8e7] bg-white px-2 py-0.5 text-[11px] font-medium text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
                          >
                            Auto-balance Good
                          </button>
                        )}
                        <span
                          className={`font-mono font-semibold ${
                            overLimit ? 'text-rose-700' : 'text-[#0f766e]'
                          }`}
                        >
                          Accounted: {enteredSum} / {line.remaining_out}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#557a90]">
                      <span>
                        {line.auto_balance_good
                          ? 'Good (Yard) auto-adjusts as Damaged, Repair, or Lost changes (edit Good directly for partial return).'
                          : `Partial / manual Good mode · Remaining out after return: ${Math.max(
                              0,
                              line.remaining_out - enteredSum
                            )} ${line.unit}`}
                      </span>
                      {line.unit_replacement_value > 0 && (
                        <span className="font-mono">
                          Lost rate: {line.unit_replacement_value.toLocaleString()}{' '}
                          {order.currency}/{line.unit}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-medium text-emerald-800">
                          Good (Yard)
                        </label>
                        <input
                          type="number"
                          min="0"
                          max={line.remaining_out}
                          value={line.returned_good_qty}
                          onChange={(e) =>
                            updateLine(line.order_allocation_id, {
                              returned_good_qty: e.target.value,
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-[#bcd8e7] bg-white px-2.5 py-1.5 font-mono text-xs text-[#082e49]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-amber-800">
                          Damaged
                        </label>
                        <input
                          type="number"
                          min="0"
                          max={line.remaining_out}
                          value={line.damaged_qty}
                          onChange={(e) =>
                            updateLine(line.order_allocation_id, {
                              damaged_qty: e.target.value,
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-[#bcd8e7] bg-white px-2.5 py-1.5 font-mono text-xs text-[#082e49]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-sky-800">
                          Under Repair
                        </label>
                        <input
                          type="number"
                          min="0"
                          max={line.remaining_out}
                          value={line.under_repair_qty}
                          onChange={(e) =>
                            updateLine(line.order_allocation_id, {
                              under_repair_qty: e.target.value,
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-[#bcd8e7] bg-white px-2.5 py-1.5 font-mono text-xs text-[#082e49]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-rose-700">
                          Lost / Missing
                        </label>
                        <input
                          type="number"
                          min="0"
                          max={line.remaining_out}
                          value={line.lost_qty}
                          onChange={(e) =>
                            updateLine(line.order_allocation_id, {
                              lost_qty: e.target.value,
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-[#bcd8e7] bg-white px-2.5 py-1.5 font-mono text-xs text-[#082e49]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[#3d637a]">
                          Repair Fee ({order.currency})
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={line.repair_fee}
                          onChange={(e) =>
                            updateLine(line.order_allocation_id, {
                              repair_fee: e.target.value,
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-[#bcd8e7] bg-white px-2.5 py-1.5 font-mono text-xs text-[#082e49]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[#3d637a]">
                          Lost Fee ({order.currency})
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={line.replacement_fee}
                          onChange={(e) =>
                            updateLine(line.order_allocation_id, {
                              replacement_fee: e.target.value,
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-[#bcd8e7] bg-white px-2.5 py-1.5 font-mono text-xs text-[#082e49]"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex justify-end gap-2 border-t border-[#e1f0f8] pt-3">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#bcd8e7] px-4 py-2 text-sm text-[#3d637a] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || lines.length === 0 || hasOverLimit}
              className="rounded-lg bg-[#14b8a6] px-4 py-2 text-sm font-semibold text-[#04282b] hover:bg-[#2dd4bf] disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Recording...' : 'Confirm Return Inspection'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
