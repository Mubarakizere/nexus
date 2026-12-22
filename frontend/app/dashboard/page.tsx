'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AppShell, RoleBadge } from '@/components/app-shell';
import { useAuth } from '@/components/auth-provider';
import { apiRequest } from '@/lib/api';
import type { FoundationOverview } from '@/lib/types';

const DAILY_QUESTIONS = [
  {
    number: '01',
    question: 'What materials are available for the dates a customer needs?',
    target: 'Day 2–3 · Catalogue, Owned Stock & Date Availability',
  },
  {
    number: '02',
    question: 'Which materials are NEXUS-owned and which are rented from a supplier?',
    target: 'Day 4 · Mixed-Source Order Allocations',
  },
  {
    number: '03',
    question: 'What has been sent to each job, and what is due back?',
    target: 'Day 5–6 · Packlists, Delivery Notes & Returns',
  },
  {
    number: '04',
    question: 'What has been charged, paid, or remains outstanding?',
    target: 'Day 7–9 · Final Invoices, Receipts & Ageing Reports',
  },
];

const ROADMAP_STEPS = [
  { day: 'Day 1', label: 'Foundation, Auth, Roles & Settings', status: 'done' },
  { day: 'Day 2', label: 'Catalogue, Suppliers & Owned Stock', status: 'done' },
  { day: 'Day 3', label: 'Customers, Rates & Availability', status: 'next' },
  { day: 'Day 4', label: 'Rental Orders & Mixed Sourcing', status: 'pending' },
  { day: 'Day 5', label: 'Proforma, Packlist & Dispatch', status: 'pending' },
  { day: 'Day 6', label: 'Return Inspections & Closing', status: 'pending' },
  { day: 'Day 7', label: 'Final Invoices & Payments', status: 'pending' },
  { day: 'Day 8', label: 'Control Center & Notifications', status: 'pending' },
  { day: 'Day 9', label: '7 Management Reports', status: 'pending' },
  { day: 'Day 10', label: 'QA, Pilot Dataset & Rollout', status: 'pending' },
];

