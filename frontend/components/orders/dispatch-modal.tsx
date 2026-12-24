'use client';

import { FormEvent, useState } from 'react';
import { useToast } from '@/components/toast-provider';
import { ApiError, apiRequest } from '@/lib/api';
import type { DispatchRecord, RentalOrderSummary } from '@/lib/types';

function localToday(): string {
  const dt = new Date();
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

interface DispatchLineInput {
  order_allocation_id: number;
  material_name: string;
  material_code: string;
  unit: string;
  source_label: string;
  origin: string;
  remaining_qty: number;
  quantity: string;
}

export function DispatchModal({
  order,
  onClose,
  onDispatched,
}: {
  order: RentalOrderSummary;
  onClose: () => void;
  onDispatched: (dispatch: DispatchRecord) => void;
}) {
  const toast = useToast();

  const defaultDestination =
    [order.job_site?.site_name, order.job_site?.address]
      .filter(Boolean)
      .join(' — ') ||
    order.customer?.name ||
    '';

  const [dispatchDate, setDispatchDate] = useState(() => localToday());
  const [destination, setDestination] = useState(() => defaultDestination);
  const [projectPlotNo, setProjectPlotNo] = useState(
    () => order.job_site?.site_name ?? ''
  );
  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [vehiclePlate, setVehiclePlate] = useState('');
  const [receiverName, setReceiverName] = useState(
    () => order.job_site?.site_contact ?? ''
  );
  const [receiverSignatureFile, setReceiverSignatureFile] = useState<File | null>(null);
  const [notes, setNotes] = useState('');

  const [lines, setLines] = useState<DispatchLineInput[]>(() => {
    const rows: DispatchLineInput[] = [];
    for (const item of order.items ?? []) {
      for (const alloc of item.allocations) {
        const remaining = Math.max(0, alloc.allocated_qty - alloc.dispatched_qty);
        if (remaining <= 0) continue;
        rows.push({
          order_allocation_id: alloc.id,
          material_name: item.material?.name ?? 'Material',
          material_code: item.material?.code ?? '',
          unit: item.material?.unit ?? 'Unit',
          source_label: alloc.source_type === 'owned' ? 'Owned' : 'Supplier',
          origin:
            alloc.source_type === 'owned'
              ? `${alloc.location?.name ?? 'Yard'} (${alloc.location?.code ?? ''})`
              : alloc.supplier?.name ?? 'Supplier',
          remaining_qty: remaining,
          quantity: String(remaining),
        });
      }
    }
    return rows;
  });

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();

    const selectedLines = lines
      .map((l) => ({
        order_allocation_id: l.order_allocation_id,
        quantity: Number.parseInt(l.quantity, 10) || 0,
      }))
      .filter((l) => l.quantity > 0);

    if (selectedLines.length === 0) {
      setFormError('Enter at least 1 unit to dispatch.');
      return;
    }

    setSaving(true);
    setFormError(null);

    try {
      const res = await apiRequest<{ message: string; dispatch: DispatchRecord }>(
        `/rental-orders/${order.id}/dispatch`,
        {
          method: 'POST',
          body: {
            dispatch_date: dispatchDate,
            destination,
            project_plot_no: projectPlotNo || null,
            driver_name: driverName,
            driver_phone: driverPhone || null,
            vehicle_plate: vehiclePlate || null,
            receiver_name: receiverName || null,
            notes: notes || null,
            items: selectedLines,
          },
        }
      );

      let createdDispatch = res.dispatch;

      if (receiverSignatureFile) {
        const fd = new FormData();
        fd.append('signature', receiverSignatureFile);
        const sigRes = await apiRequest<{ dispatch: DispatchRecord }>(
          `/dispatches/${createdDispatch.id}/receiver-signature`,
          { method: 'POST', body: fd }
        );
        createdDispatch = sigRes.dispatch;
      }

      toast.success(res.message);
      onDispatched(createdDispatch);
    } catch (err: unknown) {
      const msg =
        err instanceof ApiError
          ? (err.errors ? Object.values(err.errors)[0]?.[0] : undefined) ?? err.message
          : 'Unable to record dispatch.';
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[55] flex items-center justify-center bg-[#041c2c]/65 p-3 sm:p-5 print:hidden">
      <div className="w-full max-w-3xl rounded-2xl border border-[#cbe2ee] bg-white shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="border-b border-[#e1f0f8] px-6 py-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#082e49]">
              Dispatch Materials · {order.order_number}
            </h2>
            <p className="text-xs text-[#557a90]">
              {order.customer?.name} · Generates sequential Delivery Note (DN-) &amp; updates yard stock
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

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#082e49]">
                Dispatch Date
              </label>
              <input
                type="date"
                required
                value={dispatchDate}
                onChange={(e) => setDispatchDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#082e49]">
                Driver Name
              </label>
              <input
                type="text"
                required
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
                placeholder="e.g. Jean Paul Mugabo"
                className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#082e49]">
                Driver Phone
              </label>
              <input
                type="text"
                value={driverPhone}
                onChange={(e) => setDriverPhone(e.target.value)}
                placeholder="+250 788..."
                className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#082e49]">
                Vehicle Plate
              </label>
              <input
                type="text"
                value={vehiclePlate}
                onChange={(e) => setVehiclePlate(e.target.value.toUpperCase())}
                placeholder="RAF 123 A"
                className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 font-mono text-sm text-[#082e49]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#082e49]">
                Site Receiver (Optional)
              </label>
              <input
                type="text"
                value={receiverName}
                onChange={(e) => setReceiverName(e.target.value)}
                placeholder="Foreman / Storekeeper"
                className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#082e49]">
                Destination
              </label>
              <input
                type="text"
                required
                value={destination}
                onChange={(e) => setDestination(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs font-medium text-[#082e49]">
                Project &amp; Plot No. (Optional)
              </label>
              <input
                type="text"
                value={projectPlotNo}
                onChange={(e) => setProjectPlotNo(e.target.value)}
                placeholder="e.g. Kigali Heights Annex · Plot 412"
                className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
              />
            </div>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-xs font-mono uppercase tracking-wider text-[#557a90]">
              Quantities to Dispatch Now
            </h3>
            {lines.length === 0 ? (
              <p className="rounded-xl border border-[#e1f0f8] px-4 py-4 text-xs text-[#557a90]">
                All allocated quantities on this order have already been dispatched.
              </p>
            ) : (
              <div className="space-y-2">
                {lines.map((line) => (
                  <div
                    key={line.order_allocation_id}
                    className="rounded-xl border border-[#cbe2ee] bg-[#f4fafe] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[#082e49] truncate">
                        {line.material_name} ({line.material_code})
                      </p>
                      <p className="text-[#557a90]">
                        {line.source_label}: {line.origin} · Remaining:{' '}
                        <span className="font-mono font-semibold text-[#0a3654]">
                          {line.remaining_qty} {line.unit}
                        </span>
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <label className="text-[11px] text-[#3d637a]">Dispatch Qty:</label>
                      <input
                        type="number"
                        min="0"
                        max={line.remaining_qty}
                        value={line.quantity}
                        onChange={(e) => {
                          const val = e.target.value;
                          setLines((prev) =>
                            prev.map((row) =>
                              row.order_allocation_id === line.order_allocation_id
                                ? { ...row, quantity: val }
                                : row
                            )
                          );
                        }}
                        className="w-24 rounded-lg border border-[#bcd8e7] bg-white px-2.5 py-1.5 font-mono text-sm text-[#082e49]"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[#082e49]">
                Dispatch Notes
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Gate pass, loading notes, partial truck reference..."
                className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#082e49]">
                Tenant / Receiver Signature Image (Optional)
              </label>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => setReceiverSignatureFile(e.target.files?.[0] ?? null)}
                className="mt-1 block w-full rounded-lg border border-[#bcd8e7] bg-[#f7fbfe] px-2.5 py-2 text-xs text-[#082e49]"
              />
              {receiverSignatureFile && (
                <p className="mt-1 text-[11px] text-[#0f766e]">
                  Attached: {receiverSignatureFile.name}
                </p>
              )}
            </div>
          </div>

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
              disabled={saving || lines.length === 0}
              className="rounded-lg bg-[#14b8a6] px-4 py-2 text-sm font-semibold text-[#04282b] hover:bg-[#2dd4bf] disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Dispatching...' : 'Confirm Dispatch'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
