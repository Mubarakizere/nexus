'use client';

import Image from 'next/image';
import { FormEvent, useEffect, useState } from 'react';
import { AppShell } from '@/components/app-shell';
import { useAuth } from '@/components/auth-provider';
import { useToast } from '@/components/toast-provider';
import { ApiError, apiRequest } from '@/lib/api';
import type {
  AgreementClauses,
  CompanySettings,
  MailConfig,
  PaymentAccountItem,
  WhatsappConfig,
} from '@/lib/types';

const DEFAULT_CLAUSES: AgreementClauses = {
  transport_clause:
    "Transport and keeping scaffold clean and safe is the tenant's responsibility. Owner covers transport only if included in agreed charges.",
  extension_clause:
    'Extended time period will be billed additionally based on daily rates stated on this agreement.',
  loss_clause:
    'In case any item listed for rental is lost or unreturned, the tenant pays full replacement price as stated below.',
};

const DEFAULT_MAIL: MailConfig = {
  mode: 'system_default',
  host: '',
  port: 587,
  encryption: 'tls',
  username: '',
  from_address: '',
  from_name: '',
  has_password: false,
};

const DEFAULT_WHATSAPP: WhatsappConfig = {
  mode: 'wa_link',
  default_country_code: '+250',
  business_phone: '',
  message_template:
    'Hello {customer_name},\n\nPlease find your {document_type} ({document_number}) for Order {order_number} from {company_name}.\n{summary}\n{pdf_line}\nThank you.',
  cloud_phone_number_id: '',
  webhook_url: '',
  has_api_token: false,
};

type MediaKind = 'logo' | 'stamp' | 'signature';

