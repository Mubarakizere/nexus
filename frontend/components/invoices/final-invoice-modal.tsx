'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useToast } from '@/components/toast-provider';
import { ApiError, apiRequest } from '@/lib/api';
import type { InvoicePreview, InvoiceSummary, RentalOrderSummary } from '@/lib/types';

export function FinalInvoiceModal({
  order,
  onClose,
  onIssued,
}: {
  order: Pick<RentalOrderSummary, 'id' | 'order_number' | 'customer' | 'currency'>;
  onClose: () => void;
  onIssued: (invoice: InvoiceSummary) => void;
}) {
  const toast = useToast();
  const [preview, setPreview] = useState<InvoicePreview | null>(null);
  const [loadedOrderId, setLoadedOrderId] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [issueDate, setIssueDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [lateFee, setLateFee] = useState('0');
  const [deliveryCharge, setDeliveryCharge] = useState('0');
  const [repairFee, setRepairFee] = useState('0');
  const [replacementFee, setReplacementFee] = useState('0');
  const [discountAmount, setDiscountAmount] = useState('0');
  const [taxRate, setTaxRate] = useState('0');
  const [depositApplied, setDepositApplied] = useState('0');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    let active = true;
    apiRequest<{ preview: InvoicePreview }>(`/rental-orders/${order.id}/invoice-preview`)
      .then((res) => {
        if (!active) return;
        const p = res.preview;
        setPreview(p);
        setError('');
        setIssueDate(p.issue_date);
        setDueDate(p.due_date);
        setLateFee(String(p.late_fee));
        setDeliveryCharge(String(p.delivery_charge));
        setRepairFee(String(p.repair_fee));
        setReplacementFee(String(p.replacement_fee));
        setDiscountAmount(String(p.discount_amount));
        setTaxRate(String(p.tax_rate));
        setDepositApplied(String(p.deposit_applied));
        setLoadedOrderId(order.id);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : 'Failed to load invoice preview.');
        setLoadedOrderId(order.id);
      });

    return () => {
      active = false;
    };
  }, [order.id]);

  const loadingPreview = loadedOrderId !== order.id;

  const num = (v: string) => {
    const parsed = Number(v);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  };

  const subtotal = preview?.subtotal ?? 0;
  const grossTaxable = Math.max(
    0,
    subtotal +
      num(lateFee) +
      num(deliveryCharge) +
      num(repairFee) +
      num(replacementFee) -
      num(discountAmount)
  );
  const taxAmount = Math.round(grossTaxable * (num(taxRate) / 100) * 100) / 100;
  const totalAmount = Math.max(0, Math.round((grossTaxable + taxAmount - num(depositApplied)) * 100) / 100);
  const currency = preview?.currency ?? order.currency ?? 'RWF';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!preview || preview.existing_invoice_id) return;
    setSaving(true);
    setError('');
    try {
      const res = await apiRequest<{ message: string; invoice: InvoiceSummary }>(
        `/rental-orders/${order.id}/invoices`,
        {
          method: 'POST',
          body: {
            issue_date: issueDate || null,
            due_date: dueDate || null,
            late_fee: num(lateFee),
            delivery_charge: num(deliveryCharge),
            repair_fee: num(repairFee),
            replacement_fee: num(replacementFee),
            discount_amount: num(discountAmount),
            tax_rate: num(taxRate),
            deposit_applied: num(depositApplied),
            notes: notes.trim() || null,
          },
        }
      );
      toast.success(res.message);
      onIssued(res.invoice);
    } catch (err: unknown) {
      const msg = err instanceof ApiError ? err.message : 'Unable to issue final invoice.';
      setError(msg);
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
        className="w-full max-w-2xl rounded-2xl border border-[#cbe2ee] bg-white shadow-2xl max-h-[92vh] flex flex-col overflow-hidden"
      >
        <div className="border-b border-[#e1f0f8] px-6 py-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#082e49]">
              Issue Final Invoice · {order.order_number}
            </h2>
            <p className="text-xs text-[#557a90]">
              {order.customer?.name ?? 'Customer'} · Combines rental subtotal, return fees, late extension &amp; deposits
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#cbe2ee] px-2.5 py-1 text-xs text-[#3d637a] cursor-pointer"
          >
            Close
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
              {error}
            </div>
          )}

          {loadingPreview ? (
            <div className="py-12 text-center text-xs text-[#557a90]">
              Calculating suggested final invoice figures from return inspections...
            </div>
          ) : preview?.existing_invoice_id ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-4 text-xs text-amber-900">
              Final invoice <strong className="font-mono">{preview.existing_invoice_number}</strong> has already
              been issued for {order.order_number}. Open it from the Final Invoices registry to print or record payments.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1 text-xs">
                  <span className="font-medium text-[#082e49]">Issue Date</span>
                  <input
                    type="date"
                    required
                    value={issueDate}
                    onChange={(e) => setIssueDate(e.target.value)}
                    className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
                  />
                </label>
                <label className="block space-y-1 text-xs">
                  <span className="font-medium text-[#082e49]">Payment Due Date</span>
                  <input
                    type="date"
                    required
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
                  />
                </label>
              </div>

              {preview && preview.late_days > 0 && (
                <div className="rounded-xl border border-[#14b8a6]/40 bg-[#f0fdfa] px-4 py-2.5 text-xs text-[#0f766e]">
                  Return recorded <strong>{preview.late_days} day(s)</strong> past expected return date ·
                  Suggested late fee ({preview.daily_equivalent.toLocaleString()} {currency}/day) pre-filled below.
                </div>
              )}

              <div className="rounded-xl border border-[#cbe2ee] bg-[#f4fafe] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="sm:col-span-2 flex items-center justify-between border-b border-[#cbe2ee] pb-2">
                  <span className="font-medium text-[#3d637a]">Base Rental Subtotal</span>
                  <span className="font-mono font-bold text-[#082e49]">
                    {subtotal.toLocaleString()} {currency}
                  </span>
                </div>

                <label className="block space-y-1">
                  <span className="text-[#3d637a]">Late / Extension Fee ({currency})</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={lateFee}
                    onChange={(e) => setLateFee(e.target.value)}
                    className="w-full rounded-lg border border-[#bcd8e7] bg-white px-3 py-1.5 font-mono text-sm text-[#082e49]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[#3d637a]">Delivery / Transport Fee ({currency})</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={deliveryCharge}
                    onChange={(e) => setDeliveryCharge(e.target.value)}
                    className="w-full rounded-lg border border-[#bcd8e7] bg-white px-3 py-1.5 font-mono text-sm text-[#082e49]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[#3d637a]">Damage Repair Fees ({currency})</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={repairFee}
                    onChange={(e) => setRepairFee(e.target.value)}
                    className="w-full rounded-lg border border-[#bcd8e7] bg-white px-3 py-1.5 font-mono text-sm text-[#082e49]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[#3d637a]">Lost Replacement Fees ({currency})</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={replacementFee}
                    onChange={(e) => setReplacementFee(e.target.value)}
                    className="w-full rounded-lg border border-[#bcd8e7] bg-white px-3 py-1.5 font-mono text-sm text-[#082e49]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[#3d637a]">Discount ({currency})</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={discountAmount}
                    onChange={(e) => setDiscountAmount(e.target.value)}
                    className="w-full rounded-lg border border-[#bcd8e7] bg-white px-3 py-1.5 font-mono text-sm text-[#082e49]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[#3d637a]">Tax / VAT Rate (%)</span>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={taxRate}
                    onChange={(e) => setTaxRate(e.target.value)}
                    className="w-full rounded-lg border border-[#bcd8e7] bg-white px-3 py-1.5 font-mono text-sm text-[#082e49]"
                  />
                </label>

                <label className="block space-y-1 sm:col-span-2">
                  <span className="text-[#3d637a]">Less Security Deposit Applied ({currency})</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={depositApplied}
                    onChange={(e) => setDepositApplied(e.target.value)}
                    className="w-full rounded-lg border border-[#bcd8e7] bg-white px-3 py-1.5 font-mono text-sm text-[#082e49]"
                  />
                </label>
              </div>

              <label className="block space-y-1 text-xs">
                <span className="font-medium text-[#082e49]">Invoice Notes (Optional)</span>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Settlement notes, purchase order ref, deduction explanation..."
                  className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
                />
              </label>

              <div className="rounded-xl border border-[#0a3654]/20 bg-[#eef7fc] px-4 py-3 space-y-1 text-xs">
                <div className="flex justify-between text-[#3d637a]">
                  <span>Tax ({num(taxRate)}%)</span>
                  <span className="font-mono">{taxAmount.toLocaleString()} {currency}</span>
                </div>
                <div className="flex justify-between text-sm font-bold text-[#082e49] pt-1 border-t border-[#cbe2ee]">
                  <span>Net Final Invoice Total</span>
                  <span className="font-mono text-[#0a3654]">
                    {totalAmount.toLocaleString()} {currency}
                  </span>
                </div>
              </div>
            </>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-[#e1f0f8]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#bcd8e7] px-4 py-2 text-xs font-semibold text-[#3d637a] cursor-pointer"
            >
              Cancel
            </button>
            {!loadingPreview && !preview?.existing_invoice_id && (
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-[#14b8a6] px-4 py-2 text-xs font-semibold text-[#04282b] hover:bg-[#2dd4bf] disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Issuing Invoice...' : 'Issue Final Invoice'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
