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

  const renderPacklist = (packlist: PacklistDocument) => (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[#0a3654] pb-4">
        <div className="flex items-start gap-3">
          {packlist.company.logo_url && (
            <Image
              src={packlist.company.logo_url}
              alt={packlist.company.company_name}
              width={56}
              height={56}
              unoptimized
              className="h-12 w-auto object-contain"
            />
          )}
          <div>
            <p className="text-lg font-bold tracking-tight text-[#082e49]">
              {packlist.company.company_name}
            </p>
            <p className="text-xs text-[#557a90]">
              {[
                packlist.company.address,
                packlist.company.phone,
                packlist.company.email,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-xs font-mono uppercase tracking-wider text-[#0d9488]">
            Consolidated Packlist
          </p>
          <p className="text-lg font-mono font-bold text-[#0a3654]">
            {packlist.document_number}
          </p>
          <p className="text-xs text-[#557a90]">
            Order: <span className="font-mono font-semibold">{packlist.order.order_number}</span>
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-[#cbe2ee] bg-[#f4fafe] p-4 text-xs print:bg-slate-50">
        <div>
          <p className="font-mono uppercase text-[10px] text-[#557a90]">Customer</p>
          <p className="font-semibold text-sm text-[#082e49]">{packlist.customer.name}</p>
          {packlist.customer.contact_person && (
            <p>Attn: {packlist.customer.contact_person}</p>
          )}
          {packlist.customer.phone && <p>Tel: {packlist.customer.phone}</p>}
        </div>
        <div>
          <p className="font-mono uppercase text-[10px] text-[#557a90]">Job Site &amp; Window</p>
          {packlist.job_site && (
            <p className="font-semibold text-sm text-[#082e49]">
              {packlist.job_site.site_name}
            </p>
          )}
          {packlist.job_site?.address && <p>{packlist.job_site.address}</p>}
          <p>
            {packlist.order.start_date} → {packlist.order.expected_return_date}
          </p>
          {packlist.job_site?.delivery_notes && (
            <p className="text-[#0f766e]">Note: {packlist.job_site.delivery_notes}</p>
          )}
        </div>
      </div>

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
            {packlist.items.map((item) => (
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
                        <p className="text-[11px] text-[#557a90]">{item.specifications}</p>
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
                          {src.origin}:{' '}
                          <span className="font-mono font-semibold">{src.quantity}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </td>
                <td className="px-3 py-2.5 text-right font-mono font-semibold">
                  {item.total_qty} {item.unit}
                </td>
                <td className="px-3 py-2.5 text-right font-mono">{item.dispatched_qty}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#cbe2ee] bg-[#f4fafe] px-4 py-3 text-xs">
        <p>
          Line items: <span className="font-mono font-semibold">{packlist.summary.total_line_items}</span> · Total Units:{' '}
          <span className="font-mono font-semibold">{packlist.summary.total_units}</span> · Est. Weight:{' '}
          <span className="font-mono font-semibold">{packlist.summary.total_weight_kg} kg</span>
        </p>
        <p className="font-mono text-[11px] text-[#0f766e]">
          OPERATIONAL PACKLIST · NO PRICING DISPLAYED
        </p>
      </div>
    </div>
  );

  const renderClientAgreement = (agreementDoc: ProformaDocument) => {
    const { company, order, customer, job_site, agreement, replacement_items, totals, terms } =
      agreementDoc;

    return (
      <div className="space-y-4 text-[#082e49]">
        {/* Header mirroring client spreadsheet */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-[#082e49] pb-3">
          <div className="flex items-start gap-3">
            {company.logo_url && (
              <Image
                src={company.logo_url}
                alt={company.company_name}
                width={56}
                height={56}
                unoptimized
                className="h-12 w-auto object-contain"
              />
            )}
            <div>
              <p className="text-sm font-bold uppercase tracking-wide text-[#082e49]">
                {company.company_name}
              </p>
              <p className="text-xs font-semibold text-[#3d637a]">
                {agreementDoc.issued_date_formatted}
              </p>
              <p className="text-[11px] text-[#557a90]">
                {[company.address, company.phone, company.tax_id ? `TIN ${company.tax_id}` : null]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
          </div>

          <div className="text-right text-xs">
            <p className="font-mono font-bold text-sm text-[#0a3654]">
              {agreementDoc.document_number}
            </p>
            <p className="text-[#557a90]">
              Order: <span className="font-mono font-semibold text-[#082e49]">{order.order_number}</span>
            </p>
          </div>
        </div>

        {/* Centered Client Title */}
        <div className="text-center space-y-1">
          <h2 className="text-sm sm:text-base font-bold uppercase underline underline-offset-4 tracking-wide text-[#082e49]">
            SCAFFOLDS RENTAL SERVICE SUMMARY AGREEMENTS
          </h2>
          {order.is_extension && (
            <p className="text-xs font-bold uppercase text-[#0a3654]">
              RENTAL SERVICE FEES - EXTENSION
              {order.parent_order_number ? ` (REF: ${order.parent_order_number})` : ''}
            </p>
          )}
        </div>

        {/* TIME ESTIMATION Box */}
        <div className="border-2 border-[#082e49] text-xs">
          <div className="bg-[#f4fafe] border-b border-[#082e49] px-3 py-1.5 text-center font-bold uppercase">
            TIME ESTIMATION
          </div>
          <div className="grid grid-cols-5 border-b border-[#cbe2ee] divide-x divide-[#cbe2ee]">
            <div className="px-2.5 py-1.5 font-medium">Time Period 1</div>
            <div className="px-2.5 py-1.5 font-mono text-center">
              {order.start_date_formatted ?? order.start_date}
            </div>
            <div className="px-2.5 py-1.5 text-center font-medium">Up to</div>
            <div className="px-2.5 py-1.5 font-mono text-center">
              {order.expected_return_date_formatted ?? order.expected_return_date}
            </div>
            <div className="px-2.5 py-1.5 text-right font-mono font-bold">
              {order.duration_days} DAYS
            </div>
          </div>
          <div className="flex items-center justify-between px-2.5 py-1.5 font-bold bg-white">
            <span>TOTAL ESTIMATED TIME</span>
            <span className="font-mono">{order.duration_days} DAYS</span>
          </div>
        </div>

        {/* Rental Fee Breakdown */}
        <div className="border-2 border-[#082e49] text-xs">
          <div className="bg-[#f4fafe] border-b border-[#082e49] px-3 py-1.5 text-center font-bold uppercase">
            RENTAL SERVICE FEE
          </div>

          {agreement.daily_items.length > 0 && (
            <>
              <table className="w-full table-fixed text-left">
                <thead className="border-b border-[#082e49] bg-[#eef7fc] text-[11px] font-bold uppercase">
                  <tr>
                    <th className="w-[44%] px-2.5 py-2 border-r border-[#cbe2ee]">
                      ITEM DESCRIPTION
                    </th>
                    <th className="w-[14%] px-2 py-2 text-center border-r border-[#cbe2ee]">
                      QUANTITY
                    </th>
                    <th className="w-[16%] px-2 py-2 text-center border-r border-[#cbe2ee]">
                      U.PRICE ({totals.currency}/Day)
                    </th>
                    <th className="w-[10%] px-2 py-2 text-center border-r border-[#cbe2ee]">
                      Duration
                    </th>
                    <th className="w-[16%] px-2.5 py-2 text-right">
                      TOTAL ({totals.currency}/Day)
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#cbe2ee]">
                  {agreement.daily_items.map((item) => (
                    <tr key={item.id}>
                      <td className="px-2.5 py-2 border-r border-[#cbe2ee]">
                        <p className="font-semibold uppercase">{item.name}</p>
                        {item.specifications && (
                          <p className="text-[11px] text-[#557a90]">
                            {item.specifications}
                          </p>
                        )}
                      </td>
                      <td className="px-2 py-2 text-center font-mono border-r border-[#cbe2ee]">
                        {item.quantity} {item.unit}
                      </td>
                      <td className="px-2 py-2 text-center font-mono border-r border-[#cbe2ee]">
                        {item.unit_rate.toLocaleString()}
                      </td>
                      <td className="px-2 py-2 text-center font-mono border-r border-[#cbe2ee]">
                        1
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono font-bold">
                        {(item.daily_line_total ?? 0).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="border-t border-[#cbe2ee] divide-y divide-[#cbe2ee]">
                <div className="flex justify-between px-2.5 py-1.5">
                  <span>TOTAL PRICE PER DAY ({totals.currency}/Day)</span>
                  <span className="font-mono font-semibold">
                    {agreement.daily_rate_total.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between px-2.5 py-1.5">
                  <span>TOTAL Duration (DAYS)</span>
                  <span className="font-mono font-semibold">{order.duration_days}</span>
                </div>
                <div className="flex justify-between px-2.5 py-1.5 font-bold bg-[#f4fafe]">
                  <span>TOTAL RENTAL PRICE ({totals.currency})</span>
                  <span className="font-mono">
                    {agreement.daily_rental_total.toLocaleString()}
                  </span>
                </div>
              </div>
            </>
          )}

          {agreement.other_items.length > 0 && (
            <table className="w-full table-fixed text-left border-t border-[#082e49]">
              <thead className="border-b border-[#cbe2ee] bg-[#eef7fc] text-[11px] font-bold uppercase">
                <tr>
                  <th className="w-[44%] px-2.5 py-1.5 border-r border-[#cbe2ee]">
                    SET / PERIOD ITEM DESCRIPTION
                  </th>
                  <th className="w-[18%] px-2 py-1.5 text-center border-r border-[#cbe2ee]">
                    QUANTITY
                  </th>
                  <th className="w-[22%] px-2 py-1.5 text-center border-r border-[#cbe2ee]">
                    U.PRICE ({totals.currency})
                  </th>
                  <th className="w-[16%] px-2.5 py-1.5 text-right">
                    TOTAL ({totals.currency})
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#cbe2ee]">
                {agreement.other_items.map((item) => (
                  <tr key={item.id}>
                    <td className="px-2.5 py-2 border-r border-[#cbe2ee]">
                      <p className="font-semibold uppercase">{item.name}</p>
                      <p className="text-[11px] text-[#557a90]">
                        {item.rate_period_label}
                        {item.specifications ? ` · ${item.specifications}` : ''}
                      </p>
                    </td>
                    <td className="px-2 py-2 text-center font-mono border-r border-[#cbe2ee]">
                      {item.quantity} {item.unit}
                    </td>
                    <td className="px-2 py-2 text-center font-mono border-r border-[#cbe2ee]">
                      {item.unit_rate.toLocaleString()}
                    </td>
                    <td className="px-2.5 py-2 text-right font-mono font-bold">
                      {item.line_subtotal.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {(totals.delivery_charge > 0 ||
            totals.discount_amount > 0 ||
            totals.tax_amount > 0) && (
            <div className="border-t border-[#cbe2ee] divide-y divide-[#cbe2ee] text-xs">
              {totals.delivery_charge > 0 && (
                <div className="flex justify-between px-2.5 py-1.5">
                  <span>Transport / Delivery Charge</span>
                  <span className="font-mono">
                    +{totals.delivery_charge.toLocaleString()} {totals.currency}
                  </span>
                </div>
              )}
              {totals.discount_amount > 0 && (
                <div className="flex justify-between px-2.5 py-1.5">
                  <span>Discount</span>
                  <span className="font-mono">
                    -{totals.discount_amount.toLocaleString()} {totals.currency}
                  </span>
                </div>
              )}
              {totals.tax_amount > 0 && (
                <div className="flex justify-between px-2.5 py-1.5">
                  <span>Tax ({totals.tax_rate}%)</span>
                  <span className="font-mono">
                    {totals.tax_amount.toLocaleString()} {totals.currency}
                  </span>
                </div>
              )}
            </div>
          )}

          <div className="border-t-2 border-[#082e49] bg-[#eef7fc] flex justify-between items-center px-3 py-2 text-sm font-bold">
            <span>GROS TOTAL ({totals.currency})</span>
            <span className="font-mono">
              {totals.total_amount.toLocaleString()} {totals.currency}
            </span>
          </div>

          {totals.deposit_amount > 0 && (
            <div className="border-t border-[#cbe2ee] flex justify-between px-3 py-1 text-[11px] text-[#0f766e]">
              <span>Refundable Security Deposit</span>
              <span className="font-mono font-semibold">
                {totals.deposit_amount.toLocaleString()} {totals.currency}
              </span>
            </div>
          )}
        </div>

        {/* Amount in Words */}
        <p className="text-center text-xs font-bold text-[#082e49]">
          {totals.amount_in_words}
        </p>

        {/* Return Date Yellow Callout */}
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span className="bg-amber-200/80 px-2.5 py-1 font-semibold text-[#082e49]">
            Return Date
          </span>
          <span className="font-bold text-[#082e49]">
            {order.return_due_date_formatted ?? order.expected_return_date}
          </span>
        </div>

        {/* NOTE 1..4 & Red Replacement Table */}
        <div className="space-y-1.5 text-xs border-t border-[#cbe2ee] pt-3">
          <p className="font-bold underline">NOTE:</p>
          <ol className="space-y-1.5 pl-4 list-decimal">
            <li>
              {terms.payment_accounts.length > 0 ? (
                <span>
                  Payment Mode:{' '}
                  {terms.payment_accounts
                    .map(
                      (acc) =>
                        `${acc.channel} on ${acc.account_number} (${acc.account_name})`
                    )
                    .join(' · ')}
                  .
                </span>
              ) : (
                <span>Payment Terms: Net {terms.payment_terms_days} days.</span>
              )}
            </li>
            <li>{terms.clauses.transport_clause}</li>
            <li>{terms.clauses.extension_clause}</li>
            <li className="font-semibold text-rose-700">{terms.clauses.loss_clause}</li>
          </ol>

          {replacement_items.length > 0 && (
            <div className="mt-2 max-w-md border border-rose-300 rounded overflow-hidden">
              <table className="w-full text-left text-xs text-rose-700">
                <tbody className="divide-y divide-rose-200">
                  {replacement_items.map((rep) => (
                    <tr key={rep.material_id}>
                      <td className="px-3 py-1 font-medium">{rep.name}</td>
                      <td className="px-3 py-1 text-right font-mono font-bold">
                        {rep.replacement_value.toLocaleString()} {totals.currency}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {terms.footer_notes && (
            <p className="text-[11px] text-[#557a90] pt-1">{terms.footer_notes}</p>
          )}
        </div>

        {/* Bilingual Owner / Tenant Sign-Off with Auto Stamp & Signatures */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 border-t-2 border-[#082e49] text-xs">
          <div className="space-y-1.5">
            <p className="font-bold uppercase text-[#082e49]">
              Scaffolds Owner / NYIRI IBIKWA UKODESHEJE
            </p>
            <p className="font-semibold">{company.company_name}</p>
            {company.authorized_signatory_name && (
              <p className="font-medium uppercase">{company.authorized_signatory_name}</p>
            )}
            {(company.authorized_signatory_phone || company.phone) && (
              <p className="font-mono font-semibold">
                {company.authorized_signatory_phone || company.phone}
              </p>
            )}

            <div className="pt-2 min-h-[74px] flex items-center gap-3 relative">
              {company.signature_url && (
                <Image
                  src={company.signature_url}
                  alt="Owner Signature"
                  width={130}
                  height={64}
                  unoptimized
                  className="max-h-16 w-auto object-contain"
                />
              )}
              {company.stamp_url && (
                <Image
                  src={company.stamp_url}
                  alt="Company Stamp"
                  width={110}
                  height={72}
                  unoptimized
                  className="max-h-18 w-auto object-contain opacity-90"
                />
              )}
              {!company.signature_url && !company.stamp_url && (
                <div className="w-52 border-b border-dashed border-[#9ec6dc] pt-8" />
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="font-bold uppercase text-[#082e49]">
              Scaffolds Tenant / UKODESHEJWE
            </p>
            <p className="font-semibold uppercase">
              {customer.contact_person || customer.name}
            </p>
            {job_site && (
              <p className="text-[#3d637a]">
                Site: {job_site.site_name}
              </p>
            )}
            {(job_site?.phone || customer.phone) && (
              <p className="font-mono font-semibold">
                Tel: {job_site?.phone || customer.phone}
              </p>
            )}

            <div className="pt-2 min-h-[74px] flex items-center">
              <div className="w-56 space-y-1 pt-8">
                <div className="border-b border-dashed border-[#9ec6dc]" />
                <p className="text-[10px] text-[#557a90]">Tenant Signature &amp; Date</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderDeliveryNote = (dn: DeliveryNoteDocument) => {
    const { company, customer, job_site, logistics, delivery_rows } = dn;

    return (
      <div className="space-y-3 text-black">
        {/* Top Row: Logo + Contact Info (Left) & Kigali Date + Doc Numbers (Right) */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            {company.logo_url ? (
              <Image
                src={company.logo_url}
                alt={company.company_name}
                width={180}
                height={64}
                unoptimized
                className="h-14 w-auto object-contain"
              />
            ) : (
              <p className="text-base font-extrabold tracking-tight text-[#082e49]">
                {company.company_name}
              </p>
            )}

            <div className="grid grid-cols-[64px_1fr] gap-y-0.5 text-[11px] leading-snug">
              <span className="font-medium text-neutral-700">E-mail:</span>
              <span className="text-[#1d4ed8] underline">
                {company.email || '—'}
              </span>

              <span className="font-medium text-neutral-700">Date:</span>
              <span className="text-[#1d4ed8] underline">
                {dn.dispatch_date_long}
              </span>

              <span className="font-medium text-neutral-700">Tel:</span>
              <span className="text-neutral-900">{company.phone || '—'}</span>
            </div>
          </div>

          <div className="text-right space-y-1">
            <p className="text-xs font-bold text-neutral-900">
              {dn.city}, {dn.dispatch_date_medium}
            </p>
            <p className="font-mono text-[11px] text-neutral-600">
              {dn.document_number} · {dn.dispatch_number} · {dn.order.order_number}
            </p>
          </div>
        </div>

        {/* Client / Destination / Project & Plot Block + Optional Ratio/Gatepass Note */}
        <div className="flex flex-wrap items-end justify-between gap-3 pt-1 text-[11px] leading-snug">
          <div className="grid grid-cols-[135px_1fr] gap-y-0.5">
            <span className="font-semibold text-neutral-800">CLIENT :</span>
            <span className="font-medium text-neutral-950">{customer.name}</span>

            <span className="font-semibold text-neutral-800">DESTINATION:</span>
            <span className="text-neutral-950">{logistics.destination || '—'}</span>

            <span className="font-semibold text-neutral-800">PROJECT AND PLOT No.:</span>
            <span className="text-neutral-950">
              {logistics.project_plot_no || job_site?.site_name || '—'}
            </span>
          </div>

          {logistics.notes && (
            <p className="text-[11px] font-bold text-neutral-900 max-w-sm text-right">
              {logistics.notes}
            </p>
          )}
        </div>

        {/* Centered Bold Underlined DELIVERY NOTE Title */}
        <div className="text-center pt-1">
          <h2 className="text-sm sm:text-base font-extrabold uppercase underline underline-offset-4 tracking-wide text-black">
            DELIVERY NOTE
          </h2>
        </div>

        {/* Client Cobalt-Blue & Bordered Equipment Balance Table */}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse border-2 border-black text-[11px]">
            <thead>
              {/* Group Super-Header Row */}
              <tr>
                <th
                  colSpan={8}
                  className="border-b border-r-2 border-black bg-white py-1"
                />
                <th
                  colSpan={2}
                  className="border-b border-r-2 border-black bg-[#cbdcf0] px-2 py-1 text-center text-[11px] font-extrabold uppercase tracking-wide text-black"
                >
                  CURRENT BALANCE
                </th>
                <th className="border-b border-black bg-white py-1" />
              </tr>

              {/* Cobalt Blue Column Headers */}
              <tr className="bg-[#1d4ed8] text-white font-bold text-center leading-tight">
                <th className="border border-black px-1.5 py-2 w-8">No.</th>
                <th className="border border-black px-2 py-2 min-w-[125px]">Product</th>
                <th className="border border-black px-2 py-2 w-[68px]">Picture</th>
                <th className="border border-black px-2 py-2 min-w-[140px]">
                  Specification (MM)
                </th>
                <th className="border border-black px-1.5 py-2 w-[68px]">
                  Quantity
                  <br />
                  (PCS)
                </th>
                <th className="border border-black px-1.5 py-2 w-[72px]">
                  Received
                  <br />
                  (Pcs)
                </th>
                <th className="border border-black px-1.5 py-2 w-[76px]">
                  GATEPASS
                  <br />
                  Quantity
                  <br />
                  (Pcs)
                </th>
                <th className="border border-black px-1.5 py-2 w-[80px]">
                  TOTAL
                  <br />
                  OWNED BY
                  <br />
                  {customer.short_name}
                </th>
                <th className="border border-black px-1.5 py-2 w-[78px]">
                  RETURNED
                  <br />
                  (Pcs)
                </th>
                <th className="border border-black px-1.5 py-2 w-[76px]">
                  REMAINING
                </th>
                <th className="border border-black px-1.5 py-2 w-[86px]">
                  THIS DELIVERY
                  <br />
                  ({dn.dispatch_short_tag})
                </th>
              </tr>
            </thead>

            <tbody>
              {delivery_rows.map((row) => {
                const receivedFill =
                  row.balance_status === 'partial'
                    ? 'bg-[#c6efce] text-[#006100]'
                    : 'bg-[#ffeb9c] text-[#9c6500]';

                return (
                  <tr key={row.material_id} className="align-middle text-center">
                    <td className="border border-black px-1.5 py-2 font-semibold">
                      {row.line_no}
                    </td>
                    <td className="border border-black px-2 py-2 font-medium leading-snug">
                      {row.name}
                    </td>
                    <td className="border border-black px-1.5 py-1.5">
                      {row.photo_url ? (
                        <Image
                          src={row.photo_url}
                          alt={row.name}
                          width={48}
                          height={48}
                          unoptimized
                          className="mx-auto h-11 w-11 object-contain"
                        />
                      ) : (
                        <span className="text-[10px] text-neutral-400">—</span>
                      )}
                    </td>
                    <td className="border border-black px-2 py-2 whitespace-pre-line leading-snug text-neutral-900">
                      {row.specifications || row.unit}
                    </td>
                    <td className="border border-black px-1.5 py-2 font-mono">
                      {row.ordered_qty}
                    </td>
                    <td className={`border border-black px-1.5 py-2 font-mono font-bold ${receivedFill}`}>
                      {row.dispatched_cumulative_qty}
                    </td>
                    <td className="border border-black px-1.5 py-2 font-mono">
                      {row.gatepass_variance_qty}
                    </td>
                    <td className="border border-black px-1.5 py-2 font-mono">
                      {row.total_owned_qty}
                    </td>
                    <td className="border border-black px-1.5 py-2 font-mono">
                      {row.returned_qty}
                    </td>
                    <td className="border border-black px-1.5 py-2 font-mono font-extrabold bg-[#d9e2f3]">
                      {row.remaining_final_qty}
                    </td>
                    <td className="border border-black px-1.5 py-2 font-mono font-extrabold bg-[#fce4d6]">
                      {row.this_dispatch_qty}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Footer Strip: Driver Details | Tenant Details | TEMPORALLY / FINAL Legend */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 pt-3 text-[11px] leading-relaxed">
          <div className="sm:col-span-4 space-y-1">
            <p>
              <span className="font-medium">DRIVER&apos;S NAME : </span>
              <span className="font-semibold uppercase">{logistics.driver_name}</span>
            </p>
            <p>
              <span className="font-medium">TEL: </span>
              <span className="font-mono">{logistics.driver_phone || '—'}</span>
            </p>
            <p>
              <span className="font-medium">PLATE NUMBER: </span>
              <span className="font-mono font-semibold uppercase">
                {logistics.vehicle_plate || '—'}
              </span>
            </p>
          </div>

          <div className="sm:col-span-4 space-y-1">
            <p className="text-neutral-700">Tenant Details ( if Available)</p>
            <p className="font-bold">
              {logistics.receiver_name || customer.contact_person || customer.name}
            </p>
            <p className="font-bold font-mono">
              TEL: {job_site?.phone || customer.phone || '—'}
            </p>
            {logistics.receiver_signature_url && (
              <div className="pt-1">
                <Image
                  src={logistics.receiver_signature_url}
                  alt="Receiver Signature"
                  width={130}
                  height={56}
                  unoptimized
                  className="h-12 w-auto object-contain"
                />
              </div>
            )}
          </div>

          <div className="sm:col-span-4 flex sm:justify-end items-start">
            <table className="border-collapse border border-black text-[10px]">
              <tbody>
                <tr>
                  <td className="w-16 h-6 border border-black bg-[#fce4d6]" />
                  <td className="border border-black px-3 py-1 font-medium uppercase">
                    TEMPORALLY
                  </td>
                </tr>
                <tr>
                  <td className="w-16 h-6 border border-black bg-[#d9e2f3]" />
                  <td className="border border-black px-3 py-1 font-medium uppercase">
                    FINAL
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* OWNER Signature & Auto-Filled Blue Stamp Block */}
        <div className="pt-3 text-[11px]">
          <p>
            <span className="font-medium">OWNER: </span>
            <span className="font-semibold uppercase">{company.company_name}</span>
          </p>

          <div className="mt-1 min-h-[76px] flex items-center gap-3">
            {company.stamp_url && (
              <Image
                src={company.stamp_url}
                alt="Company Stamp"
                width={130}
                height={76}
                unoptimized
                className="max-h-20 w-auto object-contain opacity-95"
              />
            )}
            {company.signature_url && (
              <Image
                src={company.signature_url}
                alt="Owner Signature"
                width={130}
                height={68}
                unoptimized
                className="max-h-16 w-auto object-contain"
              />
            )}
          </div>

          {company.authorized_signatory_name && (
            <p className="mt-1 font-medium text-neutral-900">
              {company.authorized_signatory_name}
            </p>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-[#041c2c]/70 p-2 sm:p-6 print:static print:inset-auto print:bg-white print:p-0 print:block"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${
          doc.document_type === 'delivery_note' ? 'max-w-6xl' : 'max-w-4xl'
        } rounded-2xl border border-[#cbe2ee] bg-white shadow-2xl max-h-[94vh] flex flex-col overflow-hidden print:max-w-none print:max-h-none print:rounded-none print:border-0 print:shadow-none print:overflow-visible`}
      >
        <div className="border-b border-[#e1f0f8] bg-[#f4fafe] px-5 py-3 flex flex-wrap items-center justify-between gap-2 print:hidden">
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-[#0a3654] px-2.5 py-1 font-mono text-xs font-semibold text-white">
              {doc.document_number}
            </span>
            <span className="text-sm font-semibold text-[#082e49]">{doc.title}</span>
            {(doc.document_type === 'packlist' || doc.document_type === 'delivery_note') && (
              <span className="rounded-full bg-[#14b8a6]/15 px-2 py-0.5 text-[11px] font-semibold text-[#0f766e]">
                Price-Free
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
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

        <div className="flex-1 overflow-y-auto p-6 sm:p-8 print:overflow-visible print:p-0">
          {doc.document_type === 'packlist'
            ? renderPacklist(doc)
            : doc.document_type === 'delivery_note'
              ? renderDeliveryNote(doc)
              : renderClientAgreement(doc)}
        </div>
      </div>
    </div>
  );
}
