'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { AppShell } from '@/components/app-shell';
import { useAuth } from '@/components/auth-provider';
import { FinalInvoiceModal } from '@/components/invoices/final-invoice-modal';
import { RecordPaymentModal } from '@/components/invoices/record-payment-modal';
import { DocumentViewerModal } from '@/components/orders/document-viewer-modal';
import { OrderDetailModal } from '@/components/orders/order-detail-modal';
import { PaginationBar } from '@/components/pagination-bar';
import { useToast } from '@/components/toast-provider';
import { ApiError, apiRequest } from '@/lib/api';
import type {
  ClosingReportDocument,
  CreditNoteItem,
  CreditNoteTypeValue,
  CustomerItem,
  DeliveryNoteDocument,
  FinalInvoiceDocument,
  InvoiceSummary,
  PacklistDocument,
  PaginatedResponse,
  PaymentMethodValue,
  PaymentReceiptDocument,
  PaymentRecord,
  ProformaDocument,
  RentalOrderSummary,
} from '@/lib/types';

type PageTab = 'final_invoices' | 'payments' | 'credit_notes' | 'proformas';
type ProformaSubTab = 'issued' | 'pending';
type InvoiceStatusFilter = '' | 'unpaid' | 'partial' | 'overdue' | 'paid';

type ViewerDoc =
  | ProformaDocument
  | PacklistDocument
  | DeliveryNoteDocument
  | ClosingReportDocument
  | FinalInvoiceDocument
  | PaymentReceiptDocument;

interface InvoiceIndexResponse extends PaginatedResponse<InvoiceSummary> {
  totals: {
    total_billed: number;
    total_collected: number;
    outstanding_balance: number;
    overdue_balance: number;
  };
}

function statusPillClass(status: string): string {
  if (status === 'paid') return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (status === 'overdue') return 'bg-rose-50 text-rose-700 border-rose-200';
  if (status === 'partial') return 'bg-amber-50 text-amber-800 border-amber-200';
  return 'bg-[#eef7fc] text-[#0a3654] border-[#cbe2ee]';
}

