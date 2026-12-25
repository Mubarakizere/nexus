'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AppShell, RoleBadge } from '@/components/app-shell';
import { DashboardGlobalSearch } from '@/components/global-search';
import { useAuth } from '@/components/auth-provider';
import { apiRequest } from '@/lib/api';
import type { FoundationOverview } from '@/lib/types';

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
      title="Dashboard"
      actions={
        <div className="flex items-center gap-2">
          {hasPermission('view_management_control') && (
            <Link
              href="/control"
              className="rounded-lg border border-[#cbe2ee] bg-white px-3 py-1.5 text-xs font-semibold text-[#0a3654] hover:border-[#0d9488] transition-colors"
            >
              Control Center
            </Link>
          )}
          <Link
            href="/inventory"
            className="rounded-lg bg-[#14b8a6] px-3 py-1.5 text-xs font-semibold text-[#04282b] hover:bg-[#2dd4bf] transition-colors"
          >
            Inventory
          </Link>
          {hasPermission('manage_users') && (
            <Link
              href="/settings/users"
              className="rounded-lg bg-[#0a3654] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0e4d73] transition-colors"
            >
              Users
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

        <DashboardGlobalSearch />

        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-[#cbe2ee] bg-white p-5">
            <p className="text-xs font-mono uppercase tracking-wider text-[#557a90]">
              Q1 · Available Stock
            </p>
            <p className="mt-2 text-2xl sm:text-3xl font-semibold tracking-tight text-[#082e49]">
              {overview ? overview.stats.total_available_units.toLocaleString() : '—'}
            </p>
            <p className="mt-1 text-xs text-[#557a90]">
              {overview
                ? `${overview.stats.low_stock_materials_count} low stock · ${overview.stats.total_damaged_units} dmg/repair`
                : 'Loading...'}
            </p>
          </div>

          <div className="rounded-xl border border-[#cbe2ee] bg-white p-5">
            <p className="text-xs font-mono uppercase tracking-wider text-[#557a90]">
              Q2 · Active Rentals
            </p>
            <p className="mt-2 text-2xl sm:text-3xl font-semibold tracking-tight text-[#082e49]">
              {overview ? overview.stats.active_orders_count : '—'}
            </p>
            <p className="mt-1 text-xs text-[#557a90]">
              {overview
                ? `${overview.stats.mixed_orders_count} mixed · ${(overview.stats.total_out_units ?? 0).toLocaleString()} out on site`
                : 'Loading...'}
            </p>
          </div>

          <div className="rounded-xl border border-[#cbe2ee] bg-white p-5">
            <p className="text-xs font-mono uppercase tracking-wider text-[#557a90]">
              Q3 · Due Returns
            </p>
            <p
              className={`mt-2 text-2xl sm:text-3xl font-semibold tracking-tight ${
                (overview?.stats.overdue_returns_count ?? 0) > 0
                  ? 'text-rose-700'
                  : 'text-[#082e49]'
              }`}
            >
              {overview ? (overview.stats.pending_returns_count ?? 0) : '—'}
            </p>
            <p className="mt-1 text-xs text-[#557a90]">
              {overview
                ? `${overview.stats.overdue_returns_count ?? 0} overdue · ${overview.stats.unread_notifications_count ?? 0} unread alerts`
                : 'Loading...'}
            </p>
          </div>

          {hasPermission('manage_invoices') ? (
            <div className="rounded-xl border border-[#cbe2ee] bg-white p-5">
              <p className="text-xs font-mono uppercase tracking-wider text-[#557a90]">
                Q4 · Receivables
              </p>
              <p className="mt-2 text-xl sm:text-2xl font-semibold tracking-tight text-[#082e49]">
                {overview
                  ? `${(overview.stats.outstanding_balance ?? 0).toLocaleString()} ${activeSettings?.currency ?? 'RWF'}`
                  : '—'}
              </p>
              <p className="mt-1 text-xs text-[#557a90]">
                {overview
                  ? `${overview.stats.overdue_invoices_count ?? 0} overdue INV- · ${(overview.stats.collected_revenue ?? 0).toLocaleString()} paid`
                  : 'Loading...'}
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-[#cbe2ee] bg-white p-5">
              <p className="text-xs font-mono uppercase tracking-wider text-[#557a90]">
                Staff &amp; Rules
              </p>
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#082e49]">
                  {overview ? overview.stats.active_users : '—'}
                </span>
                {user && <RoleBadge role={user.role} label={user.role_label} />}
              </div>
              <p className="mt-1 text-xs text-[#557a90]">
                {overview ? `${overview.stats.suppliers_count} active suppliers` : 'Loading...'}
              </p>
            </div>
          )}
        </section>

        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 rounded-xl border border-[#cbe2ee] bg-white p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#082e49]">Quick Access</h2>
              <Link
                href="/settings/company"
                className="text-xs font-medium text-[#0f766e] hover:underline"
              >
                Settings
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <Link
                href="/inventory"
                className="rounded-lg border border-[#d6eaf5] bg-[#f4fafe] px-3.5 py-3 text-xs font-semibold text-[#082e49] hover:border-[#0d9488] transition-colors"
              >
                Materials &amp; Stock →
              </Link>
              <Link
                href="/suppliers"
                className="rounded-lg border border-[#d6eaf5] bg-[#f4fafe] px-3.5 py-3 text-xs font-semibold text-[#082e49] hover:border-[#0d9488] transition-colors"
              >
                Suppliers &amp; Yards →
              </Link>
              <Link
                href="/customers"
                className="rounded-lg border border-[#d6eaf5] bg-[#f4fafe] px-3.5 py-3 text-xs font-semibold text-[#082e49] hover:border-[#0d9488] transition-colors"
              >
                Customers &amp; Sites →
              </Link>
              <Link
                href="/rates?tab=availability"
                className="rounded-lg border border-[#d6eaf5] bg-[#f4fafe] px-3.5 py-3 text-xs font-semibold text-[#082e49] hover:border-[#0d9488] transition-colors"
              >
                Rates &amp; Availability →
              </Link>
              <Link
                href="/orders"
                className="rounded-lg border border-[#d6eaf5] bg-[#f4fafe] px-3.5 py-3 text-xs font-semibold text-[#082e49] hover:border-[#0d9488] transition-colors"
              >
                Rental Orders →
              </Link>
              <Link
                href="/dispatch"
                className="rounded-lg border border-[#d6eaf5] bg-[#f4fafe] px-3.5 py-3 text-xs font-semibold text-[#082e49] hover:border-[#0d9488] transition-colors"
              >
                Dispatch &amp; Notes →
              </Link>
              <Link
                href="/returns"
                className="rounded-lg border border-[#d6eaf5] bg-[#f4fafe] px-3.5 py-3 text-xs font-semibold text-[#082e49] hover:border-[#0d9488] transition-colors"
              >
                Returns &amp; Closing →
              </Link>
              <Link
                href="/invoices"
                className="rounded-lg border border-[#d6eaf5] bg-[#f4fafe] px-3.5 py-3 text-xs font-semibold text-[#082e49] hover:border-[#0d9488] transition-colors"
              >
                Invoices &amp; Receipts →
              </Link>
              {hasPermission('view_management_control') && (
                <Link
                  href="/control"
                  className="rounded-lg border border-[#d6eaf5] bg-[#f4fafe] px-3.5 py-3 text-xs font-semibold text-[#082e49] hover:border-[#0d9488] transition-colors"
                >
                  Control Center →
                </Link>
              )}
              {hasPermission('view_reports') && (
                <Link
                  href="/reports"
                  className="rounded-lg border border-[#d6eaf5] bg-[#f4fafe] px-3.5 py-3 text-xs font-semibold text-[#082e49] hover:border-[#0d9488] transition-colors"
                >
                  7 Reports &amp; CSV →
                </Link>
              )}
              {hasPermission('manage_users') && (
                <Link
                  href="/settings/users"
                  className="rounded-lg border border-[#d6eaf5] bg-[#f4fafe] px-3.5 py-3 text-xs font-semibold text-[#082e49] hover:border-[#0d9488] transition-colors"
                >
                  Users &amp; Roles →
                </Link>
              )}
              {hasPermission('view_audit_logs') && (
                <Link
                  href="/settings/audit-logs"
                  className="rounded-lg border border-[#d6eaf5] bg-[#f4fafe] px-3.5 py-3 text-xs font-semibold text-[#082e49] hover:border-[#0d9488] transition-colors"
                >
                  Audit Log →
                </Link>
              )}
            </div>

            {activeSettings && (
              <div className="pt-2 border-t border-[#e1f0f8]">
                <p className="text-xs font-mono uppercase text-[#557a90] mb-2.5">
                  Document Prefixes
                </p>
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
                      className="rounded-md border border-[#e1f0f8] bg-[#f7fbfe] px-2 py-1.5"
                    >
                      <p className="text-[10px] text-[#557a90]">{label}</p>
                      <p className="font-mono text-xs font-semibold text-[#082e49]">
                        {prefix}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-7 rounded-xl border border-[#cbe2ee] bg-white p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-[#082e49]">Recent Activity</h2>
              {hasPermission('view_audit_logs') && (
                <Link
                  href="/settings/audit-logs"
                  className="text-xs font-medium text-[#0f766e] hover:underline"
                >
                  View all
                </Link>
              )}
            </div>

            {!hasPermission('view_audit_logs') ? (
              <p className="text-sm text-[#557a90]">
                Activity logs are restricted to Administrators and Managers.
              </p>
            ) : overview && overview.recent_activity.length > 0 ? (
              <ul className="divide-y divide-[#e1f0f8]">
                {overview.recent_activity.map((entry) => (
                  <li
                    key={entry.id}
                    className="py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#082e49]">
                        {entry.summary}
                      </p>
                      <p className="text-xs text-[#557a90]">
                        <span className="font-mono text-[#0d9488]">{entry.action}</span>
                        {entry.actor ? ` · ${entry.actor.name}` : ''}
                      </p>
                    </div>
                    <time className="shrink-0 font-mono text-[11px] text-[#557a90]">
                      {new Date(entry.created_at).toLocaleDateString()}
                    </time>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-[#557a90]">No activity yet.</p>
            )}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