export default function CompanySettingsPage() {
  const { user, companySettings, setCompanySettings, hasPermission } = useAuth();
  const toast = useToast();
  const canEdit = hasPermission('manage_company_settings');

  const [form, setForm] = useState<CompanySettings | null>(companySettings);
  const [saving, setSaving] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState<MediaKind | null>(null);
  const [smtpPassword, setSmtpPassword] = useState('');
  const [clearSmtpPassword, setClearSmtpPassword] = useState(false);
  const [waApiToken, setWaApiToken] = useState('');
  const [clearWaApiToken, setClearWaApiToken] = useState(false);
  const [testEmailTarget, setTestEmailTarget] = useState('');
  const [sendingTestEmail, setSendingTestEmail] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;

    apiRequest<{ company_settings: CompanySettings }>('/company-settings')
      .then((res) => {
        setForm(res.company_settings);
        setCompanySettings(res.company_settings);
        setTestEmailTarget((prev) => prev || res.company_settings.email || user.email);
      })
      .catch((err: Error) => setError(err.message));
  }, [user, setCompanySettings]);

  const mailCfg: MailConfig = {
    ...DEFAULT_MAIL,
    ...(form?.mail_config ?? {}),
  };

  const waCfg: WhatsappConfig = {
    ...DEFAULT_WHATSAPP,
    ...(form?.whatsapp_config ?? {}),
  };

  const patchMailConfig = (patch: Partial<MailConfig>) => {
    if (!form) return;
    setForm({
      ...form,
      mail_config: { ...mailCfg, ...patch },
    });
  };

  const patchWhatsappConfig = (patch: Partial<WhatsappConfig>) => {
    if (!form) return;
    setForm({
      ...form,
      whatsapp_config: { ...waCfg, ...patch },
    });
  };

  const handleSendTestEmail = async () => {
    if (!testEmailTarget.trim()) {
      toast.error('Enter a recipient email to test.');
      return;
    }
    setSendingTestEmail(true);
    try {
      const res = await apiRequest<{ message: string }>(
        '/company-settings/test-email',
        {
          method: 'POST',
          body: { recipient_email: testEmailTarget.trim() },
        }
      );
      toast.success(res.message);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to send test email.');
    } finally {
      setSendingTestEmail(false);
    }
  };

  const paymentAccounts: PaymentAccountItem[] = form?.payment_accounts ?? [];
  const clauses: AgreementClauses = {
    transport_clause:
      form?.agreement_clauses?.transport_clause ?? DEFAULT_CLAUSES.transport_clause,
    extension_clause:
      form?.agreement_clauses?.extension_clause ?? DEFAULT_CLAUSES.extension_clause,
    loss_clause: form?.agreement_clauses?.loss_clause ?? DEFAULT_CLAUSES.loss_clause,
  };

  const addPaymentAccount = () => {
    if (!form) return;
    setForm({
      ...form,
      payment_accounts: [
        ...paymentAccounts,
        {
          id: `acc-${Date.now()}`,
          channel: 'Mobile Money',
          account_number: '',
          account_name: form.authorized_signatory_name ?? form.company_name,
        },
      ],
    });
  };

  const updatePaymentAccount = (
    index: number,
    patch: Partial<PaymentAccountItem>
  ) => {
    if (!form) return;
    const next = paymentAccounts.map((acc, idx) =>
      idx === index ? { ...acc, ...patch } : acc
    );
    setForm({ ...form, payment_accounts: next });
  };

  const removePaymentAccount = (index: number) => {
    if (!form) return;
    setForm({
      ...form,
      payment_accounts: paymentAccounts.filter((_, idx) => idx !== index),
    });
  };

  const handleUploadMedia = async (kind: MediaKind, file: File) => {
    setUploadingMedia(kind);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await apiRequest<{
        message: string;
        company_settings: CompanySettings;
      }>(`/company-settings/media/${kind}`, {
        method: 'POST',
        body: fd,
      });
      setForm(res.company_settings);
      setCompanySettings(res.company_settings);
      toast.success(res.message);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? (err.errors ? Object.values(err.errors)[0]?.[0] : undefined) ?? err.message
          : `Unable to upload ${kind}.`;
      toast.error(msg);
    } finally {
      setUploadingMedia(null);
    }
  };

  const handleDeleteMedia = async (kind: MediaKind) => {
    setUploadingMedia(kind);
    try {
      const res = await apiRequest<{
        message: string;
        company_settings: CompanySettings;
      }>(`/company-settings/media/${kind}`, {
        method: 'DELETE',
      });
      setForm(res.company_settings);
      setCompanySettings(res.company_settings);
      toast.info(res.message);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : `Unable to remove ${kind}.`);
    } finally {
      setUploadingMedia(null);
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!form || !canEdit) return;

    setSaving(true);
    setMessage(null);
    setError(null);

    try {
      const cleanedAccounts = (form.payment_accounts ?? []).filter(
        (acc) =>
          acc.channel.trim() !== '' &&
          acc.account_number.trim() !== '' &&
          acc.account_name.trim() !== ''
      );

      const response = await apiRequest<{
        message: string;
        company_settings: CompanySettings;
      }>('/company-settings', {
        method: 'PUT',
        body: {
          company_name: form.company_name,
          legal_name: form.legal_name,
          email: form.email,
          phone: form.phone,
          address: form.address,
          authorized_signatory_name: form.authorized_signatory_name ?? null,
          authorized_signatory_phone: form.authorized_signatory_phone ?? null,
          tax_id: form.tax_id,
          currency: form.currency,
          tax_rate: Number(form.tax_rate),
          order_prefix: form.order_prefix,
          proforma_prefix: form.proforma_prefix,
          packlist_prefix: form.packlist_prefix,
          delivery_note_prefix: form.delivery_note_prefix,
          return_prefix: form.return_prefix,
          invoice_prefix: form.invoice_prefix,
          receipt_prefix: form.receipt_prefix,
          reservation_trigger: form.reservation_trigger,
          custom_rate_mode: form.custom_rate_mode,
          allow_direct_supplier_delivery: form.allow_direct_supplier_delivery,
          default_payment_terms_days: Number(form.default_payment_terms_days),
          payment_accounts: cleanedAccounts,
          agreement_clauses: clauses,
          mail_config: {
            mode: mailCfg.mode,
            host: mailCfg.host || null,
            port: Number(mailCfg.port) || 587,
            encryption: mailCfg.encryption,
            username: mailCfg.username || null,
            password: smtpPassword.trim() || undefined,
            clear_password: clearSmtpPassword,
            from_address: mailCfg.from_address || null,
            from_name: mailCfg.from_name || null,
          },
          whatsapp_config: {
            mode: waCfg.mode,
            default_country_code: waCfg.default_country_code || '+250',
            business_phone: waCfg.business_phone || null,
            message_template: waCfg.message_template,
            cloud_phone_number_id: waCfg.cloud_phone_number_id || null,
            webhook_url: waCfg.webhook_url || null,
            api_token: waApiToken.trim() || undefined,
            clear_api_token: clearWaApiToken,
          },
          document_footer_notes: form.document_footer_notes,
        },
      });

      setForm(response.company_settings);
      setCompanySettings(response.company_settings);
      setSmtpPassword('');
      setClearSmtpPassword(false);
      setWaApiToken('');
      setClearWaApiToken(false);
      setMessage('Company settings saved.');
      toast.success('Company settings updated.');
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? (err.errors ? Object.values(err.errors)[0]?.[0] : undefined) ?? err.message
          : 'Unable to save company settings.';
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    'w-full rounded-lg border border-[#bcd8e7] bg-[#f7fbfe] px-3 py-2 text-sm text-[#082e49] focus:border-[#0d9488] focus:bg-white focus:outline-none disabled:bg-[#eef7fc]';

  const mediaCards: Array<{
    kind: MediaKind;
    title: string;
    hint: string;
    url: string | null | undefined;
  }> = [
    {
      kind: 'logo',
      title: 'Company Logo',
      hint: 'Top letterhead image on agreements & delivery notes',
      url: form?.logo_url,
    },
    {
      kind: 'stamp',
      title: 'Official Stamp',
      hint: 'Auto-stamped on Agreements & Delivery Notes (transparent PNG best)',
      url: form?.stamp_url,
    },
    {
      kind: 'signature',
      title: 'Owner Signature',
      hint: 'Auto-signed above Scaffolds Owner block',
      url: form?.signature_url,
    },
  ];

  return (
    <AppShell
      title="Company Settings & Branding"
      subtitle="Identity, payment accounts, stamp & signature auto-fill, prefixes, and rental terms."
    >
      {!form ? (
        <div className="rounded-xl border border-[#cbe2ee] bg-white p-8 text-sm text-[#557a90]">
          Loading company configuration...
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6">
          {!canEdit && (
            <div className="rounded-xl border border-[#bcd8e7] bg-[#e1f0f8] px-4 py-3 text-sm text-[#082e49]">
              Read-only view: only an <strong>Administrator</strong> can modify company
              settings.
            </div>
          )}

          {message && (
            <div className="rounded-xl border border-[#14b8a6]/40 bg-[#f0fdfa] px-4 py-3 text-sm text-[#0f766e]">
              {message}
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {error}
            </div>
          )}

          <section className="rounded-xl border border-[#cbe2ee] bg-white p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#082e49]">
              Company Identity, Owner Signatory &amp; Tax Details
            </h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Display Company Name
                </label>
                <input
                  type="text"
                  required
                  disabled={!canEdit}
                  value={form.company_name}
                  onChange={(e) => setForm({ ...form, company_name: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Legal Name
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.legal_name ?? ''}
                  onChange={(e) => setForm({ ...form, legal_name: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Owner Representative Name
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  placeholder="e.g. NYINGANYIKI ASYNCRITE"
                  value={form.authorized_signatory_name ?? ''}
                  onChange={(e) =>
                    setForm({ ...form, authorized_signatory_name: e.target.value })
                  }
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Owner Representative Phone
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  placeholder="e.g. 0789 741 770"
                  value={form.authorized_signatory_phone ?? ''}
                  onChange={(e) =>
                    setForm({ ...form, authorized_signatory_phone: e.target.value })
                  }
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Tax / TIN Number
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.tax_id ?? ''}
                  onChange={(e) => setForm({ ...form, tax_id: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Operations Email
                </label>
                <input
                  type="email"
                  disabled={!canEdit}
                  value={form.email ?? ''}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Phone
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.phone ?? ''}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Office / Yard Address
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.address ?? ''}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className={inputClass}
                />
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-[#cbe2ee] bg-white p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-[#082e49]">
                Official Branding, Stamp &amp; Signature Auto-Fill
              </h2>
              <p className="text-xs text-[#557a90]">
                Upload images once here — NEXUS automatically stamps &amp; signs Agreements and Delivery Notes on print.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {mediaCards.map((card) => (
                <div
                  key={card.kind}
                  className="rounded-xl border border-[#cbe2ee] bg-[#f4fafe] p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <p className="text-xs font-semibold text-[#082e49]">{card.title}</p>
                    <p className="text-[11px] text-[#557a90] mt-0.5">{card.hint}</p>
                  </div>

                  <div className="h-24 rounded-lg border border-dashed border-[#9ec6dc] bg-white flex items-center justify-center overflow-hidden p-2">
                    {card.url ? (
                      <Image
                        src={card.url}
                        alt={card.title}
                        width={180}
                        height={80}
                        unoptimized
                        className="max-h-20 w-auto object-contain"
                      />
                    ) : (
                      <span className="text-[11px] text-[#6f93a8]">No image uploaded</span>
                    )}
                  </div>

                  {canEdit && (
                    <div className="flex items-center justify-between gap-2">
                      <label className="rounded-md bg-[#0a3654] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0e4d73] cursor-pointer">
                        {uploadingMedia === card.kind
                          ? 'Uploading...'
                          : card.url
                            ? 'Replace'
                            : 'Upload Image'}
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          disabled={uploadingMedia !== null}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleUploadMedia(card.kind, f);
                            e.target.value = '';
                          }}
                          className="hidden"
                        />
                      </label>
                      {card.url && (
                        <button
                          type="button"
                          disabled={uploadingMedia !== null}
                          onClick={() => void handleDeleteMedia(card.kind)}
                          className="rounded-md border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-[#cbe2ee] bg-white p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-[#082e49]">
                  Payment Accounts (Mobile Money &amp; Bank)
                </h2>
                <p className="text-xs text-[#557a90]">
                  Displayed in Note 1 on Rental Agreements, Proformas, and Delivery Notes.
                </p>
              </div>
              {canEdit && (
                <button
                  type="button"
                  onClick={addPaymentAccount}
                  className="rounded-lg bg-[#14b8a6] px-3 py-1.5 text-xs font-semibold text-[#04282b] hover:bg-[#2dd4bf] cursor-pointer"
                >
                  + Add Payment Account
                </button>
              )}
            </div>

            {paymentAccounts.length === 0 ? (
              <p className="rounded-lg border border-[#e1f0f8] bg-[#f4fafe] px-4 py-3 text-xs text-[#557a90]">
                No payment accounts configured yet. Click &ldquo;+ Add Payment Account&rdquo; to add Mobile Money or bank details.
              </p>
            ) : (
              <div className="space-y-2.5">
                {paymentAccounts.map((acc, idx) => (
                  <div
                    key={acc.id ?? idx}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center rounded-xl border border-[#cbe2ee] bg-[#f4fafe] p-3"
                  >
                    <div className="sm:col-span-3">
                      <input
                        type="text"
                        required
                        disabled={!canEdit}
                        value={acc.channel}
                        onChange={(e) =>
                          updatePaymentAccount(idx, { channel: e.target.value })
                        }
                        placeholder="Channel (Mobile Money / Bank)"
                        className="w-full rounded-lg border border-[#bcd8e7] bg-white px-2.5 py-1.5 text-xs text-[#082e49]"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <input
                        type="text"
                        required
                        disabled={!canEdit}
                        value={acc.account_number}
                        onChange={(e) =>
                          updatePaymentAccount(idx, { account_number: e.target.value })
                        }
                        placeholder="Phone or Account Number"
                        className="w-full rounded-lg border border-[#bcd8e7] bg-white px-2.5 py-1.5 font-mono text-xs text-[#082e49]"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <input
                        type="text"
                        required
                        disabled={!canEdit}
                        value={acc.account_name}
                        onChange={(e) =>
                          updatePaymentAccount(idx, { account_name: e.target.value })
                        }
                        placeholder="Registered Account Name"
                        className="w-full rounded-lg border border-[#bcd8e7] bg-white px-2.5 py-1.5 text-xs text-[#082e49]"
                      />
                    </div>
                    {canEdit && (
                      <div className="sm:col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => removePaymentAccount(idx)}
                          className="rounded-md border border-rose-200 bg-white px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-[#cbe2ee] bg-white p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#082e49]">
              Financial Defaults &amp; Document Numbering
            </h2>
            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Currency Code (e.g. RWF, USD)
                </label>
                <input
                  type="text"
                  required
                  maxLength={10}
                  disabled={!canEdit}
                  value={form.currency}
                  onChange={(e) => setForm({ ...form, currency: e.target.value })}
                  className={`${inputClass} font-mono uppercase`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Default Tax Rate (%)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  max={100}
                  required
                  disabled={!canEdit}
                  value={form.tax_rate}
                  onChange={(e) =>
                    setForm({ ...form, tax_rate: Number(e.target.value) })
                  }
                  className={`${inputClass} font-mono`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Default Payment Terms (Days)
                </label>
                <input
                  type="number"
                  min={0}
                  max={365}
                  required
                  disabled={!canEdit}
                  value={form.default_payment_terms_days}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      default_payment_terms_days: Number(e.target.value),
                    })
                  }
                  className={`${inputClass} font-mono`}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 pt-2">
              {(
                [
                  ['order_prefix', 'Order'],
                  ['proforma_prefix', 'Proforma'],
                  ['packlist_prefix', 'Packlist'],
                  ['delivery_note_prefix', 'Delivery Note'],
                  ['return_prefix', 'Return'],
                  ['invoice_prefix', 'Invoice'],
                  ['receipt_prefix', 'Receipt'],
                ] as const
              ).map(([field, label]) => (
                <div key={field}>
                  <label className="block text-[11px] font-medium text-[#3d637a] mb-1">
                    {label}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={20}
                    disabled={!canEdit}
                    value={form[field]}
                    onChange={(e) => setForm({ ...form, [field]: e.target.value })}
                    className="w-full rounded-lg border border-[#bcd8e7] bg-[#f7fbfe] px-2.5 py-1.5 font-mono text-xs text-[#082e49] focus:border-[#0d9488] focus:outline-none disabled:bg-[#eef7fc]"
                  />
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-[#cbe2ee] bg-white p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#082e49]">
              Rental Operating Rules &amp; Standard Clauses
            </h2>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  When Stock Becomes Reserved
                </label>
                <select
                  disabled={!canEdit}
                  value={form.reservation_trigger}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      reservation_trigger: e.target
                        .value as CompanySettings['reservation_trigger'],
                    })
                  }
                  className={inputClass}
                >
                  <option value="confirmed">On Customer Confirmation</option>
                  <option value="proforma">On Proforma Issue</option>
                  <option value="manual">On Manager Approval</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Custom Rate Calculation Mode
                </label>
                <select
                  disabled={!canEdit}
                  value={form.custom_rate_mode}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      custom_rate_mode: e.target
                        .value as CompanySettings['custom_rate_mode'],
                    })
                  }
                  className={inputClass}
                >
                  <option value="both">Both Prorated Days &amp; Fixed Override</option>
                  <option value="prorated_days">Custom Day Count (Prorated)</option>
                  <option value="fixed_override">Negotiated Fixed Total</option>
                </select>
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-sm text-[#082e49]">
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={form.allow_direct_supplier_delivery}
                onChange={(e) =>
                  setForm({
                    ...form,
                    allow_direct_supplier_delivery: e.target.checked,
                  })
                }
                className="h-4 w-4 rounded border-[#bcd8e7] accent-[#0d9488]"
              />
              <span>
                Allow supplier-rented quantities to be delivered directly to customer job
                sites
              </span>
            </label>

            <div className="grid sm:grid-cols-3 gap-3 pt-1">
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Note 2 · Transport &amp; Care Clause
                </label>
                <textarea
                  rows={2}
                  disabled={!canEdit}
                  value={clauses.transport_clause}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      agreement_clauses: { ...clauses, transport_clause: e.target.value },
                    })
                  }
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Note 3 · Extension Rate Clause
                </label>
                <textarea
                  rows={2}
                  disabled={!canEdit}
                  value={clauses.extension_clause}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      agreement_clauses: { ...clauses, extension_clause: e.target.value },
                    })
                  }
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Note 4 · Lost Item Replacement Clause
                </label>
                <textarea
                  rows={2}
                  disabled={!canEdit}
                  value={clauses.loss_clause}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      agreement_clauses: { ...clauses, loss_clause: e.target.value },
                    })
                  }
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#0a3654] mb-1">
                Additional Document Footer Notes
              </label>
              <textarea
                rows={2}
                disabled={!canEdit}
                value={form.document_footer_notes ?? ''}
                onChange={(e) =>
                  setForm({ ...form, document_footer_notes: e.target.value })
                }
                placeholder="Extra notes displayed on invoices or delivery notes..."
                className={inputClass}
              />
            </div>
          </section>

          <section className="rounded-xl border border-[#cbe2ee] bg-white p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#082e49]">
                  Email Delivery Settings (SMTP)
                </h2>
                <p className="text-xs text-[#557a90]">
                  Configure company SMTP credentials so staff can email PDF Agreements, Packlists, and Delivery Notes straight to clients.
                </p>
              </div>
              {canEdit && (
                <div className="flex items-center gap-2">
                  <input
                    type="email"
                    value={testEmailTarget}
                    onChange={(e) => setTestEmailTarget(e.target.value)}
                    placeholder="Test recipient email..."
                    className="w-48 rounded-lg border border-[#bcd8e7] bg-[#f7fbfe] px-2.5 py-1.5 text-xs text-[#082e49]"
                  />
                  <button
                    type="button"
                    disabled={sendingTestEmail}
                    onClick={() => void handleSendTestEmail()}
                    className="rounded-lg border border-[#bcd8e7] bg-[#eef7fc] px-3 py-1.5 text-xs font-semibold text-[#0a3654] hover:border-[#0d9488] cursor-pointer disabled:opacity-50"
                  >
                    {sendingTestEmail ? 'Sending...' : 'Send Test Email'}
                  </button>
                </div>
              )}
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Email Sending Mode
                </label>
                <select
                  disabled={!canEdit}
                  value={mailCfg.mode}
                  onChange={(e) =>
                    patchMailConfig({ mode: e.target.value as MailConfig['mode'] })
                  }
                  className={inputClass}
                >
                  <option value="system_default">System Default (.env Mailer)</option>
                  <option value="smtp">Custom Company SMTP</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  From Email Address
                </label>
                <input
                  type="email"
                  disabled={!canEdit}
                  value={mailCfg.from_address ?? ''}
                  onChange={(e) => patchMailConfig({ from_address: e.target.value })}
                  placeholder="billing@nexus.rw"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  From Display Name
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={mailCfg.from_name ?? ''}
                  onChange={(e) => patchMailConfig({ from_name: e.target.value })}
                  placeholder={form.company_name}
                  className={inputClass}
                />
              </div>
            </div>

            {mailCfg.mode === 'smtp' && (
              <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 rounded-xl border border-[#e1f0f8] bg-[#f4fafe] p-4">
                <div className="lg:col-span-2">
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    SMTP Host
                  </label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={mailCfg.host ?? ''}
                    onChange={(e) => patchMailConfig({ host: e.target.value })}
                    placeholder="smtp.gmail.com"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    Port
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={65535}
                    disabled={!canEdit}
                    value={mailCfg.port}
                    onChange={(e) =>
                      patchMailConfig({ port: Number(e.target.value) || 587 })
                    }
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    Encryption
                  </label>
                  <select
                    disabled={!canEdit}
                    value={mailCfg.encryption}
                    onChange={(e) =>
                      patchMailConfig({
                        encryption: e.target.value as MailConfig['encryption'],
                      })
                    }
                    className={inputClass}
                  >
                    <option value="tls">STARTTLS (587)</option>
                    <option value="ssl">SSL / SMTPS (465)</option>
                    <option value="none">None</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    SMTP Username
                  </label>
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={mailCfg.username ?? ''}
                    onChange={(e) => patchMailConfig({ username: e.target.value })}
                    placeholder="user@company.com"
                    className={inputClass}
                  />
                </div>
                <div className="sm:col-span-2 lg:col-span-5 flex flex-wrap items-end gap-3">
                  <div className="flex-1 min-w-[220px]">
                    <label className="block text-xs font-medium text-[#0a3654] mb-1">
                      SMTP Password / App Password{' '}
                      {mailCfg.has_password && !clearSmtpPassword && (
                        <span className="ml-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                          Saved
                        </span>
                      )}
                    </label>
                    <input
                      type="password"
                      disabled={!canEdit}
                      value={smtpPassword}
                      onChange={(e) => {
                        setSmtpPassword(e.target.value);
                        setClearSmtpPassword(false);
                      }}
                      placeholder={
                        mailCfg.has_password
                          ? 'Leave blank to keep existing password'
                          : 'Enter SMTP password or app password'
                      }
                      className={inputClass}
                    />
                  </div>
                  {canEdit && mailCfg.has_password && (
                    <button
                      type="button"
                      onClick={() => {
                        setSmtpPassword('');
                        setClearSmtpPassword((v) => !v);
                      }}
                      className={`rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer ${
                        clearSmtpPassword
                          ? 'border-rose-400 bg-rose-50 text-rose-800'
                          : 'border-rose-200 bg-white text-rose-700'
                      }`}
                    >
                      {clearSmtpPassword ? 'Will Clear Password on Save' : 'Clear Password'}
                    </button>
                  )}
                </div>
              </div>
            )}
          </section>

          <section className="rounded-xl border border-[#cbe2ee] bg-white p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-[#082e49]">
                WhatsApp Document Sharing Settings
              </h2>
              <p className="text-xs text-[#557a90]">
                Choose instant WhatsApp Web links or connect Meta Cloud API / custom webhook for direct automated sends.
              </p>
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  WhatsApp Mode
                </label>
                <select
                  disabled={!canEdit}
                  value={waCfg.mode}
                  onChange={(e) =>
                    patchWhatsappConfig({ mode: e.target.value as WhatsappConfig['mode'] })
                  }
                  className={inputClass}
                >
                  <option value="wa_link">WhatsApp App / Web Link (Free)</option>
                  <option value="cloud_api">Meta WhatsApp Business Cloud API</option>
                  <option value="webhook">Custom WhatsApp Gateway Webhook</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Default Country Code
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={waCfg.default_country_code}
                  onChange={(e) =>
                    patchWhatsappConfig({ default_country_code: e.target.value })
                  }
                  placeholder="+250"
                  className={`${inputClass} font-mono`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Business WhatsApp Phone
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={waCfg.business_phone ?? ''}
                  onChange={(e) =>
                    patchWhatsappConfig({ business_phone: e.target.value })
                  }
                  placeholder="+250 789 741 770"
                  className={`${inputClass} font-mono`}
                />
              </div>
            </div>

            {(waCfg.mode === 'cloud_api' || waCfg.mode === 'webhook') && (
              <div className="grid sm:grid-cols-2 gap-3 rounded-xl border border-[#e1f0f8] bg-[#f4fafe] p-4">
                {waCfg.mode === 'cloud_api' ? (
                  <div>
                    <label className="block text-xs font-medium text-[#0a3654] mb-1">
                      Meta Phone Number ID
                    </label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={waCfg.cloud_phone_number_id ?? ''}
                      onChange={(e) =>
                        patchWhatsappConfig({ cloud_phone_number_id: e.target.value })
                      }
                      placeholder="e.g. 102938475612345"
                      className={`${inputClass} font-mono`}
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-[#0a3654] mb-1">
                      Webhook Endpoint URL
                    </label>
                    <input
                      type="url"
                      disabled={!canEdit}
                      value={waCfg.webhook_url ?? ''}
                      onChange={(e) =>
                        patchWhatsappConfig({ webhook_url: e.target.value })
                      }
                      placeholder="https://api.your-gateway.rw/whatsapp/send"
                      className={inputClass}
                    />
                  </div>
                )}
                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <label className="block text-xs font-medium text-[#0a3654] mb-1">
                      API Access Token{' '}
                      {waCfg.has_api_token && !clearWaApiToken && (
                        <span className="ml-1 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                          Saved
                        </span>
                      )}
                    </label>
                    <input
                      type="password"
                      disabled={!canEdit}
                      value={waApiToken}
                      onChange={(e) => {
                        setWaApiToken(e.target.value);
                        setClearWaApiToken(false);
                      }}
                      placeholder={
                        waCfg.has_api_token
                          ? 'Leave blank to keep existing token'
                          : 'Bearer token'
                      }
                      className={inputClass}
                    />
                  </div>
                  {canEdit && waCfg.has_api_token && (
                    <button
                      type="button"
                      onClick={() => {
                        setWaApiToken('');
                        setClearWaApiToken((v) => !v);
                      }}
                      className="rounded-lg border border-rose-200 bg-white px-2.5 py-2 text-xs text-rose-700 cursor-pointer"
                    >
                      {clearWaApiToken ? 'Clearing' : 'Clear'}
                    </button>
                  )}
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#0a3654] mb-1">
                Default WhatsApp Message Template
              </label>
              <textarea
                rows={4}
                disabled={!canEdit}
                value={waCfg.message_template}
                onChange={(e) =>
                  patchWhatsappConfig({ message_template: e.target.value })
                }
                className={`${inputClass} font-mono text-xs`}
              />
              <p className="mt-1 text-[11px] text-[#557a90]">
                Tokens: <code>{'{customer_name}'}</code>, <code>{'{document_type}'}</code>,{' '}
                <code>{'{document_number}'}</code>, <code>{'{order_number}'}</code>,{' '}
                <code>{'{company_name}'}</code>, <code>{'{summary}'}</code>, <code>{'{pdf_line}'}</code>
              </p>
            </div>

            {canEdit && (
              <div className="flex items-center justify-between pt-2">
                <p className="text-xs text-[#557a90]">
                  {form.updater
                    ? `Last updated by ${form.updater.name}`
                    : 'Every change is recorded in the audit log.'}
                </p>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#0a3654] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0e4d73] disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Company Settings'}
                </button>
              </div>
            )}
          </section>
        </form>
      )}
    </AppShell>
  );
}