export default function InvoicesPage() {
  const { hasPermission, hasRole, companySettings } = useAuth();
  const toast = useToast();

  const canManageInvoices = hasPermission('manage_invoices');
  const canManageOrders = hasPermission('manage_orders');
  const canViewProformas = canManageInvoices || canManageOrders;
  const canIssueProforma = hasRole('admin', 'manager', 'sales', 'finance');

  const [selectedTab, setSelectedTab] = useState<PageTab | null>(null);
  const activeTab: PageTab = selectedTab ?? (canManageInvoices ? 'final_invoices' : 'proformas');

  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState<InvoiceStatusFilter>('');
  const [paymentMethodFilter, setPaymentMethodFilter] = useState<PaymentMethodValue | ''>('');
  const [proformaSubTab, setProformaSubTab] = useState<ProformaSubTab>('issued');

  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [invoices, setInvoices] = useState<InvoiceSummary[]>([]);
  const [invoiceTotals, setInvoiceTotals] = useState({
    total_billed: 0,
    total_collected: 0,
    outstanding_balance: 0,
    overdue_balance: 0,
  });
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [creditNotes, setCreditNotes] = useState<CreditNoteItem[]>([]);
  const [creditSummary, setCreditSummary] = useState({
    total_credit_notes: 0,
    total_deposit_refunds: 0,
  });
  const [customers, setCustomers] = useState<CustomerItem[]>([]);
  const [orders, setOrders] = useState<RentalOrderSummary[]>([]);

  const [cnModalOpen, setCnModalOpen] = useState(false);
  const [cnForm, setCnForm] = useState({
    type: 'credit_note' as CreditNoteTypeValue,
    customer_id: '',
    invoice_id: '',
    rental_order_id: '',
    issue_date: '',
    amount: '',
    refund_method: 'bank_transfer' as PaymentMethodValue,
    reference_no: '',
    reason: '',
    notes: '',
  });
  const [cnSaving, setCnSaving] = useState(false);
  const [cnError, setCnError] = useState<string | null>(null);

  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);

  const [loadingId, setLoadingId] = useState<number | null>(null);
  const [detailOrder, setDetailOrder] = useState<RentalOrderSummary | null>(null);
  const [activeDoc, setActiveDoc] = useState<ViewerDoc | null>(null);
  const [issueOrderTarget, setIssueOrderTarget] = useState<RentalOrderSummary | null>(null);
  const [paymentInvoiceTarget, setPaymentInvoiceTarget] = useState<InvoiceSummary | null>(null);

  const currency = companySettings?.currency ?? 'RWF';
  const requestKey = `${activeTab}:${invoiceStatusFilter}:${paymentMethodFilter}:${proformaSubTab}:${search}:${page}:${reloadNonce}:${canManageInvoices}`;

  useEffect(() => {
    if (!canViewProformas) return;
    if ((activeTab === 'final_invoices' || activeTab === 'payments') && !canManageInvoices) {
      return;
    }

    let cancelled = false;
    const params = new URLSearchParams({
      page: String(page),
      per_page: '12',
    });
    if (search.trim()) params.set('search', search.trim());

    const run = async () => {
      try {
        if (activeTab === 'final_invoices') {
          if (invoiceStatusFilter) params.set('status', invoiceStatusFilter);
          const res = await apiRequest<InvoiceIndexResponse>(
            `/invoices?${params.toString()}`
          );
          if (cancelled) return;
          setInvoices(res.data);
          setInvoiceTotals(res.totals);
          setLastPage(res.meta.last_page);
          setTotal(res.meta.total);
        } else if (activeTab === 'payments') {
          if (paymentMethodFilter) params.set('payment_method', paymentMethodFilter);
          const res = await apiRequest<PaginatedResponse<PaymentRecord>>(
            `/payments?${params.toString()}`
          );
          if (cancelled) return;
          setPayments(res.data);
          setLastPage(res.meta.last_page);
          setTotal(res.meta.total);
        } else if (activeTab === 'credit_notes') {
          const [cnRes, custRes, invRes, ordRes] = await Promise.all([
            apiRequest<
              PaginatedResponse<CreditNoteItem> & {
                summary: { total_credit_notes: number; total_deposit_refunds: number };
              }
            >(`/credit-notes?${params.toString()}`),
            apiRequest<PaginatedResponse<CustomerItem>>('/customers?per_page=100'),
            apiRequest<InvoiceIndexResponse>('/invoices?per_page=100'),
            apiRequest<PaginatedResponse<RentalOrderSummary>>('/rental-orders?per_page=100'),
          ]);
          if (cancelled) return;
          setCreditNotes(cnRes.data);
          setCreditSummary(cnRes.summary);
          setCustomers(custRes.data);
          setInvoices(invRes.data);
          setOrders(ordRes.data);
          setLastPage(cnRes.meta.last_page);
          setTotal(cnRes.meta.total);
        } else {
          params.set('proforma_status', proformaSubTab);
          const res = await apiRequest<PaginatedResponse<RentalOrderSummary>>(
            `/rental-orders?${params.toString()}`
          );
          if (cancelled) return;
          setOrders(res.data);
          setLastPage(res.meta.last_page);
          setTotal(res.meta.total);
        }
        setError(null);
      } catch (err: unknown) {
        if (cancelled) return;
        setError(err instanceof ApiError ? err.message : 'Unable to load records.');
      } finally {
        if (!cancelled) setLoadedKey(requestKey);
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [
    activeTab,
    canManageInvoices,
    canViewProformas,
    invoiceStatusFilter,
    page,
    paymentMethodFilter,
    proformaSubTab,
    reloadNonce,
    requestKey,
    search,
  ]);

  const loading = canViewProformas && loadedKey !== requestKey;

  const openOrderDetail = async (orderId: number) => {
    setLoadingId(orderId);
    try {
      const res = await apiRequest<{ rental_order: RentalOrderSummary }>(
        `/rental-orders/${orderId}`
      );
      setDetailOrder(res.rental_order);
    } catch (err: unknown) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to load order.');
    } finally {
      setLoadingId(null);
    }
  };

  const openProforma = async (orderId: number) => {
    setLoadingId(orderId);
    try {
      const res = await apiRequest<{ document: ProformaDocument }>(
        `/rental-orders/${orderId}/documents/proforma`
      );
      setActiveDoc(res.document);
    } catch (err: unknown) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to open proforma.');
    } finally {
      setLoadingId(null);
    }
  };

  const openFinalInvoiceDoc = async (invoiceId: number) => {
    setLoadingId(invoiceId);
    try {
      const res = await apiRequest<{ document: FinalInvoiceDocument }>(
        `/invoices/${invoiceId}/document`
      );
      setActiveDoc(res.document);
    } catch (err: unknown) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to open final invoice.');
    } finally {
      setLoadingId(null);
    }
  };

  const openPaymentReceiptDoc = async (paymentId: number) => {
    setLoadingId(paymentId);
    try {
      const res = await apiRequest<{ document: PaymentReceiptDocument }>(
        `/payments/${paymentId}/receipt`
      );
      setActiveDoc(res.document);
    } catch (err: unknown) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to open receipt.');
    } finally {
      setLoadingId(null);
    }
  };

  const openCreditNoteModal = (preset?: {
    type?: CreditNoteTypeValue;
    customerId?: number;
    invoiceId?: number;
    amount?: number;
  }) => {
    setCnError(null);
    setCnForm({
      type: preset?.type ?? 'credit_note',
      customer_id: preset?.customerId
        ? String(preset.customerId)
        : customers[0]?.id
          ? String(customers[0].id)
          : '',
      invoice_id: preset?.invoiceId ? String(preset.invoiceId) : '',
      rental_order_id: '',
      issue_date: new Date().toISOString().slice(0, 10),
      amount: preset?.amount ? String(preset.amount) : '',
      refund_method: 'bank_transfer',
      reference_no: '',
      reason: '',
      notes: '',
    });
    setCnModalOpen(true);
  };

  const handleSaveCreditNote = async (e: FormEvent) => {
    e.preventDefault();
    setCnSaving(true);
    setCnError(null);
    try {
      await apiRequest('/credit-notes', {
        method: 'POST',
        body: {
          type: cnForm.type,
          customer_id: Number(cnForm.customer_id),
          invoice_id: cnForm.invoice_id ? Number(cnForm.invoice_id) : null,
          rental_order_id: cnForm.rental_order_id ? Number(cnForm.rental_order_id) : null,
          issue_date: cnForm.issue_date,
          amount: Number(cnForm.amount),
          refund_method: cnForm.type === 'deposit_refund' ? cnForm.refund_method : null,
          reference_no: cnForm.reference_no.trim() || null,
          reason: cnForm.reason.trim(),
          notes: cnForm.notes.trim() || null,
        },
      });
      setCnModalOpen(false);
      toast.success('Credit note / refund issued.');
      setReloadNonce((n) => n + 1);
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : 'Unable to issue credit note / refund.';
      setCnError(msg);
      toast.error(msg);
    } finally {
      setCnSaving(false);
    }
  };

  const switchTab = (next: PageTab) => {
    setSelectedTab(next);
    setSearch('');
    setPage(1);
    setError(null);
  };

  return (
    <AppShell
      title="Invoices, Receipts & PF-"
      actions={
        <div className="flex items-center gap-2">
          <Link
            href="/returns"
            className="rounded-lg border border-[#cbe2ee] bg-white px-3 py-1.5 text-xs font-medium text-[#0a3654] hover:border-[#0d9488] transition-colors"
          >
            Returns
          </Link>
          <Link
            href="/orders"
            className="rounded-lg border border-[#cbe2ee] bg-white px-3 py-1.5 text-xs font-medium text-[#0a3654] hover:border-[#0d9488] transition-colors"
          >
            All Orders
          </Link>
        </div>
      }
    >
      {!canViewProformas ? (
        <div className="rounded-xl border border-[#bcd8e7] bg-[#e1f0f8] p-6 text-sm text-[#082e49]">
          Your role does not have permission to view rental invoices, receipts, and proformas.
        </div>
      ) : (
        <div className="space-y-5 print:hidden">
          {canManageInvoices && (
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
                <p className="font-mono text-[10px] uppercase tracking-wider text-[#557a90]">
                  Total Billed (INV-)
                </p>
                <p className="mt-1 font-mono text-lg sm:text-xl font-bold text-[#082e49]">
                  {invoiceTotals.total_billed.toLocaleString()} {currency}
                </p>
              </div>
              <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
                <p className="font-mono text-[10px] uppercase tracking-wider text-[#557a90]">
                  Collected (REC-)
                </p>
                <p className="mt-1 font-mono text-lg sm:text-xl font-bold text-emerald-700">
                  {invoiceTotals.total_collected.toLocaleString()} {currency}
                </p>
              </div>
              <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
                <p className="font-mono text-[10px] uppercase tracking-wider text-[#557a90]">
                  Outstanding Balance
                </p>
                <p className="mt-1 font-mono text-lg sm:text-xl font-bold text-[#0a3654]">
                  {invoiceTotals.outstanding_balance.toLocaleString()} {currency}
                </p>
              </div>
              <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
                <p className="font-mono text-[10px] uppercase tracking-wider text-[#557a90]">
                  Overdue Balance
                </p>
                <p
                  className={`mt-1 font-mono text-lg sm:text-xl font-bold ${
                    invoiceTotals.overdue_balance > 0 ? 'text-rose-700' : 'text-[#557a90]'
                  }`}
                >
                  {invoiceTotals.overdue_balance.toLocaleString()} {currency}
                </p>
              </div>
            </section>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#cbe2ee] pb-3">
            <div className="flex flex-wrap gap-2">
              {canManageInvoices && (
                <>
                  <button
                    type="button"
                    onClick={() => switchTab('final_invoices')}
                    className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                      activeTab === 'final_invoices'
                        ? 'bg-[#0a3654] text-white'
                        : 'border border-[#cbe2ee] bg-white text-[#3d637a] hover:border-[#0d9488]'
                    }`}
                  >
                    Final Invoices (INV-) {activeTab === 'final_invoices' ? `(${total})` : ''}
                  </button>
                  <button
                    type="button"
                    onClick={() => switchTab('payments')}
                    className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                      activeTab === 'payments'
                        ? 'bg-[#0a3654] text-white'
                        : 'border border-[#cbe2ee] bg-white text-[#3d637a] hover:border-[#0d9488]'
                    }`}
                  >
                    Payments &amp; Receipts (REC-) {activeTab === 'payments' ? `(${total})` : ''}
                  </button>
                  <button
                    type="button"
                    onClick={() => switchTab('credit_notes')}
                    className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                      activeTab === 'credit_notes'
                        ? 'bg-[#0a3654] text-white'
                        : 'border border-[#cbe2ee] bg-white text-[#3d637a] hover:border-[#0d9488]'
                    }`}
                  >
                    Credit Notes &amp; Refunds (CN-) {activeTab === 'credit_notes' ? `(${total})` : ''}
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => switchTab('proformas')}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                  activeTab === 'proformas'
                    ? 'bg-[#0a3654] text-white'
                    : 'border border-[#cbe2ee] bg-white text-[#3d637a] hover:border-[#0d9488]'
                }`}
              >
                Proforma Agreements (PF-) {activeTab === 'proformas' ? `(${total})` : ''}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeTab === 'final_invoices' && (
                <select
                  value={invoiceStatusFilter}
                  onChange={(e) => {
                    setInvoiceStatusFilter(e.target.value as InvoiceStatusFilter);
                    setPage(1);
                  }}
                  className="rounded-lg border border-[#bcd8e7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#082e49]"
                >
                  <option value="">All Statuses</option>
                  <option value="unpaid">Unpaid</option>
                  <option value="partial">Partially Paid</option>
                  <option value="overdue">Overdue</option>
                  <option value="paid">Paid</option>
                </select>
              )}

              {activeTab === 'payments' && (
                <select
                  value={paymentMethodFilter}
                  onChange={(e) => {
                    setPaymentMethodFilter(e.target.value as PaymentMethodValue | '');
                    setPage(1);
                  }}
                  className="rounded-lg border border-[#bcd8e7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#082e49]"
                >
                  <option value="">All Methods</option>
                  <option value="mobile_money">Mobile Money</option>
                  <option value="bank_transfer">Bank Transfer</option>
                  <option value="cash">Cash</option>
                  <option value="cheque">Cheque</option>
                </select>
              )}

              {activeTab === 'credit_notes' && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#557a90]">
                    Total Invoice Credit Notes (CN-)
                  </p>
                  <p className="mt-1 text-xl font-bold text-[#082e49]">
                    {creditSummary.total_credit_notes.toLocaleString()} {companySettings?.currency ?? 'RWF'}
                  </p>
                </div>
                <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#557a90]">
                    Total Deposit &amp; Customer Refunds
                  </p>
                  <p className="mt-1 text-xl font-bold text-[#0f766e]">
                    {creditSummary.total_deposit_refunds.toLocaleString()} {companySettings?.currency ?? 'RWF'}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-[#cbe2ee] bg-white overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#e1f0f8] bg-[#f4fafe] text-xs font-mono uppercase text-[#557a90]">
                    <tr>
                      <th className="px-3 py-2.5">CN #</th>
                      <th className="px-3 py-2.5">Date</th>
                      <th className="px-3 py-2.5">Type</th>
                      <th className="px-3 py-2.5">Customer</th>
                      <th className="px-3 py-2.5">Invoice / Order</th>
                      <th className="px-3 py-2.5">Reason</th>
                      <th className="px-3 py-2.5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e1f0f8]">
                    {loading ? (
                      <tr>
                        <td colSpan={7} className="px-3 py-6 text-center text-[#557a90]">
                          Loading credit notes and refunds...
                        </td>
                      </tr>
                    ) : creditNotes.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-3 py-6 text-center text-[#557a90]">
                          No credit notes or customer refunds issued yet.
                        </td>
                      </tr>
                    ) : (
                      creditNotes.map((cn) => (
                        <tr key={cn.id} className="hover:bg-[#f7fbfe]">
                          <td className="px-3 py-2.5 font-mono text-xs font-semibold text-[#0f766e]">
                            {cn.credit_note_number}
                          </td>
                          <td className="px-3 py-2.5 text-xs text-[#3d637a]">{cn.issue_date}</td>
                          <td className="px-3 py-2.5 text-xs font-medium text-[#082e49]">
                            {cn.type_label}
                            {cn.refund_method_label ? ` (${cn.refund_method_label})` : ''}
                          </td>
                          <td className="px-3 py-2.5 text-[#082e49]">{cn.customer_name}</td>
                          <td className="px-3 py-2.5 font-mono text-xs text-[#557a90]">
                            {cn.invoice_number ?? cn.order_number ?? '—'}
                          </td>
                          <td className="px-3 py-2.5 text-xs text-[#3d637a]">{cn.reason}</td>
                          <td className="px-3 py-2.5 text-right font-semibold text-[#082e49]">
                            {cn.amount.toLocaleString()} {cn.currency}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'proformas' && (
                <div className="flex rounded-lg border border-[#cbe2ee] bg-white p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setProformaSubTab('issued');
                      setPage(1);
                    }}
                    className={`rounded-md px-2.5 py-1 font-semibold cursor-pointer ${
                      proformaSubTab === 'issued'
                        ? 'bg-[#0a3654] text-white'
                        : 'text-[#3d637a]'
                    }`}
                  >
                    Issued PF-
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProformaSubTab('pending');
                      setPage(1);
                    }}
                    className={`rounded-md px-2.5 py-1 font-semibold cursor-pointer ${
                      proformaSubTab === 'pending'
                        ? 'bg-[#0a3654] text-white'
                        : 'text-[#3d637a]'
                    }`}
                  >
                    Not Issued
                  </button>
                </div>
              )}

              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder={
                  activeTab === 'final_invoices'
                    ? 'Search INV-, order #, customer, REC-...'
                    : activeTab === 'payments'
                      ? 'Search REC-, INV-, ref #, customer...'
                      : activeTab === 'credit_notes'
                        ? 'Search CN-, INV-, customer, reason...'
                        : 'Search PF-, order #, customer...'
                }
                className="w-60 rounded-lg border border-[#bcd8e7] bg-white px-3 py-1.5 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
              />
              {activeTab === 'credit_notes' && canManageInvoices && (
                <button
                  type="button"
                  onClick={() => openCreditNoteModal()}
                  className="rounded-lg bg-[#14b8a6] px-3 py-1.5 text-xs font-semibold text-[#04282b] hover:bg-[#2dd4bf] cursor-pointer"
                >
                  + Credit Note / Refund
                </button>
              )}
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {error}
            </div>
          )}

          {activeTab === 'final_invoices' && (
            <>
              <div className="grid gap-3 md:hidden">
                {loading ? (
                  <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
                    Loading final invoices...
                  </div>
                ) : invoices.length === 0 ? (
                  <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
                    No final invoices match the current filter. Issue one from an order or Returned tab.
                  </div>
                ) : (
                  invoices.map((inv) => (
                    <div
                      key={inv.id}
                      className="rounded-xl border border-[#cbe2ee] bg-white p-4 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-mono font-bold text-[#0a3654]">{inv.invoice_number}</p>
                          <p className="text-xs text-[#3d637a]">
                            {inv.order_number} · {inv.customer?.name}
                          </p>
                        </div>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusPillClass(
                            inv.status
                          )}`}
                        >
                          {inv.status_label}
                        </span>
                      </div>
                      <div className="flex justify-between text-xs font-mono">
                        <span className="text-[#557a90]">
                          Due {inv.due_date}
                        </span>
                        <span className="font-bold text-[#082e49]">
                          Bal: {inv.balance_due.toLocaleString()} / {inv.total_amount.toLocaleString()}{' '}
                          {inv.currency}
                        </span>
                      </div>
                      <div className="flex flex-wrap justify-end gap-1.5 border-t border-[#e1f0f8] pt-2">
                        <button
                          type="button"
                          onClick={() => void openOrderDetail(inv.rental_order_id)}
                          className="rounded-md border border-[#bcd8e7] px-2.5 py-1 text-xs font-medium text-[#0a3654]"
                        >
                          Order
                        </button>
                        <button
                          type="button"
                          disabled={loadingId === inv.id}
                          onClick={() => void openFinalInvoiceDoc(inv.id)}
                          className="rounded-md border border-[#bcd8e7] bg-[#eef7fc] px-2.5 py-1 text-xs font-semibold text-[#0a3654]"
                        >
                          Open / Print
                        </button>
                        {inv.balance_due > 0 && (
                          <button
                            type="button"
                            onClick={() => setPaymentInvoiceTarget(inv)}
                            className="rounded-md bg-[#14b8a6] px-2.5 py-1 text-xs font-semibold text-[#04282b]"
                          >
                            + Pay
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="hidden md:block rounded-xl border border-[#cbe2ee] bg-white overflow-hidden">
                <table className="w-full table-fixed text-left text-sm">
                  <thead className="border-b border-[#e1f0f8] bg-[#f4fafe] text-xs font-mono uppercase text-[#557a90]">
                    <tr>
                      <th className="w-[18%] px-3 py-2.5">Invoice &amp; Dates</th>
                      <th className="w-[24%] px-3 py-2.5">Customer &amp; Order</th>
                      <th className="w-[12%] px-3 py-2.5">Status</th>
                      <th className="w-[24%] px-3 py-2.5 text-right">Billed / Paid / Due</th>
                      <th className="w-[22%] px-3 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e1f0f8]">
                    {loading ? (
                      <tr>
                        <td colSpan={5} className="px-3 py-6 text-center text-[#557a90]">
                          Loading final invoices...
                        </td>
                      </tr>
                    ) : invoices.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-3 py-6 text-center text-[#557a90]">
                          No final invoices match the current filter.
                        </td>
                      </tr>
                    ) : (
                      invoices.map((inv) => (
                        <tr key={inv.id} className="hover:bg-[#f4fafe]">
                          <td className="px-3 py-2.5">
                            <p className="font-mono font-bold text-[#0a3654] truncate">
                              {inv.invoice_number}
                            </p>
                            <p className="font-mono text-[11px] text-[#557a90] truncate">
                              Due {inv.due_date}
                            </p>
                          </td>
                          <td className="px-3 py-2.5 text-xs">
                            <p className="font-medium text-[#082e49] truncate">
                              {inv.customer?.name ?? '—'}
                            </p>
                            <p className="font-mono text-[11px] text-[#557a90] truncate">
                              {inv.order_number ?? '—'}
                            </p>
                          </td>
                          <td className="px-3 py-2.5">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusPillClass(
                                inv.status
                              )}`}
                            >
                              {inv.status_label}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono text-xs">
                            <p className="font-bold text-[#082e49]">
                              Bal: {inv.balance_due.toLocaleString()} {inv.currency}
                            </p>
                            <p className="text-[11px] text-[#557a90]">
                              Total {inv.total_amount.toLocaleString()} · Paid{' '}
                              {inv.paid_amount.toLocaleString()}
                            </p>
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void openOrderDetail(inv.rental_order_id)}
                                className="rounded-md border border-[#bcd8e7] px-2 py-1 text-xs font-medium text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
                              >
                                Order
                              </button>
                              <button
                                type="button"
                                disabled={loadingId === inv.id}
                                onClick={() => void openFinalInvoiceDoc(inv.id)}
                                className="rounded-md border border-[#bcd8e7] bg-[#eef7fc] px-2.5 py-1 text-xs font-semibold text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
                              >
                                Open / PDF
                              </button>
                              {inv.balance_due > 0 && (
                                <button
                                  type="button"
                                  onClick={() => setPaymentInvoiceTarget(inv)}
                                  className="rounded-md bg-[#14b8a6] px-2.5 py-1 text-xs font-semibold text-[#04282b] hover:bg-[#2dd4bf] cursor-pointer"
                                >
                                  + Pay
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {activeTab === 'payments' && (
            <>
              <div className="grid gap-3 md:hidden">
                {loading ? (
                  <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
                    Loading payment receipts...
                  </div>
                ) : payments.length === 0 ? (
                  <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
                    No payment receipts recorded yet.
                  </div>
                ) : (
                  payments.map((pay) => (
                    <div
                      key={pay.id}
                      className="rounded-xl border border-[#cbe2ee] bg-white p-4 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-mono font-bold text-[#0a3654]">{pay.receipt_number}</p>
                          <p className="text-xs text-[#3d637a]">
                            {pay.invoice_number} · {pay.customer_name}
                          </p>
                        </div>
                        <span className="font-mono text-xs font-bold text-emerald-700">
                          {pay.amount.toLocaleString()} {pay.currency ?? currency}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#557a90]">
                        {pay.payment_date} · {pay.payment_method_label}
                        {pay.reference_no ? ` · Ref: ${pay.reference_no}` : ''}
                      </p>
                      <div className="flex justify-end border-t border-[#e1f0f8] pt-2">
                        <button
                          type="button"
                          disabled={loadingId === pay.id}
                          onClick={() => void openPaymentReceiptDoc(pay.id)}
                          className="rounded-md bg-[#14b8a6] px-2.5 py-1 text-xs font-semibold text-[#04282b]"
                        >
                          Open Receipt
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="hidden md:block rounded-xl border border-[#cbe2ee] bg-white overflow-hidden">
                <table className="w-full table-fixed text-left text-sm">
                  <thead className="border-b border-[#e1f0f8] bg-[#f4fafe] text-xs font-mono uppercase text-[#557a90]">
                    <tr>
                      <th className="w-[18%] px-3 py-2.5">Receipt &amp; Date</th>
                      <th className="w-[24%] px-3 py-2.5">Customer &amp; Invoice</th>
                      <th className="w-[24%] px-3 py-2.5">Method &amp; Reference</th>
                      <th className="w-[18%] px-3 py-2.5 text-right">Amount Paid</th>
                      <th className="w-[16%] px-3 py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e1f0f8]">
                    {loading ? (
                      <tr>
                        <td colSpan={5} className="px-3 py-6 text-center text-[#557a90]">
                          Loading payment receipts...
                        </td>
                      </tr>
                    ) : payments.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-3 py-6 text-center text-[#557a90]">
                          No payment receipts recorded yet.
                        </td>
                      </tr>
                    ) : (
                      payments.map((pay) => (
                        <tr key={pay.id} className="hover:bg-[#f4fafe]">
                          <td className="px-3 py-2.5">
                            <p className="font-mono font-bold text-[#0a3654] truncate">
                              {pay.receipt_number}
                            </p>
                            <p className="font-mono text-[11px] text-[#557a90]">
                              {pay.payment_date}
                            </p>
                          </td>
                          <td className="px-3 py-2.5 text-xs">
                            <p className="font-medium text-[#082e49] truncate">
                              {pay.customer_name ?? '—'}
                            </p>
                            <p className="font-mono text-[11px] text-[#557a90] truncate">
                              {pay.invoice_number} · {pay.order_number ?? ''}
                            </p>
                          </td>
                          <td className="px-3 py-2.5 text-xs">
                            <p className="font-medium text-[#082e49] truncate">
                              {pay.payment_method_label}
                            </p>
                            <p className="font-mono text-[11px] text-[#557a90] truncate">
                              {pay.reference_no ?? pay.payment_account_label ?? '—'}
                            </p>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono text-xs font-bold text-emerald-700">
                            {pay.amount.toLocaleString()} {pay.currency ?? currency}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <button
                              type="button"
                              disabled={loadingId === pay.id}
                              onClick={() => void openPaymentReceiptDoc(pay.id)}
                              className="rounded-md bg-[#14b8a6] px-2.5 py-1 text-xs font-semibold text-[#04282b] hover:bg-[#2dd4bf] cursor-pointer"
                            >
                              Open Receipt
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {activeTab === 'credit_notes' && (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#557a90]">
                    Total Invoice Credit Notes (CN-)
                  </p>
                  <p className="mt-1 text-xl font-bold text-[#082e49]">
                    {creditSummary.total_credit_notes.toLocaleString()} {companySettings?.currency ?? 'RWF'}
                  </p>
                </div>
                <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#557a90]">
                    Total Deposit &amp; Customer Refunds
                  </p>
                  <p className="mt-1 text-xl font-bold text-[#0f766e]">
                    {creditSummary.total_deposit_refunds.toLocaleString()} {companySettings?.currency ?? 'RWF'}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-[#cbe2ee] bg-white overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#e1f0f8] bg-[#f4fafe] text-xs font-mono uppercase text-[#557a90]">
                    <tr>
                      <th className="px-3 py-2.5">CN #</th>
                      <th className="px-3 py-2.5">Date</th>
                      <th className="px-3 py-2.5">Type</th>
                      <th className="px-3 py-2.5">Customer</th>
                      <th className="px-3 py-2.5">Invoice / Order</th>
                      <th className="px-3 py-2.5">Reason</th>
                      <th className="px-3 py-2.5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e1f0f8]">
                    {loading ? (
                      <tr>
                        <td colSpan={7} className="px-3 py-6 text-center text-[#557a90]">
                          Loading credit notes and refunds...
                        </td>
                      </tr>
                    ) : creditNotes.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-3 py-6 text-center text-[#557a90]">
                          No credit notes or customer refunds issued yet.
                        </td>
                      </tr>
                    ) : (
                      creditNotes.map((cn) => (
                        <tr key={cn.id} className="hover:bg-[#f7fbfe]">
                          <td className="px-3 py-2.5 font-mono text-xs font-semibold text-[#0f766e]">
                            {cn.credit_note_number}
                          </td>
                          <td className="px-3 py-2.5 text-xs text-[#3d637a]">{cn.issue_date}</td>
                          <td className="px-3 py-2.5 text-xs font-medium text-[#082e49]">
                            {cn.type_label}
                            {cn.refund_method_label ? ` (${cn.refund_method_label})` : ''}
                          </td>
                          <td className="px-3 py-2.5 text-[#082e49]">{cn.customer_name}</td>
                          <td className="px-3 py-2.5 font-mono text-xs text-[#557a90]">
                            {cn.invoice_number ?? cn.order_number ?? '—'}
                          </td>
                          <td className="px-3 py-2.5 text-xs text-[#3d637a]">{cn.reason}</td>
                          <td className="px-3 py-2.5 text-right font-semibold text-[#082e49]">
                            {cn.amount.toLocaleString()} {cn.currency}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'proformas' && (
            <>
              <div className="grid gap-3 md:hidden">
                {loading ? (
                  <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
                    Loading documents...
                  </div>
                ) : orders.length === 0 ? (
                  <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
                    {proformaSubTab === 'issued'
                      ? 'No issued proforma invoices found yet.'
                      : 'Every matching order already has an issued PF-.'}
                  </div>
                ) : (
                  orders.map((ord) => {
                    const existingInv = ord.invoices?.[0] ?? null;
                    const canIssueInvHere =
                      canManageInvoices &&
                      !existingInv &&
                      ord.status !== 'draft' &&
                      ord.status !== 'cancelled';

                    return (
                      <div
                        key={ord.id}
                        className="rounded-xl border border-[#cbe2ee] bg-white p-4 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-mono font-bold text-[#0a3654]">
                              {ord.proforma_number ?? 'PREVIEW'}
                            </p>
                            <p className="text-xs text-[#3d637a] truncate">
                              {ord.order_number} · {ord.customer?.name}
                            </p>
                          </div>
                          <span className="font-mono text-xs font-semibold text-[#082e49]">
                            {ord.total_amount.toLocaleString()} {ord.currency}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#557a90]">
                          {ord.start_date} → {ord.expected_return_date} ({ord.duration_days}d)
                        </p>
                        <div className="flex flex-wrap justify-end gap-2 border-t border-[#e1f0f8] pt-2">
                          <button
                            type="button"
                            onClick={() => void openOrderDetail(ord.id)}
                            className="rounded-md border border-[#bcd8e7] px-2.5 py-1 text-xs font-medium text-[#0a3654]"
                          >
                            Order
                          </button>
                          <button
                            type="button"
                            disabled={loadingId === ord.id}
                            onClick={() => void openProforma(ord.id)}
                            className="rounded-md border border-[#bcd8e7] bg-[#eef7fc] px-2.5 py-1 text-xs font-semibold text-[#0a3654]"
                          >
                            {ord.proforma_number ? 'Open / Print' : 'Preview & Issue'}
                          </button>
                          {canIssueInvHere && (
                            <button
                              type="button"
                              onClick={() => setIssueOrderTarget(ord)}
                              className="rounded-md bg-[#14b8a6] px-2.5 py-1 text-xs font-semibold text-[#04282b]"
                            >
                              + Final Invoice
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="hidden md:block rounded-xl border border-[#cbe2ee] bg-white overflow-hidden">
                <table className="w-full table-fixed text-left text-sm">
                  <thead className="border-b border-[#e1f0f8] bg-[#f4fafe] text-xs font-mono uppercase text-[#557a90]">
                    <tr>
                      <th className="w-[20%] px-3 py-2.5">PF # / Order</th>
                      <th className="w-[24%] px-3 py-2.5">Customer &amp; Site</th>
                      <th className="w-[18%] px-3 py-2.5">Rental Dates</th>
                      <th className="w-[15%] px-3 py-2.5 text-right">Order Total</th>
                      <th className="w-[23%] px-3 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e1f0f8]">
                    {loading ? (
                      <tr>
                        <td colSpan={5} className="px-3 py-6 text-center text-[#557a90]">
                          Loading documents...
                        </td>
                      </tr>
                    ) : orders.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-3 py-6 text-center text-[#557a90]">
                          {proformaSubTab === 'issued'
                            ? 'No issued proforma invoices found yet.'
                            : 'Every matching order already has an issued PF-.'}
                        </td>
                      </tr>
                    ) : (
                      orders.map((ord) => {
                        const existingInv = ord.invoices?.[0] ?? null;
                        const canIssueInvHere =
                          canManageInvoices &&
                          !existingInv &&
                          ord.status !== 'draft' &&
                          ord.status !== 'cancelled';

                        return (
                          <tr key={ord.id} className="hover:bg-[#f4fafe]">
                            <td className="px-3 py-2.5">
                              <p className="font-mono font-bold text-[#0a3654] truncate">
                                {ord.proforma_number ?? 'Not Issued'}
                              </p>
                              <p className="font-mono text-[11px] text-[#557a90] truncate">
                                {ord.order_number} · {ord.status_label}
                              </p>
                            </td>
                            <td className="px-3 py-2.5 text-xs">
                              <p className="font-medium text-[#082e49] truncate">
                                {ord.customer?.name ?? '—'}
                              </p>
                              <p className="text-[#557a90] truncate">
                                {ord.job_site?.site_name ?? 'No site'}
                              </p>
                            </td>
                            <td className="px-3 py-2.5 text-xs">
                              <p className="font-mono text-[#082e49] truncate">
                                {ord.start_date} → {ord.expected_return_date}
                              </p>
                              <p className="text-[11px] text-[#557a90]">
                                {ord.duration_days} days
                                {ord.is_extension ? ' · Extension' : ''}
                              </p>
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono text-xs font-bold text-[#082e49]">
                              {ord.total_amount.toLocaleString()} {ord.currency}
                            </td>
                            <td className="px-3 py-2.5 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => void openOrderDetail(ord.id)}
                                  className="rounded-md border border-[#bcd8e7] px-2 py-1 text-xs font-medium text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
                                >
                                  Order
                                </button>
                                <button
                                  type="button"
                                  disabled={loadingId === ord.id}
                                  onClick={() => void openProforma(ord.id)}
                                  className="rounded-md border border-[#bcd8e7] bg-[#eef7fc] px-2.5 py-1 text-xs font-semibold text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
                                >
                                  {ord.proforma_number ? 'Open PF-' : 'Preview PF-'}
                                </button>
                                {canIssueInvHere && (
                                  <button
                                    type="button"
                                    onClick={() => setIssueOrderTarget(ord)}
                                    className="rounded-md bg-[#14b8a6] px-2.5 py-1 text-xs font-semibold text-[#04282b] hover:bg-[#2dd4bf] cursor-pointer"
                                  >
                                    + Final Inv
                                  </button>
                                )}
                                {existingInv && canManageInvoices && (
                                  <button
                                    type="button"
                                    onClick={() => void openFinalInvoiceDoc(existingInv.id)}
                                    className="rounded-md border border-[#14b8a6]/50 bg-[#f0fdfa] px-2 py-1 font-mono text-xs font-semibold text-[#0f766e] hover:border-[#0d9488] cursor-pointer"
                                  >
                                    {existingInv.invoice_number}
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}

          <PaginationBar page={page} lastPage={lastPage} onPageChange={setPage} />
        </div>
      )}

      {cnModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#041c2c]/60 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#cbe2ee] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-[#082e49]">
                Issue Credit Note or Refund
              </h2>
              <button
                type="button"
                onClick={() => setCnModalOpen(false)}
                className="text-sm text-[#557a90] hover:text-[#082e49] cursor-pointer"
              >
                Close
              </button>
            </div>
            {cnError && (
              <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
                {cnError}
              </div>
            )}
            <form onSubmit={handleSaveCreditNote} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    Type
                  </label>
                  <select
                    value={cnForm.type}
                    onChange={(e) =>
                      setCnForm({
                        ...cnForm,
                        type: e.target.value as CreditNoteTypeValue,
                        invoice_id: '',
                      })
                    }
                    className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                  >
                    <option value="credit_note">Invoice Credit Note</option>
                    <option value="deposit_refund">Deposit / Customer Refund</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    Issue Date
                  </label>
                  <input
                    type="date"
                    required
                    value={cnForm.issue_date}
                    onChange={(e) => setCnForm({ ...cnForm, issue_date: e.target.value })}
                    className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Customer
                </label>
                <select
                  required
                  value={cnForm.customer_id}
                  onChange={(e) =>
                    setCnForm({
                      ...cnForm,
                      customer_id: e.target.value,
                      invoice_id: '',
                      rental_order_id: '',
                    })
                  }
                  className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                >
                  <option value="">Select customer...</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              {cnForm.type === 'credit_note' ? (
                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    Target Invoice (with balance due)
                  </label>
                  <select
                    required
                    value={cnForm.invoice_id}
                    onChange={(e) => setCnForm({ ...cnForm, invoice_id: e.target.value })}
                    className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                  >
                    <option value="">Select invoice...</option>
                    {invoices
                      .filter(
                        (inv) =>
                          String(inv.customer_id) === cnForm.customer_id &&
                          inv.balance_due > 0
                      )
                      .map((inv) => (
                        <option key={inv.id} value={inv.id}>
                          {inv.invoice_number} · Balance: {inv.balance_due.toLocaleString()}{' '}
                          {inv.currency}
                        </option>
                      ))}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    Rental Order (Optional, for Deposit Refund)
                  </label>
                  <select
                    value={cnForm.rental_order_id}
                    onChange={(e) =>
                      setCnForm({ ...cnForm, rental_order_id: e.target.value })
                    }
                    className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                  >
                    <option value="">General customer refund</option>
                    {orders
                      .filter((o) => String(o.customer_id) === cnForm.customer_id)
                      .map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.order_number} · Deposit: {o.deposit_amount.toLocaleString()}{' '}
                          {o.currency}
                        </option>
                      ))}
                  </select>
                </div>
              )}
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    Amount
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={cnForm.amount}
                    onChange={(e) => setCnForm({ ...cnForm, amount: e.target.value })}
                    className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                  />
                </div>
                {cnForm.type === 'deposit_refund' && (
                  <div>
                    <label className="block text-xs font-medium text-[#0a3654] mb-1">
                      Refund Method
                    </label>
                    <select
                      value={cnForm.refund_method}
                      onChange={(e) =>
                        setCnForm({
                          ...cnForm,
                          refund_method: e.target.value as PaymentMethodValue,
                        })
                      }
                      className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                    >
                      <option value="bank_transfer">Bank Transfer</option>
                      <option value="mobile_money">Mobile Money</option>
                      <option value="cash">Cash</option>
                      <option value="cheque">Cheque</option>
                    </select>
                  </div>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Reason
                </label>
                <input
                  type="text"
                  required
                  value={cnForm.reason}
                  onChange={(e) => setCnForm({ ...cnForm, reason: e.target.value })}
                  placeholder="e.g., Early return adjustment or security deposit refund"
                  className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCnModalOpen(false)}
                  className="rounded-lg border border-[#bcd8e7] px-4 py-2 text-sm font-medium text-[#3d637a] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={cnSaving}
                  className="rounded-lg bg-[#0a3654] px-4 py-2 text-sm font-semibold text-white cursor-pointer"
                >
                  {cnSaving ? 'Issuing...' : 'Issue CN-'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {detailOrder && (
        <OrderDetailModal
          order={detailOrder}
          canManage={canManageOrders}
          onClose={() => setDetailOrder(null)}
          onEdit={() => setDetailOrder(null)}
          onUpdated={(updated) => {
            setDetailOrder(updated);
            setReloadNonce((n) => n + 1);
          }}
        />
      )}

      {issueOrderTarget && (
        <FinalInvoiceModal
          order={issueOrderTarget}
          onClose={() => setIssueOrderTarget(null)}
          onIssued={(inv) => {
            setIssueOrderTarget(null);
            setSelectedTab('final_invoices');
            setReloadNonce((n) => n + 1);
            void openFinalInvoiceDoc(inv.id);
          }}
        />
      )}

      {paymentInvoiceTarget && (
        <RecordPaymentModal
          invoice={paymentInvoiceTarget}
          onClose={() => setPaymentInvoiceTarget(null)}
          onRecorded={(payment) => {
            setPaymentInvoiceTarget(null);
            setReloadNonce((n) => n + 1);
            void openPaymentReceiptDoc(payment.id);
          }}
        />
      )}

      {activeDoc && (
        <DocumentViewerModal
          document={activeDoc}
          canIssue={canIssueProforma}
          onClose={() => setActiveDoc(null)}
          onIssued={(issuedDoc) => {
            if (issuedDoc.document_type === 'proforma') {
              setActiveDoc(issuedDoc);
            }
            setReloadNonce((n) => n + 1);
          }}
        />
      )}
    </AppShell>
  );
}
