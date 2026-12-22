'use client';

import { FormEvent, useEffect, useState } from 'react';
import { AppShell } from '@/components/app-shell';
import { useAuth } from '@/components/auth-provider';
import { ApiError, apiRequest } from '@/lib/api';
import type { CompanySettings } from '@/lib/types';

export default function CompanySettingsPage() {
  const { user, companySettings, setCompanySettings, hasPermission } = useAuth();
  const canEdit = hasPermission('manage_company_settings');

  const [form, setForm] = useState<CompanySettings | null>(companySettings);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;

    apiRequest<{ company_settings: CompanySettings }>('/company-settings')
      .then((res) => {
        setForm(res.company_settings);
        setCompanySettings(res.company_settings);
      })
      .catch((err: Error) => setError(err.message));
  }, [user, setCompanySettings]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!form || !canEdit) return;

    setSaving(true);
    setMessage(null);
    setError(null);

    try {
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
          document_footer_notes: form.document_footer_notes,
        },
      });

      setForm(response.company_settings);
      setCompanySettings(response.company_settings);
      setMessage('Company settings saved and logged to the audit trail.');
    } catch (err) {
      if (err instanceof ApiError) {
        const firstErr = err.errors ? Object.values(err.errors)[0]?.[0] : undefined;
        setError(firstErr ?? err.message);
      } else {
        setError('Unable to save company settings.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      title="Company Settings & Operating Rules"
      subtitle="Configure company identity, currency, document prefixes, and rental workflow rules."
    >
      {!form ? (
        <div className="rounded-xl border border-[#dfe3dc] bg-white p-8 text-sm text-zinc-500">
          Loading company configuration...
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6">
          {!canEdit && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              Read-only view: only an <strong>Administrator</strong> can modify company
              settings and operating rules.
            </div>
          )}

          {message && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
              {message}
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {error}
            </div>
          )}

          <section className="rounded-xl border border-[#dfe3dc] bg-white p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#14181b]">
              Company Identity &amp; Tax Details
            </h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Display Company Name
                </label>
                <input
                  type="text"
                  required
                  disabled={!canEdit}
                  value={form.company_name}
                  onChange={(e) => setForm({ ...form, company_name: e.target.value })}
                  className="w-full rounded-lg border border-[#d6dbd2] px-3 py-2 text-sm disabled:bg-zinc-50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Legal Name
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.legal_name ?? ''}
                  onChange={(e) => setForm({ ...form, legal_name: e.target.value })}
                  className="w-full rounded-lg border border-[#d6dbd2] px-3 py-2 text-sm disabled:bg-zinc-50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Tax / TIN Number
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.tax_id ?? ''}
                  onChange={(e) => setForm({ ...form, tax_id: e.target.value })}
                  className="w-full rounded-lg border border-[#d6dbd2] px-3 py-2 text-sm disabled:bg-zinc-50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Operations Email
                </label>
                <input
                  type="email"
                  disabled={!canEdit}
                  value={form.email ?? ''}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full rounded-lg border border-[#d6dbd2] px-3 py-2 text-sm disabled:bg-zinc-50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Phone
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.phone ?? ''}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full rounded-lg border border-[#d6dbd2] px-3 py-2 text-sm disabled:bg-zinc-50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Office / Yard Address
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={form.address ?? ''}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full rounded-lg border border-[#d6dbd2] px-3 py-2 text-sm disabled:bg-zinc-50"
                />
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-[#dfe3dc] bg-white p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#14181b]">
              Financial Defaults &amp; Document Numbering
            </h2>
            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Currency Code (e.g. RWF, USD)
                </label>
                <input
                  type="text"
                  required
                  maxLength={10}
                  disabled={!canEdit}
                  value={form.currency}
                  onChange={(e) => setForm({ ...form, currency: e.target.value })}
                  className="w-full rounded-lg border border-[#d6dbd2] px-3 py-2 font-mono text-sm uppercase disabled:bg-zinc-50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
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
                  className="w-full rounded-lg border border-[#d6dbd2] px-3 py-2 font-mono text-sm disabled:bg-zinc-50"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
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
                  className="w-full rounded-lg border border-[#d6dbd2] px-3 py-2 font-mono text-sm disabled:bg-zinc-50"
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
                  <label className="block text-[11px] font-medium text-zinc-600 mb-1">
                    {label}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={20}
                    disabled={!canEdit}
                    value={form[field]}
                    onChange={(e) => setForm({ ...form, [field]: e.target.value })}
                    className="w-full rounded-lg border border-[#d6dbd2] px-2.5 py-1.5 font-mono text-xs disabled:bg-zinc-50"
                  />
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-xl border border-[#dfe3dc] bg-white p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#14181b]">
              Rental Operating Rules (System Analysis §10)
            </h2>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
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
                  className="w-full rounded-lg border border-[#d6dbd2] bg-white px-3 py-2 text-sm disabled:bg-zinc-50"
                >
                  <option value="confirmed">On Customer Confirmation</option>
                  <option value="proforma">On Proforma Issue</option>
                  <option value="manual">On Manager Approval</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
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
                  className="w-full rounded-lg border border-[#d6dbd2] bg-white px-3 py-2 text-sm disabled:bg-zinc-50"
                >
                  <option value="both">Both Prorated Days &amp; Fixed Override</option>
                  <option value="prorated_days">Custom Day Count (Prorated)</option>
                  <option value="fixed_override">Negotiated Fixed Total</option>
                </select>
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-sm text-zinc-800">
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
                className="h-4 w-4 rounded border-zinc-300 text-amber-600 focus:ring-amber-500"
              />
              <span>
                Allow supplier-rented quantities to be delivered directly to customer job
                sites (as well as through NEXUS yard)
              </span>
            </label>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Default Document Footer Notes
              </label>
              <textarea
                rows={3}
                disabled={!canEdit}
                value={form.document_footer_notes ?? ''}
                onChange={(e) =>
                  setForm({ ...form, document_footer_notes: e.target.value })
                }
                placeholder="Payment instructions, return conditions, or site delivery terms..."
                className="w-full rounded-lg border border-[#d6dbd2] px-3 py-2 text-sm disabled:bg-zinc-50"
              />
            </div>

            {canEdit && (
              <div className="flex items-center justify-between pt-2">
                <p className="text-xs text-zinc-500">
                  {form.updater
                    ? `Last updated by ${form.updater.name}`
                    : 'Every change is recorded in the audit log.'}
                </p>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#13171a] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#232a30] disabled:opacity-60 transition-colors cursor-pointer"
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
