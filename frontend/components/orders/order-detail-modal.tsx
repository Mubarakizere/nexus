'use client';

import { useState } from 'react';
import { useToast } from '@/components/toast-provider';
import { ApiError, apiRequest } from '@/lib/api';
import type { RentalOrderSummary } from '@/lib/types';

export function OrderDetailModal({
  order,
  canManage,
  onClose,
  onEdit,
  onUpdated,
}: {
  order: RentalOrderSummary;
  canManage: boolean;
  onClose: () => void;
  onEdit: () => void;
  onUpdated: (updated: RentalOrderSummary) => void;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  const handleConfirm = async () => {
    setBusy(true);
    try {
      const res = await apiRequest<{ rental_order: RentalOrderSummary }>(
        `/rental-orders/${order.id}/confirm`,
        { method: 'POST' }
      );
      toast.success(`Order ${res.rental_order.order_number} confirmed.`);
      onUpdated(res.rental_order);
    } catch (err: unknown) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to confirm order.');
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async () => {
    setBusy(true);
    try {
      const res = await apiRequest<{ rental_order: RentalOrderSummary }>(
        `/rental-orders/${order.id}/cancel`,
        {
          method: 'POST',
          body: JSON.stringify({ reason: 'Cancelled from order detail view' }),
        }
      );
      toast.info(`Order ${res.rental_order.order_number} cancelled.`);
      onUpdated(res.rental_order);
    } catch (err: unknown) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to cancel order.');
    } finally {
      setBusy(false);
    }
  };

  const canEdit = canManage && (order.status === 'draft' || order.status === 'confirmed');
  const canConfirm = canManage && order.status === 'draft';
  const canCancel = canManage && (order.status === 'draft' || order.status === 'confirmed');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#041c2c]/65 p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl rounded-2xl border border-[#cbe2ee] bg-white shadow-2xl max-h-[90vh] flex flex-col overflow-hidden"
      >
        <div className="border-b border-[#e1f0f8] px-6 py-4 flex items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-[#082e49]">
                {order.order_number}
              </h2>
              <span className="rounded-full bg-[#0a3654]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#0a3654]">
                {order.status_label}
              </span>
              {order.is_mixed_source && (
                <span className="rounded-full bg-[#14b8a6]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#0f766e]">
                  Mixed Source
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-[#557a90]">
              {order.customer?.name}
              {order.job_site ? ` · ${order.job_site.site_name}` : ''} · {order.start_date} →{' '}
              {order.expected_return_date} ({order.duration_days}d)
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

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            <div className="rounded-xl border border-[#e1f0f8] bg-[#eef7fc] p-3">
              <p className="text-[10px] font-mono text-[#557a90]">TOTAL RENTAL</p>
              <p className="mt-1 font-mono text-sm font-bold text-[#082e49]">
                {order.total_amount.toLocaleString()} {order.currency}
              </p>
            </div>
            <div className="rounded-xl border border-[#e1f0f8] bg-[#eef7fc] p-3">
              <p className="text-[10px] font-mono text-[#557a90]">OWNED QTY</p>
              <p className="mt-1 font-mono text-sm font-bold text-[#0a3654]">
                {order.owned_total_qty}
              </p>
            </div>
            <div className="rounded-xl border border-[#e1f0f8] bg-[#eef7fc] p-3">
              <p className="text-[10px] font-mono text-[#557a90]">SUPPLIER QTY</p>
              <p className="mt-1 font-mono text-sm font-bold text-[#0f766e]">
                {order.supplier_total_qty}
              </p>
            </div>
            <div className="rounded-xl border border-[#e1f0f8] bg-[#eef7fc] p-3">
              <p className="text-[10px] font-mono text-[#557a90]">SUPPLIER COST</p>
              <p className="mt-1 font-mono text-sm font-bold text-[#082e49]">
                {order.supplier_total_cost.toLocaleString()} {order.currency}
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-mono uppercase tracking-wider text-[#557a90]">
              Order Lines &amp; Allocations
            </h3>
            {order.items?.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-[#cbe2ee] p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[#082e49]">
                      {item.material?.name ?? 'Material'} ({item.material?.code})
                    </p>
                    <p className="text-xs text-[#557a90]">
                      {item.calculation_summary}
                    </p>
                  </div>
                  <p className="font-mono text-xs font-semibold text-[#0a3654]">
                    {item.line_subtotal.toLocaleString()} {order.currency}
                  </p>
                </div>

                <div className="space-y-1.5 border-t border-[#e1f0f8] pt-2">
                  {item.allocations.map((alloc) => (
                    <div
                      key={alloc.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#f4fafe] px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                            alloc.source_type === 'owned'
                              ? 'bg-[#0a3654]/10 text-[#0a3654]'
                              : 'bg-[#14b8a6]/15 text-[#0f766e]'
                          }`}
                        >
                          {alloc.source_type === 'owned' ? 'Owned' : 'Supplier'}
                        </span>
                        <span className="font-medium text-[#082e49] truncate">
                          {alloc.source_type === 'owned'
                            ? `${alloc.location?.name ?? 'Yard'} (${alloc.location?.code ?? ''})`
                            : alloc.supplier?.name ?? 'Supplier'}
                        </span>
                        {alloc.source_type === 'supplier' && alloc.delivery_mode_label && (
                          <span className="text-[11px] text-[#557a90]">
                            · {alloc.delivery_mode_label}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 font-mono text-[11px] text-[#3d637a]">
                        <span>
                          {alloc.allocated_qty} {item.material?.unit}
                        </span>
                        {alloc.source_type === 'supplier' && (
                          <>
                            <span>
                              Cost: {(alloc.supplier_total_cost ?? 0).toLocaleString()}{' '}
                              {order.currency}
                            </span>
                            {alloc.supplier_return_due_date && (
                              <span>Due: {alloc.supplier_return_due_date}</span>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-[#e1f0f8] bg-[#f4fafe] p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <p className="text-[#557a90]">Subtotal</p>
              <p className="font-mono font-semibold text-[#082e49]">
                {order.subtotal.toLocaleString()} {order.currency}
              </p>
            </div>
            <div>
              <p className="text-[#557a90]">Delivery / Discount</p>
              <p className="font-mono font-semibold text-[#082e49]">
                +{order.delivery_charge.toLocaleString()} / -{order.discount_amount.toLocaleString()}
              </p>
            </div>
            <div>
              <p className="text-[#557a90]">Tax ({order.tax_rate}%)</p>
              <p className="font-mono font-semibold text-[#082e49]">
                {order.tax_amount.toLocaleString()} {order.currency}
              </p>
            </div>
            <div>
              <p className="text-[#557a90]">Security Deposit</p>
              <p className="font-mono font-semibold text-[#082e49]">
                {order.deposit_amount.toLocaleString()} {order.currency}
              </p>
            </div>
          </div>

          {order.notes && (
            <div className="rounded-xl border border-[#e1f0f8] px-4 py-3 text-xs text-[#3d637a]">
              <span className="font-semibold text-[#082e49]">Notes: </span>
              {order.notes}
            </div>
          )}
        </div>

        {(canEdit || canConfirm || canCancel) && (
          <div className="border-t border-[#e1f0f8] px-6 py-4 flex flex-wrap justify-end gap-2">
            {canCancel && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleCancel()}
                className="rounded-lg border border-rose-200 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
              >
                Cancel Order
              </button>
            )}
            {canEdit && (
              <button
                type="button"
                disabled={busy}
                onClick={onEdit}
                className="rounded-lg border border-[#bcd8e7] px-3.5 py-2 text-xs font-semibold text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
              >
                Edit Order
              </button>
            )}
            {canConfirm && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirm()}
                className="rounded-lg bg-[#14b8a6] px-4 py-2 text-xs font-semibold text-[#04282b] hover:bg-[#2dd4bf] cursor-pointer"
              >
                {busy ? 'Confirming...' : 'Confirm & Reserve'}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
