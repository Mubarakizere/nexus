'use client';

import Image from 'next/image';
import { useState } from 'react';
import { useToast } from '@/components/toast-provider';
import { ApiError, apiRequest } from '@/lib/api';
import type {
  DeliveryNoteDocument,
  PacklistDocument,
  ProformaDocument,
} from '@/lib/types';

type ActiveDocument = ProformaDocument | PacklistDocument | DeliveryNoteDocument;

export function DocumentViewerModal({
  document: initialDoc,
  canIssue,
  onClose,
  onIssued,
}: {
  document: ActiveDocument;
  canIssue?: boolean;
  onClose: () => void;
  onIssued?: (doc: ActiveDocument) => void;
}) {
  const toast = useToast();
  const [doc, setDoc] = useState<ActiveDocument>(initialDoc);
  const [issuing, setIssuing] = useState(false);

  const handleIssueOfficial = async () => {
    if (doc.document_type === 'delivery_note') return;
    setIssuing(true);
    try {
      const endpoint =
        doc.document_type === 'proforma'
          ? `/rental-orders/${doc.order.id}/proforma`
          : `/rental-orders/${doc.order.id}/packlist`;
      const res = await apiRequest<{ message: string; document: ActiveDocument }>(
        endpoint,
        { method: 'POST' }
      );
      setDoc(res.document);
      toast.success(res.message);
      onIssued?.(res.document);
    } catch (err: unknown) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to issue document.');
    } finally {
      setIssuing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#041c2c]/70 p-2 sm:p-6 print:static print:inset-auto print:bg-white print:p-0 print:block"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl rounded-2xl border border-[#cbe2ee] bg-white shadow-2xl max-h-[94vh] flex flex-col overflow-hidden print:max-w-none print:max-h-none print:rounded-none print:border-0 print:shadow-none print:overflow-visible"
      >
        <div className="border-b border-[#e1f0f8] bg-[#f4fafe] px-5 py-3 flex flex-wrap items-center justify-between gap-2 print:hidden">
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-[#0a3654] px-2.5 py-1 font-mono text-xs font-semibold text-white">
              {doc.document_number}
            </span>
            <span className="text-sm font-semibold text-[#082e49]">{doc.title}</span>
            {doc.document_type === 'packlist' && (
              <span className="rounded-full bg-[#14b8a6]/15 px-2 py-0.5 text-[11px] font-semibold text-[#0f766e]">
                Price-Free
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {canIssue &&
              doc.document_type !== 'delivery_note' &&
              !doc.is_issued && (
                <button
                  type="button"
                  disabled={issuing}
                  onClick={() => void handleIssueOfficial()}
                  className="rounded-lg bg-[#14b8a6] px-3 py-1.5 text-xs font-semibold text-[#04282b] hover:bg-[#2dd4bf] cursor-pointer"
                >
                  {issuing
                    ? 'Issuing...'
                    : `Issue Official ${doc.document_type === 'proforma' ? 'PF-' : 'PK-'}`}
                </button>
              )}
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-lg bg-[#0a3654] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0e4d73] cursor-pointer"
            >
              Print / PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#cbe2ee] bg-white px-3 py-1.5 text-xs font-medium text-[#3d637a] cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-6 text-[#082e49] print:overflow-visible print:p-0">
          {/* Document Letterhead */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[#0a3654] pb-4">
            <div>
              <p className="text-lg font-bold tracking-tight text-[#082e49]">
                {doc.company.company_name}
              </p>
              {doc.company.legal_name && (
                <p className="text-xs text-[#3d637a]">{doc.company.legal_name}</p>
              )}
              <p className="text-xs text-[#557a90]">
                {[
                  doc.company.address,
                  doc.company.phone,
                  doc.company.email,
                  doc.company.tax_id ? `TIN ${doc.company.tax_id}` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs font-mono uppercase tracking-wider text-[#0d9488]">
                {doc.title}
              </p>
              <p className="text-lg font-mono font-bold text-[#0a3654]">
                {doc.document_number}
              </p>
              <p className="text-xs text-[#557a90]">
                Order: <span className="font-mono font-semibold">{doc.order.order_number}</span>
              </p>
              {doc.document_type === 'delivery_note' && (
                <p className="text-xs text-[#557a90]">
                  Dispatch: <span className="font-mono">{doc.dispatch_number}</span> · {doc.dispatch_date}
                </p>
              )}
              {doc.document_type === 'proforma' && (
                <p className="text-xs text-[#557a90]">Valid until: {doc.valid_until}</p>
              )}
            </div>
          </div>

          {/* Customer / Site / Logistics */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-[#cbe2ee] bg-[#f4fafe] p-4 text-xs print:bg-slate-50">
            <div className="space-y-1">
              <p className="font-mono uppercase text-[10px] text-[#557a90]">Customer</p>
              <p className="font-semibold text-sm text-[#082e49]">{doc.customer.name}</p>
              {doc.customer.contact_person && (
                <p>Attn: {doc.customer.contact_person}</p>
              )}
              {doc.customer.phone && <p>Tel: {doc.customer.phone}</p>}
              {doc.document_type === 'proforma' && doc.customer.billing_address && (
                <p>{doc.customer.billing_address}</p>
              )}
              {doc.document_type === 'proforma' && doc.customer.tax_id && (
                <p>TIN: {doc.customer.tax_id}</p>
              )}
            </div>

            <div className="space-y-1">
              <p className="font-mono uppercase text-[10px] text-[#557a90]">
                {doc.document_type === 'delivery_note'
                  ? 'Destination & Driver'
                  : 'Job Site & Dates'}
              </p>
              {doc.job_site && (
                <p className="font-semibold text-sm text-[#082e49]">
                  {doc.job_site.site_name}
                </p>
              )}
              {doc.document_type === 'delivery_note' ? (
                <>
                  <p>{doc.logistics.destination}</p>
                  <p>
                    Driver: <span className="font-semibold">{doc.logistics.driver_name}</span>
                    {doc.logistics.driver_phone ? ` (${doc.logistics.driver_phone})` : ''}
                  </p>
                  {doc.logistics.vehicle_plate && (
                    <p>Vehicle: <span className="font-mono font-semibold">{doc.logistics.vehicle_plate}</span></p>
                  )}
                </>
              ) : (
                <>
                  {doc.job_site?.address && <p>{doc.job_site.address}</p>}
                  <p>
                    Rental Window: {doc.order.start_date} to {doc.order.expected_return_date}
                  </p>
                  {doc.document_type === 'packlist' && doc.job_site?.delivery_notes && (
                    <p className="text-[#0f766e]">Note: {doc.job_site.delivery_notes}</p>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Document Body by Type */}
          {doc.document_type === 'proforma' && (
            <>
              <div className="overflow-hidden rounded-xl border border-[#cbe2ee]">
                <table className="w-full table-fixed text-left text-xs">
                  <thead className="border-b border-[#cbe2ee] bg-[#f4fafe] font-mono uppercase text-[#557a90]">
                    <tr>
                      <th className="w-[38%] px-3 py-2.5">Material</th>
                      <th className="w-[12%] px-3 py-2.5 text-right">Qty</th>
                      <th className="w-[16%] px-3 py-2.5 text-right">Rate</th>
                      <th className="w-[14%] px-3 py-2.5 text-right">Units</th>
                      <th className="w-[20%] px-3 py-2.5 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e1f0f8]">
                    {doc.items.map((item) => (
                      <tr key={item.id}>
                        <td className="px-3 py-2.5">
                          <p className="font-semibold text-[#082e49]">
                            {item.name} ({item.code})
                          </p>
                          <p className="text-[11px] text-[#557a90]">
                            {item.calculation_summary}
                          </p>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono">
                          {item.quantity} {item.unit}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono">
                          {item.unit_rate.toLocaleString()} {doc.totals.currency}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono">
                          {item.billing_units}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-semibold">
                          {item.line_subtotal.toLocaleString()} {doc.totals.currency}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col sm:flex-row justify-between gap-4">
                <div className="max-w-md space-y-1.5 text-xs text-[#557a90]">
                  <p className="font-semibold text-[#082e49]">
                    Payment Terms: Net {doc.terms.payment_terms_days} days
                  </p>
                  {doc.terms.footer_notes && <p>{doc.terms.footer_notes}</p>}
                  {doc.order.notes && <p>Order Notes: {doc.order.notes}</p>}
                </div>

                <div className="w-full sm:w-72 rounded-xl border border-[#cbe2ee] bg-[#f4fafe] p-4 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#557a90]">Rental Subtotal</span>
                    <span className="font-mono font-medium">
                      {doc.totals.subtotal.toLocaleString()} {doc.totals.currency}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#557a90]">Delivery</span>
                    <span className="font-mono">
                      {doc.totals.delivery_charge.toLocaleString()} {doc.totals.currency}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#557a90]">Discount</span>
                    <span className="font-mono">
                      -{doc.totals.discount_amount.toLocaleString()} {doc.totals.currency}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#557a90]">Tax ({doc.totals.tax_rate}%)</span>
                    <span className="font-mono">
                      {doc.totals.tax_amount.toLocaleString()} {doc.totals.currency}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-[#cbe2ee] pt-2 text-sm font-bold text-[#082e49]">
                    <span>Total Proforma</span>
                    <span className="font-mono">
                      {doc.totals.total_amount.toLocaleString()} {doc.totals.currency}
                    </span>
                  </div>
                  <div className="flex justify-between text-[11px] text-[#0f766e]">
                    <span>Refundable Security Deposit</span>
                    <span className="font-mono font-semibold">
                      {doc.totals.deposit_amount.toLocaleString()} {doc.totals.currency}
                    </span>
                  </div>
                </div>
              </div>
            </>
          )}

          {doc.document_type === 'packlist' && (
            <>
              <div className="overflow-hidden rounded-xl border border-[#cbe2ee]">
                <table className="w-full table-fixed text-left text-xs">
                  <thead className="border-b border-[#cbe2ee] bg-[#f4fafe] font-mono uppercase text-[#557a90]">
                    <tr>
                      <th className="w-[40%] px-3 py-2.5">Material &amp; Specs</th>
                      <th className="w-[34%] px-3 py-2.5">Consolidated Sources</th>
                      <th className="w-[14%] px-3 py-2.5 text-right">Total Qty</th>
                      <th className="w-[12%] px-3 py-2.5 text-right">Dispatched</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e1f0f8]">
                    {doc.items.map((item) => (
                      <tr key={item.material_id}>
                        <td className="px-3 py-2.5">
                          <div className="flex items-start gap-2.5">
                            {item.photo_url && (
                              <Image
                                src={item.photo_url}
                                alt={item.name}
                                width={36}
                                height={36}
                                unoptimized
                                className="h-9 w-9 shrink-0 rounded border border-[#cbe2ee] object-cover"
                              />
                            )}
                            <div className="min-w-0">
                              <p className="font-semibold text-[#082e49]">
                                {item.name} ({item.code})
                              </p>
                              {item.specifications && (
                                <p className="text-[11px] text-[#557a90]">
                                  {item.specifications}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-[11px] text-[#3d637a]">
                          {item.sources.length === 0 ? (
                            <span>Unallocated</span>
                          ) : (
                            <ul className="space-y-0.5">
                              {item.sources.map((src, idx) => (
                                <li key={idx}>
                                  {src.origin}: <span className="font-mono font-semibold">{src.quantity}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-semibold">
                          {item.total_qty} {item.unit}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono">
                          {item.dispatched_qty}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#cbe2ee] bg-[#f4fafe] px-4 py-3 text-xs">
                <p>
                  Line items: <span className="font-mono font-semibold">{doc.summary.total_line_items}</span> · Total Units:{' '}
                  <span className="font-mono font-semibold">{doc.summary.total_units}</span> · Est. Weight:{' '}
                  <span className="font-mono font-semibold">{doc.summary.total_weight_kg} kg</span>
                </p>
                <p className="font-mono text-[11px] text-[#0f766e]">
                  OPERATIONAL PACKLIST · NO PRICING DISPLAYED
                </p>
              </div>
            </>
          )}

          {doc.document_type === 'delivery_note' && (
            <>
              <div className="overflow-hidden rounded-xl border border-[#cbe2ee]">
                <table className="w-full table-fixed text-left text-xs">
                  <thead className="border-b border-[#cbe2ee] bg-[#f4fafe] font-mono uppercase text-[#557a90]">
                    <tr>
                      <th className="w-[46%] px-3 py-2.5">Material</th>
                      <th className="w-[34%] px-3 py-2.5">Source / Origin</th>
                      <th className="w-[20%] px-3 py-2.5 text-right">Dispatched Qty</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e1f0f8]">
                    {doc.items.map((item) => (
                      <tr key={item.id}>
                        <td className="px-3 py-2.5">
                          <p className="font-semibold text-[#082e49]">
                            {item.name} ({item.code})
                          </p>
                          {item.specifications && (
                            <p className="text-[11px] text-[#557a90]">
                              {item.specifications}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-[#3d637a]">
                          {item.source_label}: {item.origin}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-semibold text-[#082e49]">
                          {item.quantity} {item.unit}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex justify-between text-xs px-1">
                <span>
                  Dispatched by: <span className="font-semibold">{doc.logistics.dispatched_by ?? 'NEXUS Store'}</span>
                </span>
                <span className="font-mono font-bold">
                  Total Dispatched: {doc.total_units} units
                </span>
              </div>

              {doc.logistics.notes && (
                <p className="text-xs text-[#557a90]">Notes: {doc.logistics.notes}</p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 border-t border-[#cbe2ee] text-xs">
                <div className="space-y-4">
                  <p className="font-semibold text-[#082e49]">Dispatched / Store Sign-Off</p>
                  <div className="border-b border-dashed border-[#9ec6dc] h-6" />
                  <p className="text-[11px] text-[#557a90]">Name, Signature &amp; Date</p>
                </div>
                <div className="space-y-4">
                  <p className="font-semibold text-[#082e49]">
                    Customer / Site Receiver Sign-Off
                    {doc.logistics.receiver_name ? ` (${doc.logistics.receiver_name})` : ''}
                  </p>
                  <div className="border-b border-dashed border-[#9ec6dc] h-6" />
                  <p className="text-[11px] text-[#557a90]">
                    Received in good order — Name, Signature &amp; Date
                  </p>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
