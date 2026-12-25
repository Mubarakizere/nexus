'use client';

import { FormEvent, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { useToast } from '@/components/toast-provider';
import { ApiError, apiRequest } from '@/lib/api';
import type {
  InvoiceSummary,
  PaymentMethodValue,
  PaymentRecord,
} from '@/lib/types';

function localToday(): string {
  const dt = new Date();
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function RecordPaymentModal({
  invoice,
  onClose,
  onRecorded,
}: {
  invoice: Pick<
    InvoiceSummary,
    | 'id'
    | 'invoice_number'
    | 'order_number'
    | 'customer'
    | 'total_amount'
    | 'paid_amount'
    | 'balance_due'
    | 'currency'
  >;
  onClose: () => void;
  onRecorded: (payment: PaymentRecord, updatedInvoice: InvoiceSummary) => void;
}) {
  const { companySettings } = useAuth();
  const toast = useToast();

  const [paymentDate, setPaymentDate] = useState(localToday);
  const [amount, setAmount] = useState(() => String(invoice.balance_due));
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodValue>('mobile_money');
  const [accountLabel, setAccountLabel] = useState('');
  const [referenceNo, setReferenceNo] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const configuredAccounts = companySettings?.payment_accounts ?? [];

  const handleSelectAccount = (label: string) => {
    setAccountLabel(label);
    const lower = label.toLowerCase();
    if (lower.includes('momo') || lower.includes('mobile') || lower.includes('airtel')) {
      setPaymentMethod('mobile_money');
    } else if (lower.includes('bank') || lower.includes('equity') || lower.includes('bk')) {
      setPaymentMethod('bank_transfer');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Enter a valid payment amount greater than zero.');
      return;
    }
    if (numericAmount > invoice.balance_due + 0.001) {
      setError(
        `Amount cannot exceed outstanding balance (${invoice.balance_due.toLocaleString()} ${invoice.currency}).`
      );
      return;
    }

    setSaving(true);
    setError('');
    try {
      const res = await apiRequest<{
        message: string;
        payment: PaymentRecord;
        invoice: InvoiceSummary;
      }>(`/invoices/${invoice.id}/payments`, {
        method: 'POST',
        body: {
          payment_date: paymentDate,
          amount: numericAmount,
          payment_method: paymentMethod,
          payment_account_label: accountLabel.trim() || null,
          reference_no: referenceNo.trim() || null,
          notes: notes.trim() || null,
        },
      });
      toast.success(res.message);
      onRecorded(res.payment, res.invoice);
    } catch (err: unknown) {
      const msg = err instanceof ApiError ? err.message : 'Unable to record payment.';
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
        className="w-full max-w-lg rounded-2xl border border-[#cbe2ee] bg-white shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
      >
        <div className="border-b border-[#e1f0f8] px-6 py-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#082e49]">
              Record Payment · {invoice.invoice_number}
            </h2>
            <p className="text-xs text-[#557a90]">
              {invoice.customer?.name ?? 'Customer'} · {invoice.order_number ?? ''} · Generates official REC- receipt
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

        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
              {error}
            </div>
          )}

          <div className="grid grid-cols-3 gap-2 rounded-xl border border-[#cbe2ee] bg-[#f4fafe] p-3 text-center text-xs">
            <div>
              <p className="text-[10px] font-mono text-[#557a90]">TOTAL BILLED</p>
              <p className="mt-0.5 font-mono font-semibold text-[#082e49]">
                {invoice.total_amount.toLocaleString()} {invoice.currency}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-mono text-[#557a90]">PAID SO FAR</p>
              <p className="mt-0.5 font-mono font-semibold text-emerald-700">
                {invoice.paid_amount.toLocaleString()} {invoice.currency}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-mono text-[#557a90]">BALANCE DUE</p>
              <p className="mt-0.5 font-mono font-bold text-[#0a3654]">
                {invoice.balance_due.toLocaleString()} {invoice.currency}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="block space-y-1">
              <span className="font-medium text-[#082e49]">Payment Date</span>
              <input
                type="date"
                required
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="font-medium text-[#082e49]">
                Amount ({invoice.currency})
              </span>
              <input
                type="number"
                required
                min="0.01"
                max={invoice.balance_due}
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 font-mono text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <label className="block space-y-1">
              <span className="font-medium text-[#082e49]">Payment Method</span>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethodValue)}
                className="w-full rounded-lg border border-[#bcd8e7] bg-white px-3 py-2 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
              >
                <option value="mobile_money">Mobile Money (MoMo)</option>
                <option value="bank_transfer">Bank Transfer</option>
                <option value="cash">Cash</option>
                <option value="cheque">Cheque</option>
              </select>
            </label>

            <label className="block space-y-1">
              <span className="font-medium text-[#082e49]">Transaction / Cheque Ref #</span>
              <input
                type="text"
                value={referenceNo}
                onChange={(e) => setReferenceNo(e.target.value)}
                placeholder="e.g. MOMO-99210 / FT2601..."
                className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 font-mono text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
              />
            </label>
          </div>

          {configuredAccounts.length > 0 && (
            <div className="space-y-1.5 text-xs">
              <p className="font-medium text-[#082e49]">Quick Select Company Payment Account</p>
              <div className="flex flex-wrap gap-1.5">
                {configuredAccounts.map((acc, idx) => {
                  const formatted = `${acc.channel} · ${acc.account_number} (${acc.account_name})`;
                  const active = accountLabel === formatted;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleSelectAccount(formatted)}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                        active
                          ? 'border-[#0d9488] bg-[#f0fdfa] text-[#0f766e]'
                          : 'border-[#cbe2ee] bg-white text-[#3d637a] hover:border-[#0d9488]'
                      }`}
                    >
                      {acc.channel}: {acc.account_number}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <label className="block space-y-1 text-xs">
            <span className="font-medium text-[#082e49]">Receiving Account Details (Optional)</span>
            <input
              type="text"
              value={accountLabel}
              onChange={(e) => setAccountLabel(e.target.value)}
              placeholder="e.g. MTN MoMo - 0789 741 770 or Equity Bank..."
              className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
            />
          </label>

          <label className="block space-y-1 text-xs">
            <span className="font-medium text-[#082e49]">Notes (Optional)</span>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Installment note, payer name..."
              className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
            />
          </label>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#e1f0f8]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#bcd8e7] px-4 py-2 text-xs font-semibold text-[#3d637a] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-[#14b8a6] px-4 py-2 text-xs font-semibold text-[#04282b] hover:bg-[#2dd4bf] disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Recording...' : 'Record Payment & Issue Receipt'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
