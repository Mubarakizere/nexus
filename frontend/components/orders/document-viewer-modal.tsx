'use client';

import Image from 'next/image';
import { FormEvent, useState } from 'react';
import { useAuth } from '@/components/auth-provider';
import { useToast } from '@/components/toast-provider';
import { API_BASE_URL, ApiError, apiRequest, getStoredToken } from '@/lib/api';
import type {
  ClosingReportDocument,
  DeliveryNoteDocument,
  FinalInvoiceDocument,
  PacklistDocument,
  PaymentReceiptDocument,
  ProformaDocument,
  WhatsappShareResponse,
} from '@/lib/types';

type ActiveDocument =
  | ProformaDocument
  | PacklistDocument
  | DeliveryNoteDocument
  | ClosingReportDocument
  | FinalInvoiceDocument
  | PaymentReceiptDocument;
type SharePanelMode = 'email' | 'whatsapp' | null;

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
  const { companySettings } = useAuth();
  const toast = useToast();
  const [doc, setDoc] = useState<ActiveDocument>(initialDoc);
  const [issuing, setIssuing] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const [sharePanel, setSharePanel] = useState<SharePanelMode>(null);
  const [emailTo, setEmailTo] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [sendingEmail, setSendingEmail] = useState(false);

  const [waPhone, setWaPhone] = useState('');
  const [waMessage, setWaMessage] = useState('');
  const [waIncludePdfLink, setWaIncludePdfLink] = useState(true);
  const [waPrepared, setWaPrepared] = useState<WhatsappShareResponse | null>(null);
  const [waBusy, setWaBusy] = useState(false);

  const waMode = companySettings?.whatsapp_config?.mode ?? 'wa_link';
  const canSendWaApi = waMode === 'cloud_api' || waMode === 'webhook';

  const getApiDocBasePath = (targetDoc: ActiveDocument): string => {
    if (targetDoc.document_type === 'proforma') {
      return `/rental-orders/${targetDoc.order.id}/documents/proforma`;
    }
    if (targetDoc.document_type === 'packlist') {
      return `/rental-orders/${targetDoc.order.id}/documents/packlist`;
    }
    if (targetDoc.document_type === 'closing_report') {
      return `/rental-orders/${targetDoc.order.id}/documents/closing-report`;
    }
    if (targetDoc.document_type === 'final_invoice') {
      return `/invoices/${targetDoc.invoice_id}/document`;
    }
    if (targetDoc.document_type === 'payment_receipt') {
      return `/payments/${targetDoc.payment_id}/receipt`;
    }
    return `/dispatches/${targetDoc.dispatch_id ?? targetDoc.order.id}/delivery-note`;
  };

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    try {
      const token = getStoredToken();
      const response = await fetch(`${API_BASE_URL}${getApiDocBasePath(doc)}/pdf`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!response.ok) {
        throw new Error(`Download failed (${response.status}).`);
      }
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const anchor = window.document.createElement('a');
      anchor.href = url;
      const safeNum =
        doc.document_number !== 'PREVIEW'
          ? doc.document_number
          : `${doc.order.order_number}-${doc.document_type}`;
      anchor.download = `${safeNum}.pdf`;
      window.document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.URL.revokeObjectURL(url);
      toast.success(`Downloaded ${safeNum}.pdf`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to download PDF.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const openEmailPanel = () => {
    if (sharePanel === 'email') {
      setSharePanel(null);
      return;
    }
    setEmailTo(doc.customer.email ?? '');
    setEmailSubject(
      `${doc.title} (${doc.document_number}) — ${doc.company.company_name}`
    );
    setEmailBody('');
    setSharePanel('email');
  };

  const handleSendEmail = async (e: FormEvent) => {
    e.preventDefault();
    if (!emailTo.trim()) return;
    setSendingEmail(true);
    try {
      const res = await apiRequest<{ message: string }>(
        `${getApiDocBasePath(doc)}/email`,
        {
          method: 'POST',
          body: {
            recipient_email: emailTo.trim(),
            subject: emailSubject.trim() || null,
            message: emailBody.trim() || null,
          },
        }
      );
      toast.success(res.message);
      setSharePanel(null);
    } catch (err: unknown) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to send email.');
    } finally {
      setSendingEmail(false);
    }
  };

  const prepareWhatsapp = async (
    targetPhone: string,
    includeLink: boolean,
    customMsg = ''
  ) => {
    setWaBusy(true);
    try {
      const res = await apiRequest<WhatsappShareResponse>(
        `${getApiDocBasePath(doc)}/whatsapp`,
        {
          method: 'POST',
          body: {
            phone: targetPhone || null,
            message: customMsg || null,
            include_pdf_link: includeLink,
            send_via_api: false,
          },
        }
      );
      setWaPrepared(res);
      setWaMessage(res.formatted_message);
      if (res.normalized_phone && !targetPhone) {
        setWaPhone(res.normalized_phone);
      }
      return res;
    } catch (err: unknown) {
      toast.error(
        err instanceof ApiError ? err.message : 'Unable to prepare WhatsApp share.'
      );
      return null;
    } finally {
      setWaBusy(false);
    }
  };

  const openWhatsappPanel = () => {
    if (sharePanel === 'whatsapp') {
      setSharePanel(null);
      return;
    }
    const sitePhone = 'job_site' in doc ? doc.job_site?.phone : null;
    const defaultPhone = sitePhone || doc.customer.phone || '';
    setWaPhone(defaultPhone);
    setWaIncludePdfLink(true);
    setSharePanel('whatsapp');
    void prepareWhatsapp(defaultPhone, true, '');
  };

  const handleOpenWaChat = async () => {
    const res = await prepareWhatsapp(waPhone, waIncludePdfLink, waMessage);
    if (res?.whatsapp_url) {
      window.open(res.whatsapp_url, '_blank', 'noopener,noreferrer');
      toast.info('Opened WhatsApp share window.');
    }
  };

  const handleSendWaApi = async () => {
    setWaBusy(true);
    try {
      const res = await apiRequest<WhatsappShareResponse>(
        `${getApiDocBasePath(doc)}/whatsapp`,
        {
          method: 'POST',
          body: {
            phone: waPhone || null,
            message: waMessage || null,
            include_pdf_link: waIncludePdfLink,
            send_via_api: true,
          },
        }
      );
      setWaPrepared(res);
      toast.success(res.message);
      setSharePanel(null);
    } catch (err: unknown) {
      toast.error(
        err instanceof ApiError ? err.message : 'WhatsApp API delivery failed.'
      );
    } finally {
      setWaBusy(false);
    }
  };

  const handleCopyWaMessage = async () => {
    if (!waMessage.trim()) return;
    try {
      await navigator.clipboard.writeText(waMessage);
      toast.success('WhatsApp message copied.');
    } catch {
      toast.error('Clipboard copy blocked by browser.');
    }
  };

  const handleIssueOfficial = async () => {
    if (
      doc.document_type === 'delivery_note' ||
      doc.document_type === 'closing_report' ||
      doc.document_type === 'final_invoice' ||
      doc.document_type === 'payment_receipt'
    ) {
      return;
    }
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
      <div className="space-y-4 text-black">
        {/* Top Header mirroring Invoice / Rental Summary Agreement template */}
        <div className="space-y-2 border-b-2 border-black pb-2.5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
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
                <p className="text-base font-extrabold uppercase tracking-tight text-[#082e49]">
                  {company.company_name}
                </p>
              )}
              {(company.phone || company.authorized_signatory_phone) && (
                <p className="text-xs font-medium text-neutral-900">
                  Tel: {company.phone || company.authorized_signatory_phone}
                </p>
              )}
              {company.email && (
                <p className="text-xs font-semibold text-neutral-900">
                  email: <span className="font-bold">{company.email}</span>
                </p>
              )}
            </div>

            <div className="text-right space-y-1">
              <p className="text-xs font-bold text-neutral-900">
                {agreementDoc.city ?? 'Kigali'},&nbsp;&nbsp;&nbsp;
                {agreementDoc.issued_date_medium ?? agreementDoc.issued_date_formatted}
              </p>
              <p className="font-mono text-[11px] font-semibold text-[#0a3654]">
                {agreementDoc.document_number} · {order.order_number}
              </p>
            </div>
          </div>
        </div>

        {/* Centered Client Title + Left Subtitle */}
        <div className="space-y-2">
          <h2 className="text-center text-sm sm:text-base font-extrabold uppercase underline underline-offset-4 tracking-wide text-black">
            SCAFFOLDS RENTAL SERVICE SUMMARY AGREEMENTS
          </h2>
          <p className="text-xs font-semibold uppercase text-neutral-900">
            {order.is_extension
              ? `RENTAL SERVICE FEES - EXTENSION${
                  order.parent_order_number ? ` (REF: ${order.parent_order_number})` : ''
                }`
              : 'RENTAL SERVICE FEES'}
          </p>
        </div>

        {/* TIME ESTIMATION Box */}
        <div className="border-2 border-black text-xs">
          <div className="border-b border-black px-3 py-1 text-center font-extrabold uppercase">
            TIME ESTIMATION
          </div>
          <div className="grid grid-cols-5 border-b border-black divide-x divide-black">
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
          <div className="flex items-center justify-between bg-white font-bold">
            <span className="px-2.5 py-1.5 uppercase">TOTAL ESTIMATED TIME</span>
            <span className="bg-[#f1f5f9] border-l border-black px-4 py-1.5 font-mono font-extrabold">
              {order.duration_days}&nbsp;&nbsp;&nbsp;DAYS
            </span>
          </div>
        </div>

        {/* Rental Fee Breakdown */}
        <div className="border-2 border-black text-xs">
          <div className="border-b border-black px-3 py-1 text-center font-extrabold uppercase">
            RENTAL SERVICE FEE
          </div>

          {agreement.daily_items.length > 0 && (
            <>
              <table className="w-full table-fixed text-left border-collapse">
                <thead className="border-b border-black text-[11px] font-bold">
                  <tr className="border-b border-black">
                    <th
                      rowSpan={2}
                      className="w-[44%] px-2.5 py-1.5 text-center uppercase border-r border-black"
                    >
                      ITEM DESCRIPTION
                    </th>
                    <th className="w-[14%] px-2 py-1 uppercase border-r border-black">
                      QUANTITY
                    </th>
                    <th className="w-[16%] px-2 py-1 uppercase border-r border-black">
                      U.PRICE
                    </th>
                    <th className="w-[10%] px-2 py-1 border-r border-black">Duration</th>
                    <th className="w-[16%] px-2.5 py-1 uppercase text-right">TOTAL PRICE</th>
                  </tr>
                  <tr className="text-[11px] font-normal">
                    <th className="px-2 py-1 border-r border-black">{agreement.daily_items[0]?.unit ?? 'Pcs'}</th>
                    <th className="px-2 py-1 border-r border-black">
                      ({totals.currency} / Unit / Day)
                    </th>
                    <th className="px-2 py-1 border-r border-black">Days</th>
                    <th className="px-2.5 py-1 text-right">{totals.currency} / Day</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black">
                  {agreement.daily_items.map((item) => (
                    <tr key={item.id}>
                      <td className="px-2.5 py-2 border-r border-black">
                        <p className="font-semibold uppercase">{item.name}</p>
                        {item.specifications && (
                          <p className="text-[11px] text-neutral-700">
                            {item.specifications}
                          </p>
                        )}
                      </td>
                      <td className="px-2 py-2 text-center font-mono border-r border-black">
                        {item.quantity}
                      </td>
                      <td className="px-2 py-2 text-center font-mono border-r border-black">
                        {item.unit_rate.toLocaleString()}
                      </td>
                      <td className="px-2 py-2 text-center font-mono border-r border-black">
                        1
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono font-bold">
                        {(item.daily_line_total ?? 0).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="border-t border-black divide-y divide-black">
                <div className="flex justify-between items-center">
                  <span className="px-2.5 py-1.5">
                    TOTAL PRICE PER DAY ({totals.currency}/Day)
                  </span>
                  <span className="w-32 border-l border-black px-2.5 py-1.5 text-right font-mono font-semibold">
                    {agreement.daily_rate_total.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="px-2.5 py-1.5">TOTAL Duration (DAYS)</span>
                  <span className="w-32 border-l border-black bg-[#f1f5f9] px-2.5 py-1.5 text-right font-mono font-semibold">
                    {order.duration_days}
                  </span>
                </div>
                <div className="h-3 border-b-2 border-black bg-white" />
                <div className="flex justify-between items-center font-bold">
                  <span className="px-2.5 py-1.5">
                    TOTAL RENTAL PRICE ({totals.currency})
                  </span>
                  <span className="w-32 border-l border-black bg-[#f1f5f9] px-2.5 py-1.5 text-right font-mono font-extrabold">
                    {agreement.daily_rental_total.toLocaleString()}
                  </span>
                </div>
              </div>
            </>
          )}

          {agreement.other_items.length > 0 && (
            <table className="w-full table-fixed text-left border-t-2 border-black">
              <thead className="border-b border-black bg-[#f8fafc] text-[11px] font-bold uppercase">
                <tr>
                  <th className="w-[44%] px-2.5 py-1.5 border-r border-black">
                    SET / PERIOD ITEM DESCRIPTION
                  </th>
                  <th className="w-[18%] px-2 py-1.5 text-center border-r border-black">
                    QUANTITY
                  </th>
                  <th className="w-[22%] px-2 py-1.5 text-center border-r border-black">
                    U.PRICE ({totals.currency})
                  </th>
                  <th className="w-[16%] px-2.5 py-1.5 text-right">
                    TOTAL ({totals.currency})
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black">
                {agreement.other_items.map((item) => (
                  <tr key={item.id}>
                    <td className="px-2.5 py-2 border-r border-black">
                      <p className="font-semibold uppercase">{item.name}</p>
                      <p className="text-[11px] text-neutral-700">
                        {item.rate_period_label}
                        {item.specifications ? ` · ${item.specifications}` : ''}
                      </p>
                    </td>
                    <td className="px-2 py-2 text-center font-mono border-r border-black">
                      {item.quantity} {item.unit}
                    </td>
                    <td className="px-2 py-2 text-center font-mono border-r border-black">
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
            <div className="border-t border-black divide-y divide-black text-xs">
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

          {(agreement.other_items.length > 0 ||
            agreement.daily_items.length === 0 ||
            totals.delivery_charge > 0 ||
            totals.discount_amount > 0 ||
            totals.tax_amount > 0) && (
            <div className="border-t-2 border-black bg-[#f1f5f9] flex justify-between items-center px-3 py-2 text-sm font-bold">
              <span>GROS TOTAL ({totals.currency})</span>
              <span className="font-mono">
                {totals.total_amount.toLocaleString()} {totals.currency}
              </span>
            </div>
          )}

          {totals.deposit_amount > 0 && (
            <div className="border-t border-black flex justify-between px-3 py-1 text-[11px] text-[#0f766e]">
              <span>Refundable Security Deposit</span>
              <span className="font-mono font-semibold">
                {totals.deposit_amount.toLocaleString()} {totals.currency}
              </span>
            </div>
          )}
        </div>

        {/* Amount in Words */}
        <p className="text-center text-xs font-extrabold text-black">
          {totals.amount_in_words}
        </p>

        {/* Return Date / Next Pay Yellow Callout */}
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <span className="bg-amber-200/80 px-2.5 py-0.5 font-medium text-neutral-900">
            Return Date/ Next Pay
          </span>
          <span className="font-extrabold text-black">
            {order.return_due_date_formatted ?? order.expected_return_date}
          </span>
        </div>

        {/* NOTE 1..4 & 2-Column Red Replacement List */}
        <div className="space-y-1.5 text-xs pt-1">
          <p className="font-extrabold text-black">NOTE:</p>
          <ol className="space-y-1.5 pl-4 list-decimal">
            <li>
              {terms.payment_accounts.length > 0 ? (
                <div className="space-y-0.5">
                  <p>
                    Payment Mode, to{' '}
                    <span className="font-bold uppercase">
                      {terms.payment_accounts[0].channel}
                    </span>{' '}
                    on Number{' '}
                    <span className="font-bold font-mono">
                      {terms.payment_accounts[0].account_number}
                    </span>
                    , Names:{' '}
                    <span className="font-bold uppercase">
                      {terms.payment_accounts[0].account_name}
                    </span>
                  </p>
                  {terms.payment_accounts.slice(1).map((acc, idx) => (
                    <p key={acc.id || idx} className="pl-3">
                      Account:{' '}
                      <span className="font-bold font-mono">{acc.account_number}</span>
                      &nbsp;&nbsp;{acc.account_name}&nbsp;&nbsp;
                      <span className="font-bold uppercase">{acc.channel}</span>
                    </p>
                  ))}
                </div>
              ) : (
                <span>Payment Terms: Net {terms.payment_terms_days} days.</span>
              )}
            </li>
            <li className="font-semibold">{terms.clauses.transport_clause}</li>
            <li className="font-semibold">{terms.clauses.extension_clause}</li>
            <li className="font-bold text-rose-600">{terms.clauses.loss_clause}</li>
          </ol>

          {replacement_items.length > 0 && (
            <div className="mt-2 pl-4 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1 text-xs text-rose-600">
              {replacement_items.map((rep) => (
                <div key={rep.material_id} className="flex items-center justify-between gap-4">
                  <span className="font-bold">{rep.name}</span>
                  <span className="font-mono font-bold whitespace-nowrap">
                    {rep.replacement_value.toLocaleString()} {totals.currency}
                  </span>
                </div>
              ))}
            </div>
          )}

          {terms.footer_notes && (
            <p className="text-[11px] text-neutral-600 pt-1">{terms.footer_notes}</p>
          )}
        </div>

        {/* Bilingual Owner / Tenant Sign-Off with Auto Stamp & Signature */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 text-xs">
          <div className="space-y-1 relative">
            <p className="text-neutral-900">Scaffolds Owner / NYIRI IBIKWA UKODESHEJE</p>
            <p className="font-medium text-neutral-900">{company.company_name}</p>
            {company.authorized_signatory_name && (
              <p className="uppercase text-neutral-900">{company.authorized_signatory_name}</p>
            )}
            {(company.authorized_signatory_phone || company.phone) && (
              <p className="font-mono font-extrabold text-black">
                {company.authorized_signatory_phone || company.phone}
              </p>
            )}

            {(company.signature_url || company.stamp_url) && (
              <div className="pt-1 flex items-center gap-2">
                {company.signature_url && (
                  <Image
                    src={company.signature_url}
                    alt="Owner Signature"
                    width={140}
                    height={68}
                    unoptimized
                    className="max-h-16 w-auto object-contain"
                  />
                )}
                {company.stamp_url && (
                  <Image
                    src={company.stamp_url}
                    alt="Company Stamp"
                    width={160}
                    height={90}
                    unoptimized
                    className="max-h-24 w-auto object-contain opacity-95"
                  />
                )}
              </div>
            )}
          </div>

          <div className="space-y-1">
            <p className="text-neutral-900">Scaffolds Tenant / UKODESHEJWE</p>
            <p className="font-medium text-black">
              {customer.contact_person || customer.name}
            </p>
            {job_site && (
              <p className="text-neutral-700 text-[11px]">{job_site.site_name}</p>
            )}
            {(job_site?.phone || customer.phone) && (
              <p className="font-mono font-extrabold text-black">
                Tel:&nbsp;&nbsp;{job_site?.phone || customer.phone}
              </p>
            )}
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

  const renderClosingReport = (report: ClosingReportDocument) => {
    const { company, order, customer, job_site, items, inspections, supplier_obligations, summary } =
      report;

    return (
      <div className="space-y-5 text-[#082e49]">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[#0a3654] pb-4">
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
              <p className="text-lg font-bold tracking-tight text-[#082e49]">
                {company.company_name}
              </p>
              <p className="text-xs text-[#557a90]">
                {[company.address, company.phone, company.email].filter(Boolean).join(' · ')}
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs font-mono uppercase tracking-wider text-[#0d9488]">
              Return &amp; Closing Report
            </p>
            <p className="text-lg font-mono font-bold text-[#0a3654]">
              {report.document_number}
            </p>
            <p className="text-xs text-[#557a90]">
              Order: <span className="font-mono font-semibold">{order.order_number}</span> ·{' '}
              {order.status_label}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-[#cbe2ee] bg-[#f4fafe] p-4 text-xs print:bg-slate-50">
          <div>
            <p className="font-mono uppercase text-[10px] text-[#557a90]">Customer</p>
            <p className="font-semibold text-sm text-[#082e49]">{customer.name}</p>
            {customer.contact_person && <p>Attn: {customer.contact_person}</p>}
            {customer.phone && <p>Tel: {customer.phone}</p>}
          </div>
          <div>
            <p className="font-mono uppercase text-[10px] text-[#557a90]">Site &amp; Rental Dates</p>
            {job_site && <p className="font-semibold text-sm text-[#082e49]">{job_site.site_name}</p>}
            <p>{order.start_date} → {order.expected_return_date}</p>
            <p className="text-[#557a90]">Generated: {report.issued_date_formatted}</p>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[#cbe2ee]">
          <table className="w-full min-w-[640px] text-left text-xs">
            <thead className="border-b border-[#cbe2ee] bg-[#f4fafe] font-mono uppercase text-[#557a90]">
              <tr>
                <th className="px-3 py-2.5">Material</th>
                <th className="px-2 py-2.5 text-right">Sent</th>
                <th className="px-2 py-2.5 text-right text-emerald-700">Good</th>
                <th className="px-2 py-2.5 text-right text-amber-700">Damaged</th>
                <th className="px-2 py-2.5 text-right text-sky-700">Repair</th>
                <th className="px-2 py-2.5 text-right text-rose-700">Lost</th>
                <th className="px-3 py-2.5 text-right">Still Out</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e1f0f8]">
              {items.map((row) => (
                <tr key={row.material_id}>
                  <td className="px-3 py-2">
                    <p className="font-semibold">{row.name}</p>
                    <p className="font-mono text-[11px] text-[#557a90]">{row.code}</p>
                  </td>
                  <td className="px-2 py-2 text-right font-mono">{row.dispatched_qty}</td>
                  <td className="px-2 py-2 text-right font-mono text-emerald-700">{row.returned_good_qty}</td>
                  <td className="px-2 py-2 text-right font-mono text-amber-700">{row.damaged_qty}</td>
                  <td className="px-2 py-2 text-right font-mono text-sky-700">{row.under_repair_qty}</td>
                  <td className="px-2 py-2 text-right font-mono text-rose-700">{row.lost_qty}</td>
                  <td className="px-3 py-2 text-right font-mono font-bold">{row.remaining_out_qty}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-[#0a3654] bg-[#eef7fc] font-mono font-bold">
                <td className="px-3 py-2">TOTALS</td>
                <td className="px-2 py-2 text-right">{summary.total_dispatched}</td>
                <td className="px-2 py-2 text-right text-emerald-700">{summary.total_good}</td>
                <td className="px-2 py-2 text-right text-amber-700">{summary.total_damaged}</td>
                <td className="px-2 py-2 text-right text-sky-700">{summary.total_under_repair}</td>
                <td className="px-2 py-2 text-right text-rose-700">{summary.total_lost}</td>
                <td className="px-3 py-2 text-right">{summary.total_remaining_out}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        {inspections.length > 0 && (
          <div className="space-y-1.5 text-xs">
            <p className="font-mono uppercase text-[11px] font-semibold text-[#557a90]">
              Recorded Return Inspections
            </p>
            <div className="rounded-xl border border-[#cbe2ee] overflow-hidden">
              <table className="w-full text-left">
                <thead className="border-b border-[#cbe2ee] bg-[#f4fafe] text-[11px] font-mono text-[#557a90]">
                  <tr>
                    <th className="px-3 py-2">Return #</th>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Inspector</th>
                    <th className="px-3 py-2 text-right">Units</th>
                    <th className="px-3 py-2">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e1f0f8]">
                  {inspections.map((insp) => (
                    <tr key={insp.id}>
                      <td className="px-3 py-2 font-mono font-semibold">{insp.return_number}</td>
                      <td className="px-3 py-2 font-mono">{insp.return_date}</td>
                      <td className="px-3 py-2">{insp.inspector_name ?? '—'}</td>
                      <td className="px-3 py-2 text-right font-mono">{insp.total_units}</td>
                      <td className="px-3 py-2 text-[#557a90]">{insp.notes || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {supplier_obligations.length > 0 && (
          <div className="space-y-1.5 text-xs">
            <p className="font-mono uppercase text-[11px] font-semibold text-[#557a90]">
              Supplier Return Tracking
            </p>
            <div className="rounded-xl border border-[#cbe2ee] overflow-hidden">
              <table className="w-full text-left">
                <thead className="border-b border-[#cbe2ee] bg-[#f4fafe] text-[11px] font-mono text-[#557a90]">
                  <tr>
                    <th className="px-3 py-2">Supplier &amp; Material</th>
                    <th className="px-3 py-2 text-right">Dispatched</th>
                    <th className="px-3 py-2 text-right">Returned to Supplier</th>
                    <th className="px-3 py-2">Due Date</th>
                    <th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e1f0f8]">
                  {supplier_obligations.map((sup) => (
                    <tr key={sup.allocation_id}>
                      <td className="px-3 py-2 font-medium">
                        {sup.supplier_name} · {sup.material_name}
                      </td>
                      <td className="px-3 py-2 text-right font-mono">{sup.dispatched_qty}</td>
                      <td className="px-3 py-2 text-right font-mono">
                        {sup.supplier_returned_qty}
                      </td>
                      <td className="px-3 py-2 font-mono">{sup.supplier_return_due_date ?? '—'}</td>
                      <td className="px-3 py-2">{sup.supplier_status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {(summary.total_repair_fee > 0 || summary.total_replacement_fee > 0) && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 flex flex-wrap justify-between gap-3 text-xs text-rose-900">
            <span>
              Suggested Damage / Repair Fees:{' '}
              <strong className="font-mono">
                {summary.total_repair_fee.toLocaleString()} {summary.currency}
              </strong>
            </span>
            <span>
              Suggested Lost Replacement Fees:{' '}
              <strong className="font-mono">
                {summary.total_replacement_fee.toLocaleString()} {summary.currency}
              </strong>
            </span>
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-6 pt-3 border-t border-[#cbe2ee] text-xs">
          <div>
            <p className="font-semibold">{company.company_name}</p>
            <div className="mt-2 flex items-center gap-3 min-h-[56px]">
              {company.signature_url && (
                <Image
                  src={company.signature_url}
                  alt="Signature"
                  width={120}
                  height={56}
                  unoptimized
                  className="max-h-14 w-auto object-contain"
                />
              )}
              {company.stamp_url && (
                <Image
                  src={company.stamp_url}
                  alt="Stamp"
                  width={110}
                  height={64}
                  unoptimized
                  className="max-h-16 w-auto object-contain"
                />
              )}
            </div>
          </div>
          <div>
            <p className="font-semibold">Customer / Site Acknowledgment</p>
            <div className="mt-8 w-56 border-b border-dashed border-[#9ec6dc]" />
            <p className="mt-1 text-[10px] text-[#557a90]">Name, Signature &amp; Date</p>
          </div>
        </div>
      </div>
    );
  };

  const renderFinalInvoice = (inv: FinalInvoiceDocument) => {
    const company = inv.company;
    const statusClass =
      inv.status === 'paid'
        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
        : inv.status === 'overdue'
          ? 'bg-rose-50 text-rose-700 border-rose-200'
          : inv.status === 'partial'
            ? 'bg-amber-50 text-amber-800 border-amber-200'
            : 'bg-[#eef7fc] text-[#0a3654] border-[#cbe2ee]';

    return (
      <div className="space-y-5 text-[#082e49]">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[#0a3654] pb-4">
          <div className="flex items-start gap-3">
            {company.logo_url && (
              <Image
                src={company.logo_url}
                alt={company.company_name}
                width={64}
                height={56}
                unoptimized
                className="h-12 w-auto object-contain"
              />
            )}
            <div>
              <p className="text-lg font-bold tracking-tight">{company.company_name}</p>
              <p className="text-xs text-[#557a90]">
                {[company.address, company.phone, company.email].filter(Boolean).join(' · ')}
              </p>
              {company.tax_id && (
                <p className="text-[11px] font-mono text-[#557a90]">TIN: {company.tax_id}</p>
              )}
            </div>
          </div>
          <div className="text-right space-y-1">
            <p className="text-xs font-mono uppercase tracking-wider text-[#0d9488]">
              Final Rental Invoice
            </p>
            <p className="text-lg font-mono font-bold text-[#0a3654]">{inv.document_number}</p>
            <div className="flex items-center justify-end gap-2">
              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusClass}`}>
                {inv.status_label}
              </span>
              <span className="text-xs text-[#557a90]">{inv.issue_date_medium}</span>
            </div>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-3 rounded-xl border border-[#cbe2ee] bg-[#f4fafe] p-3.5 text-xs">
          <div className="space-y-0.5">
            <p className="font-mono text-[10px] uppercase text-[#557a90]">Bill To Client</p>
            <p className="font-semibold">{inv.customer.name}</p>
            {inv.customer.contact_person && (
              <p className="text-[#3d637a]">Attn: {inv.customer.contact_person}</p>
            )}
            {inv.customer.phone && <p className="text-[#3d637a]">Tel: {inv.customer.phone}</p>}
            {inv.customer.billing_address && (
              <p className="text-[#557a90]">{inv.customer.billing_address}</p>
            )}
          </div>
          <div className="space-y-0.5">
            <p className="font-mono text-[10px] uppercase text-[#557a90]">Order &amp; Settlement</p>
            <p className="font-semibold">
              Order: <span className="font-mono">{inv.order.order_number}</span>
            </p>
            {inv.job_site && (
              <p className="text-[#3d637a]">Site: {inv.job_site.site_name}</p>
            )}
            <p className="text-[#3d637a]">
              Period: {inv.order.start_date} → {inv.order.expected_return_date} (
              {inv.order.duration_days}d)
            </p>
            {inv.due_date_formatted && (
              <p className="text-[#3d637a]">Due Date: {inv.due_date_formatted}</p>
            )}
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[#cbe2ee]">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#0a3654] text-white">
              <tr>
                <th className="px-3 py-2">#</th>
                <th className="px-3 py-2">Charge Description</th>
                <th className="px-3 py-2 text-right">Qty</th>
                <th className="px-3 py-2 text-right">Unit Price</th>
                <th className="px-3 py-2 text-right">Days</th>
                <th className="px-3 py-2 text-right">Line Total ({inv.totals.currency})</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e1f0f8]">
              {inv.invoice_items.map((item, idx) => (
                <tr key={item.id}>
                  <td className="px-3 py-2 font-mono">{idx + 1}</td>
                  <td className="px-3 py-2 font-medium">{item.description}</td>
                  <td className="px-3 py-2 text-right font-mono">{item.quantity}</td>
                  <td className="px-3 py-2 text-right font-mono">
                    {item.unit_price.toLocaleString()}
                  </td>
                  <td className="px-3 py-2 text-right font-mono">{item.duration_days}</td>
                  <td className="px-3 py-2 text-right font-mono font-semibold">
                    {item.line_total.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="grid sm:grid-cols-2 gap-4 items-start">
          <div className="space-y-2 rounded-xl border border-[#cbe2ee] bg-[#f4fafe] p-3.5 text-xs">
            <p className="font-mono text-[10px] uppercase text-[#557a90]">
              Total In Words &amp; Terms
            </p>
            <p className="font-medium capitalize text-[#082e49]">{inv.totals.amount_in_words}</p>
            <p className="text-[11px] text-[#3d637a]">
              Balance in words: <span className="capitalize">{inv.totals.balance_in_words}</span>
            </p>
            {inv.terms.payment_lines && inv.terms.payment_lines.length > 0 && (
              <div className="border-t border-[#cbe2ee] pt-2 space-y-1 text-[11px] text-[#3d637a]">
                <p className="font-semibold text-[#082e49]">Payment Accounts</p>
                {inv.terms.payment_lines.map((line, i) => (
                  <p key={i}>{line}</p>
                ))}
              </div>
            )}
            {inv.notes && (
              <p className="border-t border-[#cbe2ee] pt-2 text-[11px] text-[#557a90]">
                Note: {inv.notes}
              </p>
            )}
          </div>

          <div className="rounded-xl border border-[#cbe2ee] bg-white p-3.5 text-xs space-y-1.5">
            <div className="flex justify-between">
              <span className="text-[#557a90]">Rental Subtotal</span>
              <span className="font-mono">{inv.totals.subtotal.toLocaleString()} {inv.totals.currency}</span>
            </div>
            {inv.totals.late_fee > 0 && (
              <div className="flex justify-between">
                <span className="text-[#557a90]">Late / Extension Fee</span>
                <span className="font-mono">{inv.totals.late_fee.toLocaleString()} {inv.totals.currency}</span>
              </div>
            )}
            {inv.totals.delivery_charge > 0 && (
              <div className="flex justify-between">
                <span className="text-[#557a90]">Delivery Charge</span>
                <span className="font-mono">{inv.totals.delivery_charge.toLocaleString()} {inv.totals.currency}</span>
              </div>
            )}
            {inv.totals.repair_fee > 0 && (
              <div className="flex justify-between text-amber-800">
                <span>Damage Repair Fee</span>
                <span className="font-mono">{inv.totals.repair_fee.toLocaleString()} {inv.totals.currency}</span>
              </div>
            )}
            {inv.totals.replacement_fee > 0 && (
              <div className="flex justify-between text-rose-700">
                <span>Lost Replacement Fee</span>
                <span className="font-mono">{inv.totals.replacement_fee.toLocaleString()} {inv.totals.currency}</span>
              </div>
            )}
            {inv.totals.discount_amount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Discount</span>
                <span className="font-mono">-{inv.totals.discount_amount.toLocaleString()} {inv.totals.currency}</span>
              </div>
            )}
            {inv.totals.tax_amount > 0 && (
              <div className="flex justify-between">
                <span className="text-[#557a90]">VAT / Tax ({inv.totals.tax_rate}%)</span>
                <span className="font-mono">{inv.totals.tax_amount.toLocaleString()} {inv.totals.currency}</span>
              </div>
            )}
            {inv.totals.deposit_applied > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Less Security Deposit</span>
                <span className="font-mono">-{inv.totals.deposit_applied.toLocaleString()} {inv.totals.currency}</span>
              </div>
            )}
            <div className="border-t border-[#cbe2ee] pt-2 flex justify-between font-bold text-sm">
              <span>Net Invoice Total</span>
              <span className="font-mono">{inv.totals.total_amount.toLocaleString()} {inv.totals.currency}</span>
            </div>
            <div className="flex justify-between text-emerald-700">
              <span>Total Paid</span>
              <span className="font-mono">-{inv.totals.paid_amount.toLocaleString()} {inv.totals.currency}</span>
            </div>
            <div className="border-t-2 border-[#0a3654] pt-2 flex justify-between font-bold text-sm text-[#0a3654]">
              <span>BALANCE DUE</span>
              <span className="font-mono">{inv.totals.balance_due.toLocaleString()} {inv.totals.currency}</span>
            </div>
          </div>
        </div>

        {inv.payments.length > 0 && (
          <div className="space-y-1.5">
            <h4 className="font-mono text-[10px] uppercase tracking-wider text-[#557a90]">
              Recorded Payments
            </h4>
            <div className="overflow-x-auto rounded-xl border border-[#cbe2ee]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#eef7fc] text-[#082e49]">
                  <tr>
                    <th className="px-3 py-1.5">Receipt #</th>
                    <th className="px-3 py-1.5">Date</th>
                    <th className="px-3 py-1.5">Method</th>
                    <th className="px-3 py-1.5">Reference</th>
                    <th className="px-3 py-1.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e1f0f8]">
                  {inv.payments.map((pay) => (
                    <tr key={pay.id}>
                      <td className="px-3 py-1.5 font-mono font-semibold text-[#0a3654]">
                        {pay.receipt_number}
                      </td>
                      <td className="px-3 py-1.5 font-mono">{pay.payment_date ?? '—'}</td>
                      <td className="px-3 py-1.5">{pay.payment_method_label}</td>
                      <td className="px-3 py-1.5 font-mono">{pay.reference_no ?? '—'}</td>
                      <td className="px-3 py-1.5 text-right font-mono font-semibold text-emerald-700">
                        {pay.amount.toLocaleString()} {inv.totals.currency}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-6 pt-3 border-t border-[#cbe2ee] text-xs">
          <div>
            <p className="font-semibold">{company.company_name}</p>
            <div className="mt-2 flex items-center gap-3 min-h-[56px]">
              {company.signature_url && (
                <Image
                  src={company.signature_url}
                  alt="Signature"
                  width={120}
                  height={56}
                  unoptimized
                  className="max-h-14 w-auto object-contain"
                />
              )}
              {company.stamp_url && (
                <Image
                  src={company.stamp_url}
                  alt="Stamp"
                  width={110}
                  height={64}
                  unoptimized
                  className="max-h-16 w-auto object-contain"
                />
              )}
            </div>
          </div>
          <div>
            <p className="font-semibold">Client Acknowledgment</p>
            <div className="mt-8 w-56 border-b border-dashed border-[#9ec6dc]" />
            <p className="mt-1 text-[10px] text-[#557a90]">Name, Signature &amp; Date</p>
          </div>
        </div>
      </div>
    );
  };

  const renderPaymentReceipt = (rec: PaymentReceiptDocument) => {
    const company = rec.company;

    return (
      <div className="space-y-5 text-[#082e49]">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-[#0a3654] pb-4">
          <div className="flex items-start gap-3">
            {company.logo_url && (
              <Image
                src={company.logo_url}
                alt={company.company_name}
                width={64}
                height={56}
                unoptimized
                className="h-12 w-auto object-contain"
              />
            )}
            <div>
              <p className="text-lg font-bold tracking-tight">{company.company_name}</p>
              <p className="text-xs text-[#557a90]">
                {[company.address, company.phone, company.email].filter(Boolean).join(' · ')}
              </p>
              {company.tax_id && (
                <p className="text-[11px] font-mono text-[#557a90]">TIN: {company.tax_id}</p>
              )}
            </div>
          </div>
          <div className="text-right space-y-1">
            <p className="text-xs font-mono uppercase tracking-wider text-[#0d9488]">
              Official Payment Receipt
            </p>
            <p className="text-lg font-mono font-bold text-[#0a3654]">{rec.document_number}</p>
            <p className="text-xs text-[#557a90]">
              {rec.city}, {rec.payment_date_medium}
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-[#14b8a6]/40 bg-[#f0fdfa] p-5 text-center space-y-1.5">
          <p className="font-mono text-[10px] uppercase tracking-wider text-[#0f766e]">
            Amount Received From {rec.customer.name}
          </p>
          <p className="font-mono text-2xl sm:text-3xl font-bold text-[#082e49]">
            {rec.payment.amount.toLocaleString()} {rec.invoice.currency}
          </p>
          <p className="text-xs font-medium capitalize text-[#0f766e]">
            {rec.payment.amount_in_words}
          </p>
        </div>

        <div className="grid sm:grid-cols-2 gap-4 rounded-xl border border-[#cbe2ee] bg-[#f4fafe] p-4 text-xs">
          <div className="space-y-1">
            <p className="font-mono text-[10px] uppercase text-[#557a90]">Payment Channel</p>
            <p>
              Method: <strong>{rec.payment.payment_method_label}</strong>
            </p>
            {rec.payment.payment_account_label && (
              <p>Account: {rec.payment.payment_account_label}</p>
            )}
            <p>
              Reference: <span className="font-mono">{rec.payment.reference_no ?? '—'}</span>
            </p>
            {rec.payment.recorder_name && <p>Received By: {rec.payment.recorder_name}</p>}
          </div>
          <div className="space-y-1">
            <p className="font-mono text-[10px] uppercase text-[#557a90]">Invoice Settlement Summary</p>
            <p>
              Invoice: <span className="font-mono font-semibold">{rec.invoice.invoice_number}</span>{' '}
              ({rec.invoice.status_label})
            </p>
            <p>
              Order: <span className="font-mono">{rec.invoice.order_number}</span>
            </p>
            <p>
              Invoice Total:{' '}
              <span className="font-mono">
                {rec.invoice.total_amount.toLocaleString()} {rec.invoice.currency}
              </span>
            </p>
            <p>
              Cumulative Paid:{' '}
              <span className="font-mono font-semibold text-emerald-700">
                {rec.invoice.paid_amount.toLocaleString()} {rec.invoice.currency}
              </span>
            </p>
            <p>
              Remaining Balance:{' '}
              <span className="font-mono font-bold text-[#0a3654]">
                {rec.invoice.balance_due.toLocaleString()} {rec.invoice.currency}
              </span>
            </p>
          </div>
        </div>

        {rec.payment.notes && (
          <div className="rounded-xl border border-[#cbe2ee] bg-white px-4 py-2.5 text-xs text-[#3d637a]">
            <strong>Notes:</strong> {rec.payment.notes}
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-6 pt-3 border-t border-[#cbe2ee] text-xs">
          <div>
            <p className="font-semibold">{company.company_name}</p>
            <div className="mt-2 flex items-center gap-3 min-h-[56px]">
              {company.signature_url && (
                <Image
                  src={company.signature_url}
                  alt="Signature"
                  width={120}
                  height={56}
                  unoptimized
                  className="max-h-14 w-auto object-contain"
                />
              )}
              {company.stamp_url && (
                <Image
                  src={company.stamp_url}
                  alt="Stamp"
                  width={110}
                  height={64}
                  unoptimized
                  className="max-h-16 w-auto object-contain"
                />
              )}
            </div>
          </div>
          <div>
            <p className="font-semibold">Payer / Client Confirmation</p>
            <div className="mt-8 w-56 border-b border-dashed border-[#9ec6dc]" />
            <p className="mt-1 text-[10px] text-[#557a90]">
              {rec.customer.contact_person || rec.customer.name}
            </p>
          </div>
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
              (doc.document_type === 'proforma' || doc.document_type === 'packlist') &&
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
              disabled={downloadingPdf}
              onClick={() => void handleDownloadPdf()}
              className="rounded-lg border border-[#bcd8e7] bg-white px-3 py-1.5 text-xs font-semibold text-[#0a3654] hover:border-[#0d9488] disabled:opacity-50 cursor-pointer"
            >
              {downloadingPdf ? 'Generating PDF...' : 'Download PDF'}
            </button>
            <button
              type="button"
              onClick={openEmailPanel}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                sharePanel === 'email'
                  ? 'border-[#0a3654] bg-[#0a3654] text-white'
                  : 'border-[#bcd8e7] bg-white text-[#0a3654] hover:border-[#0d9488]'
              }`}
            >
              Send Email
            </button>
            <button
              type="button"
              onClick={openWhatsappPanel}
              className={`rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                sharePanel === 'whatsapp'
                  ? 'border-[#0f766e] bg-[#0f766e] text-white'
                  : 'border-[#14b8a6]/50 bg-[#eefcf9] text-[#0f766e] hover:border-[#0d9488]'
              }`}
            >
              WhatsApp
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-lg bg-[#0a3654] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0e4d73] cursor-pointer"
            >
              Print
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

        {sharePanel === 'email' && (
          <form
            onSubmit={handleSendEmail}
            className="border-b border-[#cbe2ee] bg-[#eef7fc] px-5 py-4 space-y-3 print:hidden"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-[#082e49]">
                Email {doc.document_number} (PDF attached automatically)
              </p>
              <button
                type="button"
                onClick={() => setSharePanel(null)}
                className="text-xs text-[#557a90] hover:text-[#082e49] cursor-pointer"
              >
                Dismiss
              </button>
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[#0a3654] mb-1">
                  Recipient Email
                </label>
                <input
                  type="email"
                  required
                  value={emailTo}
                  onChange={(e) => setEmailTo(e.target.value)}
                  placeholder="client@company.com"
                  className="w-full rounded-lg border border-[#bcd8e7] bg-white px-3 py-1.5 text-xs text-[#082e49]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#0a3654] mb-1">
                  Subject
                </label>
                <input
                  type="text"
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  className="w-full rounded-lg border border-[#bcd8e7] bg-white px-3 py-1.5 text-xs text-[#082e49]"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#0a3654] mb-1">
                Optional Custom Message (blank uses standard summary)
              </label>
              <textarea
                rows={2}
                value={emailBody}
                onChange={(e) => setEmailBody(e.target.value)}
                placeholder="Optional note for recipient..."
                className="w-full rounded-lg border border-[#bcd8e7] bg-white px-3 py-1.5 text-xs text-[#082e49]"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSharePanel(null)}
                className="rounded-lg border border-[#bcd8e7] bg-white px-3 py-1.5 text-xs text-[#3d637a] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={sendingEmail}
                className="rounded-lg bg-[#0a3654] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#0e4d73] disabled:opacity-50 cursor-pointer"
              >
                {sendingEmail ? 'Sending Email...' : 'Send Email with PDF'}
              </button>
            </div>
          </form>
        )}

        {sharePanel === 'whatsapp' && (
          <div className="border-b border-[#cbe2ee] bg-[#eefcf9] px-5 py-4 space-y-3 print:hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-[#082e49]">
                Share {doc.document_number} via WhatsApp
              </p>
              <button
                type="button"
                onClick={() => setSharePanel(null)}
                className="text-xs text-[#557a90] hover:text-[#082e49] cursor-pointer"
              >
                Dismiss
              </button>
            </div>

            <div className="grid sm:grid-cols-2 gap-3 items-end">
              <div>
                <label className="block text-[11px] font-medium text-[#0a3654] mb-1">
                  Client / Receiver Phone Number
                </label>
                <input
                  type="text"
                  value={waPhone}
                  onChange={(e) => setWaPhone(e.target.value)}
                  placeholder="+250 788..."
                  className="w-full rounded-lg border border-[#bcd8e7] bg-white px-3 py-1.5 font-mono text-xs text-[#082e49]"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-[#082e49] pb-1.5">
                <input
                  type="checkbox"
                  checked={waIncludePdfLink}
                  onChange={(e) => {
                    const next = e.target.checked;
                    setWaIncludePdfLink(next);
                    void prepareWhatsapp(waPhone, next, '');
                  }}
                  className="h-4 w-4 rounded border-[#bcd8e7] accent-[#0d9488]"
                />
                <span>Include 7-day signed PDF download link</span>
              </label>
            </div>

            <div>
              <label className="block text-[11px] font-medium text-[#0a3654] mb-1">
                WhatsApp Message Preview
              </label>
              <textarea
                rows={4}
                value={waMessage}
                onChange={(e) => setWaMessage(e.target.value)}
                className="w-full rounded-lg border border-[#bcd8e7] bg-white px-3 py-1.5 font-mono text-xs text-[#082e49]"
              />
              {waPrepared?.pdf_url && (
                <p className="mt-1 text-[11px] text-[#0f766e] truncate">
                  Signed PDF Link ready: {waPrepared.pdf_url}
                </p>
              )}
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => void handleCopyWaMessage()}
                className="rounded-lg border border-[#bcd8e7] bg-white px-3 py-1.5 text-xs font-medium text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
              >
                Copy Text
              </button>
              <button
                type="button"
                disabled={waBusy}
                onClick={() => void handleOpenWaChat()}
                className="rounded-lg bg-[#14b8a6] px-4 py-1.5 text-xs font-semibold text-[#04282b] hover:bg-[#2dd4bf] disabled:opacity-50 cursor-pointer"
              >
                {waBusy ? 'Preparing...' : 'Open WhatsApp Chat'}
              </button>
              {canSendWaApi && (
                <button
                  type="button"
                  disabled={waBusy}
                  onClick={() => void handleSendWaApi()}
                  className="rounded-lg bg-[#0a3654] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#0e4d73] disabled:opacity-50 cursor-pointer"
                >
                  {waBusy ? 'Sending...' : 'Send Automatically (API)'}
                </button>
              )}
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-6 sm:p-8 print:overflow-visible print:p-0">
          {doc.document_type === 'packlist'
            ? renderPacklist(doc)
            : doc.document_type === 'delivery_note'
              ? renderDeliveryNote(doc)
              : doc.document_type === 'closing_report'
                ? renderClosingReport(doc)
                : doc.document_type === 'final_invoice'
                  ? renderFinalInvoice(doc)
                  : doc.document_type === 'payment_receipt'
                    ? renderPaymentReceipt(doc)
                    : renderClientAgreement(doc)}
        </div>
      </div>
    </div>
  );
}
