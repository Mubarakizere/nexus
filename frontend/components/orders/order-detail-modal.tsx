'use client';

import { useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { FinalInvoiceModal } from '@/components/invoices/final-invoice-modal';
import { RecordPaymentModal } from '@/components/invoices/record-payment-modal';
import { DispatchModal } from '@/components/orders/dispatch-modal';
import { DocumentViewerModal } from '@/components/orders/document-viewer-modal';
import { ReturnInspectionModal } from '@/components/returns/return-inspection-modal';
import { useToast } from '@/components/toast-provider';
import { ApiError, apiRequest } from '@/lib/api';
import type {
  ClosingReportDocument,
  DeliveryNoteDocument,
  DispatchRecord,
  FinalInvoiceDocument,
  InvoiceSummary,
  PacklistDocument,
  PaymentReceiptDocument,
  ProformaDocument,
  RentalOrderSummary,
} from '@/lib/types';

type DetailTab = 'overview' | 'dispatches' | 'returns';
type ViewerDoc =
  | ProformaDocument
  | PacklistDocument
  | DeliveryNoteDocument
  | ClosingReportDocument
  | FinalInvoiceDocument
  | PaymentReceiptDocument;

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
  const { hasPermission, hasRole } = useAuth();
  const toast = useToast();

  const [tab, setTab] = useState<DetailTab>('overview');
  const [busy, setBusy] = useState(false);
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [activeDocument, setActiveDocument] = useState<ViewerDoc | null>(null);
  const [dispatchModalOpen, setDispatchModalOpen] = useState(false);
  const [returnModalOpen, setReturnModalOpen] = useState(false);
  const [finalInvoiceModalOpen, setFinalInvoiceModalOpen] = useState(false);
  const [paymentInvoiceTarget, setPaymentInvoiceTarget] = useState<InvoiceSummary | null>(null);

  const canDispatch = hasPermission('manage_dispatch');
  const canRecordReturns = hasPermission('manage_returns');
  const canManageInvoices = hasPermission('manage_invoices');
  const canViewProforma = hasRole('admin', 'manager', 'sales', 'finance');
  const canIssuePacklist = hasRole('admin', 'manager', 'sales', 'store');

  const refreshOrder = async () => {
    const res = await apiRequest<{ rental_order: RentalOrderSummary }>(
      `/rental-orders/${order.id}`
    );
    onUpdated(res.rental_order);
  };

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
          body: { reason: 'Cancelled from order detail view' },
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

  const openProforma = async () => {
    setLoadingDoc(true);
    try {
      const res = await apiRequest<{ document: ProformaDocument }>(
        `/rental-orders/${order.id}/documents/proforma`
      );
      setActiveDocument(res.document);
    } catch (err: unknown) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to load proforma.');
    } finally {
      setLoadingDoc(false);
    }
  };

  const openPacklist = async () => {
    setLoadingDoc(true);
    try {
      const res = await apiRequest<{ document: PacklistDocument }>(
        `/rental-orders/${order.id}/documents/packlist`
      );
      setActiveDocument(res.document);
    } catch (err: unknown) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to load packlist.');
    } finally {
      setLoadingDoc(false);
    }
  };

  const openDeliveryNote = async (dispatchId: number) => {
    setLoadingDoc(true);
    try {
      const res = await apiRequest<{ document: DeliveryNoteDocument }>(
        `/dispatches/${dispatchId}/delivery-note`
      );
      setActiveDocument(res.document);
    } catch (err: unknown) {
      toast.error(
        err instanceof ApiError ? err.message : 'Failed to load delivery note.'
      );
    } finally {
      setLoadingDoc(false);
    }
  };

  const openClosingReport = async () => {
    setLoadingDoc(true);
    try {
      const res = await apiRequest<{ document: ClosingReportDocument }>(
        `/rental-orders/${order.id}/documents/closing-report`
      );
      setActiveDocument(res.document);
    } catch (err: unknown) {
      toast.error(
        err instanceof ApiError ? err.message : 'Failed to load closing report.'
      );
    } finally {
      setLoadingDoc(false);
    }
  };

  const openFinalInvoiceDoc = async (invoiceId: number) => {
    setLoadingDoc(true);
    try {
      const res = await apiRequest<{ document: FinalInvoiceDocument }>(
        `/invoices/${invoiceId}/document`
      );
      setActiveDocument(res.document);
    } catch (err: unknown) {
      toast.error(
        err instanceof ApiError ? err.message : 'Failed to load final invoice.'
      );
    } finally {
      setLoadingDoc(false);
    }
  };

  const openPaymentModal = async (invoiceId: number) => {
    setLoadingDoc(true);
    try {
      const res = await apiRequest<{ invoice: InvoiceSummary }>(`/invoices/${invoiceId}`);
      setPaymentInvoiceTarget(res.invoice);
    } catch (err: unknown) {
      toast.error(
        err instanceof ApiError ? err.message : 'Failed to load invoice balance.'
      );
    } finally {
      setLoadingDoc(false);
    }
  };

  const existingInvoice = order.invoices?.[0] ?? null;
  const canIssueFinalInvoice =
    canManageInvoices &&
    !existingInvoice &&
    order.status !== 'draft' &&
    order.status !== 'cancelled';

  const canEdit = canManage && (order.status === 'draft' || order.status === 'confirmed');
  const canConfirm = canManage && order.status === 'draft';
  const canCancel = canManage && (order.status === 'draft' || order.status === 'confirmed');
  const canCreateDispatch =
    canDispatch &&
    (order.status === 'confirmed' || order.status === 'dispatched') &&
    (order.remaining_to_dispatch_qty ?? 0) > 0;
  const canCreateReturn =
    canRecordReturns &&
    (order.status === 'dispatched' || order.status === 'partially_returned') &&
    (order.remaining_to_return_qty ?? 0) > 0;
  const showClosingReport =
    (order.dispatched_total_qty ?? 0) > 0 ||
    (order.return_inspections?.length ?? 0) > 0;

  return (
    <>
      <div
        className={`fixed inset-0 z-50 flex items-center justify-center bg-[#041c2c]/65 p-3 sm:p-5 print:hidden`}
        onClick={onClose}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-4xl rounded-2xl border border-[#cbe2ee] bg-white shadow-2xl max-h-[92vh] flex flex-col overflow-hidden"
        >
          <div className="border-b border-[#e1f0f8] px-6 py-4 flex flex-wrap items-start justify-between gap-3">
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
                {order.proforma_number && (
                  <span className="rounded bg-[#eef7fc] border border-[#cbe2ee] px-2 py-0.5 font-mono text-[10px] text-[#0a3654]">
                    {order.proforma_number}
                  </span>
                )}
                {order.packlist_number && (
                  <span className="rounded bg-[#eef7fc] border border-[#cbe2ee] px-2 py-0.5 font-mono text-[10px] text-[#0f766e]">
                    {order.packlist_number}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-[#557a90]">
                {order.customer?.name}
                {order.job_site ? ` · ${order.job_site.site_name}` : ''} ·{' '}
                {order.start_date} → {order.expected_return_date} ({order.duration_days}d)
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {canViewProforma && (
                <button
                  type="button"
                  disabled={loadingDoc}
                  onClick={() => void openProforma()}
                  className="rounded-lg border border-[#cbe2ee] bg-[#eef7fc] px-2.5 py-1.5 text-xs font-semibold text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
                >
                  {order.proforma_number ?? 'Proforma'}
                </button>
              )}
              <button
                type="button"
                disabled={loadingDoc}
                onClick={() => void openPacklist()}
                className="rounded-lg border border-[#cbe2ee] bg-[#eef7fc] px-2.5 py-1.5 text-xs font-semibold text-[#0f766e] hover:border-[#0d9488] cursor-pointer"
              >
                {order.packlist_number ?? 'Packlist'}
              </button>
              {showClosingReport && (
                <button
                  type="button"
                  disabled={loadingDoc}
                  onClick={() => void openClosingReport()}
                  className="rounded-lg border border-[#cbe2ee] bg-[#eef7fc] px-2.5 py-1.5 text-xs font-semibold text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
                >
                  Closing Report
                </button>
              )}
              {canManageInvoices && existingInvoice && (
                <button
                  type="button"
                  disabled={loadingDoc}
                  onClick={() => void openFinalInvoiceDoc(existingInvoice.id)}
                  className="rounded-lg border border-[#14b8a6]/50 bg-[#f0fdfa] px-2.5 py-1.5 font-mono text-xs font-semibold text-[#0f766e] hover:border-[#0d9488] cursor-pointer"
                >
                  {existingInvoice.invoice_number}
                </button>
              )}
              {canIssueFinalInvoice && (
                <button
                  type="button"
                  onClick={() => setFinalInvoiceModalOpen(true)}
                  className="rounded-lg border border-[#0a3654]/30 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
                >
                  + Final Invoice
                </button>
              )}
              {canCreateDispatch && (
                <button
                  type="button"
                  onClick={() => setDispatchModalOpen(true)}
                  className="rounded-lg bg-[#14b8a6] px-3 py-1.5 text-xs font-semibold text-[#04282b] hover:bg-[#2dd4bf] cursor-pointer"
                >
                  + Dispatch
                </button>
              )}
              {canCreateReturn && (
                <button
                  type="button"
                  onClick={() => setReturnModalOpen(true)}
                  className="rounded-lg bg-[#0a3654] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0e4d73] cursor-pointer"
                >
                  + Return
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[#cbe2ee] px-2.5 py-1.5 text-xs text-[#3d637a] cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>

          <div className="border-b border-[#e1f0f8] px-6 py-2 flex gap-2 bg-[#f4fafe]/60">
            <button
              type="button"
              onClick={() => setTab('overview')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                tab === 'overview'
                  ? 'bg-[#0a3654] text-white'
                  : 'text-[#3d637a] hover:bg-white'
              }`}
            >
              Overview &amp; Allocations
            </button>
            <button
              type="button"
              onClick={() => setTab('dispatches')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                tab === 'dispatches'
                  ? 'bg-[#0a3654] text-white'
                  : 'text-[#3d637a] hover:bg-white'
              }`}
            >
              Dispatches &amp; Notes ({order.dispatches?.length ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setTab('returns')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                tab === 'returns'
                  ? 'bg-[#0a3654] text-white'
                  : 'text-[#3d637a] hover:bg-white'
              }`}
            >
              Returns ({order.return_inspections?.length ?? 0})
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            {tab === 'overview' ? (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                  <div className="rounded-xl border border-[#e1f0f8] bg-[#eef7fc] p-3">
                    <p className="text-[10px] font-mono text-[#557a90]">TOTAL RENTAL</p>
                    <p className="mt-1 font-mono text-sm font-bold text-[#082e49]">
                      {order.total_amount.toLocaleString()} {order.currency}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#e1f0f8] bg-[#eef7fc] p-3">
                    <p className="text-[10px] font-mono text-[#557a90]">OWNED / SUPPLIER</p>
                    <p className="mt-1 font-mono text-sm font-bold text-[#0a3654]">
                      {order.owned_total_qty} / {order.supplier_total_qty}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#e1f0f8] bg-[#eef7fc] p-3">
                    <p className="text-[10px] font-mono text-[#557a90]">DISPATCHED</p>
                    <p className="mt-1 font-mono text-sm font-bold text-[#0f766e]">
                      {order.dispatched_total_qty ?? 0} /{' '}
                      {order.owned_total_qty + order.supplier_total_qty}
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
                              {alloc.source_type === 'supplier' &&
                                alloc.delivery_mode_label && (
                                  <span className="text-[11px] text-[#557a90]">
                                    · {alloc.delivery_mode_label}
                                  </span>
                                )}
                            </div>
                            <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-[#3d637a]">
                              <span>
                                {alloc.allocated_qty} {item.material?.unit} (
                                {alloc.dispatched_qty} sent)
                              </span>
                              {alloc.source_type === 'supplier' && (
                                <>
                                  <span>
                                    Cost:{' '}
                                    {(alloc.supplier_total_cost ?? 0).toLocaleString()}{' '}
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
                      +{order.delivery_charge.toLocaleString()} / -
                      {order.discount_amount.toLocaleString()}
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

                {canManageInvoices && existingInvoice && (
                  <div className="rounded-xl border border-[#14b8a6]/40 bg-[#f0fdfa] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-mono font-bold text-[#082e49]">
                        Final Invoice {existingInvoice.invoice_number} ·{' '}
                        <span className="font-sans font-semibold text-[#0f766e]">
                          {existingInvoice.status_label}
                        </span>
                      </p>
                      <p className="mt-0.5 text-[#3d637a] font-mono">
                        Billed: {existingInvoice.total_amount.toLocaleString()}{' '}
                        {existingInvoice.currency} · Paid:{' '}
                        {existingInvoice.paid_amount.toLocaleString()} · Balance:{' '}
                        <strong className="text-[#0a3654]">
                          {existingInvoice.balance_due.toLocaleString()}{' '}
                          {existingInvoice.currency}
                        </strong>
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={loadingDoc}
                        onClick={() => void openFinalInvoiceDoc(existingInvoice.id)}
                        className="rounded-lg border border-[#bcd8e7] bg-white px-3 py-1.5 font-semibold text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
                      >
                        Open Invoice
                      </button>
                      {existingInvoice.balance_due > 0 && (
                        <button
                          type="button"
                          disabled={loadingDoc}
                          onClick={() => void openPaymentModal(existingInvoice.id)}
                          className="rounded-lg bg-[#14b8a6] px-3 py-1.5 font-semibold text-[#04282b] hover:bg-[#2dd4bf] cursor-pointer"
                        >
                          + Record Payment
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </>
            ) : tab === 'dispatches' ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-[#557a90]">
                    Remaining units to dispatch:{' '}
                    <span className="font-mono font-semibold text-[#082e49]">
                      {order.remaining_to_dispatch_qty ?? 0}
                    </span>
                  </p>
                  {canCreateDispatch && (
                    <button
                      type="button"
                      onClick={() => setDispatchModalOpen(true)}
                      className="rounded-lg bg-[#14b8a6] px-3 py-1.5 text-xs font-semibold text-[#04282b] hover:bg-[#2dd4bf] cursor-pointer"
                    >
                      + Dispatch Remaining
                    </button>
                  )}
                </div>

                {(order.dispatches?.length ?? 0) === 0 ? (
                  <p className="rounded-xl border border-[#e1f0f8] px-4 py-6 text-center text-xs text-[#557a90]">
                    No dispatches recorded for this order yet.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {order.dispatches?.map((disp) => (
                      <div
                        key={disp.id}
                        className="rounded-xl border border-[#cbe2ee] bg-white p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold text-[#082e49]">
                              {disp.delivery_note_number}
                            </span>
                            <span className="rounded bg-[#eef7fc] px-2 py-0.5 font-mono text-[11px] text-[#3d637a]">
                              {disp.dispatch_number}
                            </span>
                            <span className="text-[#557a90]">{disp.dispatch_date}</span>
                          </div>
                          <p className="text-[#3d637a]">
                            Driver: <span className="font-medium">{disp.driver_name}</span>
                            {disp.vehicle_plate ? ` · ${disp.vehicle_plate}` : ''} ·{' '}
                            {disp.total_units} units
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => void openDeliveryNote(disp.id)}
                          className="rounded-lg border border-[#bcd8e7] bg-[#eef7fc] px-3 py-1.5 text-xs font-semibold text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
                        >
                          Delivery Note
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-[#557a90]">
                    Returned:{' '}
                    <span className="font-mono font-semibold text-[#082e49]">
                      {order.returned_total_qty ?? 0}
                    </span>{' '}
                    / {order.dispatched_total_qty ?? 0} dispatched · Remaining out:{' '}
                    <span className="font-mono font-bold text-[#0f766e]">
                      {order.remaining_to_return_qty ?? 0}
                    </span>
                  </p>
                  <div className="flex items-center gap-2">
                    {showClosingReport && (
                      <button
                        type="button"
                        onClick={() => void openClosingReport()}
                        className="rounded-lg border border-[#bcd8e7] bg-[#eef7fc] px-3 py-1.5 text-xs font-semibold text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
                      >
                        Closing Report
                      </button>
                    )}
                    {canCreateReturn && (
                      <button
                        type="button"
                        onClick={() => setReturnModalOpen(true)}
                        className="rounded-lg bg-[#14b8a6] px-3 py-1.5 text-xs font-semibold text-[#04282b] hover:bg-[#2dd4bf] cursor-pointer"
                      >
                        + Record Return
                      </button>
                    )}
                  </div>
                </div>

                {(order.return_inspections?.length ?? 0) === 0 ? (
                  <p className="rounded-xl border border-[#e1f0f8] px-4 py-6 text-center text-xs text-[#557a90]">
                    No return inspections recorded for this order yet.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {order.return_inspections?.map((ri) => (
                      <div
                        key={ri.id}
                        className="rounded-xl border border-[#cbe2ee] bg-white p-4 space-y-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-semibold text-[#082e49]">
                              {ri.return_number}
                            </span>
                            <span className="text-[#557a90]">{ri.return_date}</span>
                            {ri.inspector && (
                              <span className="text-[#557a90]">· {ri.inspector.name}</span>
                            )}
                          </div>
                          <span className="font-mono font-semibold text-[#082e49]">
                            {ri.total_returned_units} units
                          </span>
                        </div>
                        <p className="font-mono text-[#3d637a]">
                          Good: {ri.good_units ?? 0} · Damaged: {ri.damaged_units ?? 0} ·
                          Repair: {ri.under_repair_units ?? 0} · Lost: {ri.lost_units ?? 0}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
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

      {dispatchModalOpen && (
        <DispatchModal
          order={order}
          onClose={() => setDispatchModalOpen(false)}
          onDispatched={(disp: DispatchRecord) => {
            setDispatchModalOpen(false);
            setTab('dispatches');
            void refreshOrder();
            void openDeliveryNote(disp.id);
          }}
        />
      )}

      {returnModalOpen && (
        <ReturnInspectionModal
          order={order}
          onClose={() => setReturnModalOpen(false)}
          onRecorded={() => {
            setReturnModalOpen(false);
            setTab('returns');
            void refreshOrder();
          }}
        />
      )}

      {finalInvoiceModalOpen && (
        <FinalInvoiceModal
          order={order}
          onClose={() => setFinalInvoiceModalOpen(false)}
          onIssued={(inv) => {
            setFinalInvoiceModalOpen(false);
            void refreshOrder();
            void openFinalInvoiceDoc(inv.id);
          }}
        />
      )}

      {paymentInvoiceTarget && (
        <RecordPaymentModal
          invoice={paymentInvoiceTarget}
          onClose={() => setPaymentInvoiceTarget(null)}
          onRecorded={async (payment) => {
            setPaymentInvoiceTarget(null);
            void refreshOrder();
            try {
              const res = await apiRequest<{ document: PaymentReceiptDocument }>(
                `/payments/${payment.id}/receipt`
              );
              setActiveDocument(res.document);
            } catch {
              // Toast already confirmed payment creation
            }
          }}
        />
      )}

      {activeDocument && (
        <DocumentViewerModal
          document={activeDocument}
          canIssue={
            activeDocument.document_type === 'proforma'
              ? canViewProforma
              : activeDocument.document_type === 'packlist'
                ? canIssuePacklist
                : false
          }
          onClose={() => setActiveDocument(null)}
          onIssued={() => void refreshOrder()}
        />
      )}
    </>
  );
}