export default function DashboardPage() {
  const { user, companySettings, hasPermission } = useAuth();
  const [overview, setOverview] = useState<FoundationOverview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;

    apiRequest<FoundationOverview>('/foundation/overview')
      .then((data) => {
        if (!cancelled) {
          setOverview(data);
        }
      })
      .catch((err: Error) => {
        if (!cancelled) {
          setLoadError(err.message);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [user]);

  const activeSettings = overview?.company_settings ?? companySettings;

  return (
    <AppShell
      title="Operations Workspace"
      subtitle="Live overview of inventory readiness, staff access, and billing rules."
      actions={
        <div className="flex items-center gap-2">
          <Link
            href="/inventory"
            className="rounded-lg bg-[#14b8a6] px-3 py-1.5 text-xs font-semibold text-[#04282b] hover:bg-[#2dd4bf] transition-colors"
          >
            Open Inventory
          </Link>
          {hasPermission('manage_users') && (
            <Link
              href="/settings/users"
              className="rounded-lg bg-[#0a3654] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0e4d73] transition-colors"
            >
              Manage Staff
            </Link>
          )}
        </div>
      }
    >
      <div className="space-y-6">
        {loadError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {loadError}
          </div>
        )}

        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="rounded-xl border border-[#cbe2ee] bg-white p-5">
            <p className="text-xs font-mono uppercase tracking-wider text-[#557a90]">
              Available Yard Units
            </p>
            <p className="mt-2 text-3xl font-semibold tracking-tight text-[#082e49]">
              {overview ? overview.stats.total_available_units.toLocaleString() : '—'}
            </p>
            <p className="mt-1 text-xs text-[#557a90]">
              {overview
                ? `${overview.stats.active_materials_count} active materials across ${overview.stats.locations_count} yards`
                : 'Loading inventory totals...'}
            </p>
          </div>

          <div className="rounded-xl border border-[#cbe2ee] bg-white p-5">
            <p className="text-xs font-mono uppercase tracking-wider text-[#557a90]">
              Low Stock &amp; Repairs
            </p>
            <p className="mt-2 text-3xl font-semibold tracking-tight text-[#082e49]">
              {overview ? overview.stats.low_stock_materials_count : '—'}
            </p>
            <p className="mt-1 text-xs text-[#557a90]">
              {overview
                ? `${overview.stats.total_damaged_units} units damaged / under repair · ${overview.stats.suppliers_count} suppliers`
                : 'Checking thresholds...'}
            </p>
          </div>

          <div className="rounded-xl border border-[#cbe2ee] bg-white p-5">
            <p className="text-xs font-mono uppercase tracking-wider text-[#557a90]">
              Billing &amp; Tax Profile
            </p>
            <p className="mt-2 text-3xl font-semibold tracking-tight text-[#082e49]">
              {activeSettings?.currency ?? 'RWF'}
            </p>
            <p className="mt-1 text-xs text-[#557a90]">
              Tax rate {activeSettings?.tax_rate ?? 0}% · Terms{' '}
              {activeSettings?.default_payment_terms_days ?? 14} days
            </p>
          </div>

          <div className="rounded-xl border border-[#cbe2ee] bg-white p-5">
            <p className="text-xs font-mono uppercase tracking-wider text-[#557a90]">
              Staff &amp; Audit Events
            </p>
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="text-3xl font-semibold tracking-tight text-[#082e49]">
                {overview ? overview.stats.active_users : '—'}
              </span>
              {user && <RoleBadge role={user.role} label={user.role_label} />}
            </div>
            <p className="mt-1 text-xs text-[#557a90]">
              {overview
                ? `${overview.stats.audit_events_count} audit events logged`
                : 'Loading staff metrics...'}
            </p>
          </div>
        </section>

        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-xl border border-[#cbe2ee] bg-white p-6">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-base font-semibold text-[#082e49]">
                  Four Daily Questions NEXUS Answers
                </h2>
                <p className="text-xs text-[#557a90]">
                  Core operational requirements from the system analysis
                </p>
              </div>
              <span className="rounded-full bg-[#14b8a6]/15 px-2.5 py-1 text-xs font-medium text-[#0f766e]">
                10-Day Target
              </span>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              {DAILY_QUESTIONS.map((item) => (
                <div
                  key={item.number}
                  className="rounded-lg border border-[#d6eaf5] bg-[#f4fafe] p-4"
                >
                  <span className="font-mono text-xs font-semibold text-[#0d9488]">
                    Q{item.number}
                  </span>
                  <p className="mt-1 text-sm font-medium text-[#082e49]">
                    {item.question}
                  </p>
                  <p className="mt-2 text-xs text-[#557a90]">{item.target}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 rounded-xl border border-[#cbe2ee] bg-white p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#082e49]">
                Active Rules &amp; Document Prefixes
              </h2>
              <Link
                href="/settings/company"
                className="text-xs font-medium text-[#0f766e] hover:underline"
              >
                {hasPermission('manage_company_settings') ? 'Edit settings' : 'View'}
              </Link>
            </div>

            {activeSettings && (
              <>
                <div className="grid grid-cols-4 gap-2 text-center">
                  {[
                    ['Order', activeSettings.order_prefix],
                    ['Proforma', activeSettings.proforma_prefix],
                    ['Packlist', activeSettings.packlist_prefix],
                    ['Delivery', activeSettings.delivery_note_prefix],
                    ['Return', activeSettings.return_prefix],
                    ['Invoice', activeSettings.invoice_prefix],
                    ['Receipt', activeSettings.receipt_prefix],
                  ].map(([label, prefix]) => (
                    <div
                      key={label}
                      className="rounded-lg border border-[#d6eaf5] bg-[#f4fafe] px-2 py-2"
                    >
                      <p className="text-[10px] uppercase text-[#557a90]">{label}</p>
                      <p className="mt-0.5 font-mono text-xs font-semibold text-[#082e49]">
                        {prefix}
                      </p>
                    </div>
                  ))}
                </div>

                <dl className="divide-y divide-[#e1f0f8] text-sm">
                  <div className="py-2 flex items-center justify-between">
                    <dt className="text-[#557a90]">Reservation trigger</dt>
                    <dd className="font-mono text-xs font-medium text-[#082e49]">
                      {activeSettings.reservation_trigger}
                    </dd>
                  </div>
                  <div className="py-2 flex items-center justify-between">
                    <dt className="text-[#557a90]">Custom rate mode</dt>
                    <dd className="font-mono text-xs font-medium text-[#082e49]">
                      {activeSettings.custom_rate_mode}
                    </dd>
                  </div>
                  <div className="py-2 flex items-center justify-between">
                    <dt className="text-[#557a90]">Direct supplier delivery</dt>
                    <dd className="font-medium text-[#082e49]">
                      {activeSettings.allow_direct_supplier_delivery
                        ? 'Allowed'
                        : 'Via NEXUS yard only'}
                    </dd>
                  </div>
                </dl>
              </>
            )}
          </div>
        </section>

        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-6 rounded-xl border border-[#cbe2ee] bg-white p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-[#082e49]">
                10-Day Delivery Roadmap
              </h2>
              <span className="font-mono text-xs text-[#557a90]">2 / 10 Complete</span>
            </div>
            <div className="space-y-2">
              {ROADMAP_STEPS.map((step) => (
                <div
                  key={step.day}
                  className="flex items-center justify-between rounded-lg border border-[#e1f0f8] px-3 py-2 text-sm"
                >
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs font-semibold text-[#557a90] w-14">
                      {step.day}
                    </span>
                    <span
                      className={
                        step.status === 'done'
                          ? 'font-medium text-[#082e49]'
                          : 'text-[#3d637a]'
                      }
                    >
                      {step.label}
                    </span>
                  </div>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                      step.status === 'done'
                        ? 'bg-[#14b8a6]/15 text-[#0f766e]'
                        : step.status === 'next'
                          ? 'bg-[#0a3654]/10 text-[#0a3654]'
                          : 'bg-[#eef7fc] text-[#557a90]'
                    }`}
                  >
                    {step.status === 'done'
                      ? 'Complete'
                      : step.status === 'next'
                        ? 'Up Next'
                        : 'Planned'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6 rounded-xl border border-[#cbe2ee] bg-white p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-semibold text-[#082e49]">
                Recent Audit Activity
              </h2>
              {hasPermission('view_audit_logs') && (
                <Link
                  href="/settings/audit-logs"
                  className="text-xs font-medium text-[#0f766e] hover:underline"
                >
                  View full log
                </Link>
              )}
            </div>

            {!hasPermission('view_audit_logs') ? (
              <div className="rounded-lg border border-dashed border-[#bcd8e7] p-6 text-center text-sm text-[#557a90]">
                Audit logs are visible to Administrator and Manager roles.
              </div>
            ) : overview && overview.recent_activity.length > 0 ? (
              <ul className="divide-y divide-[#e1f0f8]">
                {overview.recent_activity.map((entry) => (
                  <li key={entry.id} className="py-3 flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#082e49]">
                        {entry.summary}
                      </p>
                      <p className="mt-0.5 text-xs text-[#557a90]">
                        <span className="font-mono text-[#0d9488]">{entry.action}</span>
                        {entry.actor ? ` · ${entry.actor.name}` : ''}
                      </p>
                    </div>
                    <time className="shrink-0 font-mono text-[11px] text-[#557a90]">
                      {new Date(entry.created_at).toLocaleString()}
                    </time>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-[#557a90]">No audit events recorded yet.</p>
            )}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
