'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AppShell, RoleBadge } from '@/components/app-shell';
import { useAuth } from '@/components/auth-provider';
import {
  InvoiceAgeingCard,
  MonthlyTrendChart,
  PipelineAndSourcingCard,
  StockDonutChart,
  TopMaterialsCard,
} from '@/components/dashboard/charts';
import { DashboardGlobalSearch } from '@/components/global-search';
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
  const currency = activeSettings?.currency ?? 'RWF';
  const analytics = overview?.analytics;

  return (
    <AppShell
      title="Dashboard"
      subtitle="Live yard stock, rental flow, receivables & operational exceptions"
    >
      <div className="space-y-5">
        {loadError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {loadError}
          </div>
        )}

        <DashboardGlobalSearch />

        {/* Row 1 — 4 Daily Questions KPI Strip */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-[#cbe2ee] bg-white p-4 sm:p-5">
            <p className="text-[11px] font-mono uppercase tracking-wider text-[#557a90]">
              Q1 · Available Stock
            </p>
            <p className="mt-1.5 font-mono text-2xl sm:text-3xl font-semibold tracking-tight text-[#082e49] tabular-nums">
              {overview ? overview.stats.total_available_units.toLocaleString() : '—'}
            </p>
            <p className="mt-1 text-xs text-[#557a90]">
              {overview
                ? `${overview.stats.low_stock_materials_count} low stock · ${overview.stats.total_damaged_units} dmg/repair`
                : 'Loading...'}
            </p>
          </div>

          <div className="rounded-xl border border-[#cbe2ee] bg-white p-4 sm:p-5">
            <p className="text-[11px] font-mono uppercase tracking-wider text-[#557a90]">
              Q2 · Active Rentals
            </p>
            <p className="mt-1.5 font-mono text-2xl sm:text-3xl font-semibold tracking-tight text-[#082e49] tabular-nums">
              {overview ? overview.stats.active_orders_count : '—'}
            </p>
            <p className="mt-1 text-xs text-[#557a90]">
              {overview
                ? `${overview.stats.mixed_orders_count} mixed · ${(overview.stats.total_out_units ?? 0).toLocaleString()} out on site`
                : 'Loading...'}
            </p>
          </div>

          <div className="rounded-xl border border-[#cbe2ee] bg-white p-4 sm:p-5">
            <p className="text-[11px] font-mono uppercase tracking-wider text-[#557a90]">
              Q3 · Due Returns
            </p>
            <p
              className={`mt-1.5 font-mono text-2xl sm:text-3xl font-semibold tracking-tight tabular-nums ${
                (overview?.stats.overdue_returns_count ?? 0) > 0
                  ? 'text-rose-700'
                  : 'text-[#082e49]'
              }`}
            >
              {overview ? (overview.stats.pending_returns_count ?? 0) : '—'}
            </p>
            <p className="mt-1 text-xs text-[#557a90]">
              {overview
                ? `${overview.stats.overdue_returns_count ?? 0} overdue · ${overview.stats.unread_notifications_count ?? 0} alerts`
                : 'Loading...'}
            </p>
          </div>

          {hasPermission('manage_invoices') ? (
            <div className="rounded-xl border border-[#cbe2ee] bg-white p-4 sm:p-5">
              <p className="text-[11px] font-mono uppercase tracking-wider text-[#557a90]">
                Q4 · Receivables
              </p>
              <p className="mt-1.5 font-mono text-xl sm:text-2xl font-semibold tracking-tight text-[#082e49] tabular-nums">
                {overview
                  ? `${(overview.stats.outstanding_balance ?? 0).toLocaleString()} ${currency}`
                  : '—'}
              </p>
              <p className="mt-1 text-xs text-[#557a90]">
                {overview
                  ? `${overview.stats.overdue_invoices_count ?? 0} overdue · ${(overview.stats.collected_revenue ?? 0).toLocaleString()} paid`
                  : 'Loading...'}
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-[#cbe2ee] bg-white p-4 sm:p-5">
              <p className="text-[11px] font-mono uppercase tracking-wider text-[#557a90]">
                Active Staff
              </p>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <span className="font-mono text-2xl sm:text-3xl font-semibold tracking-tight text-[#082e49] tabular-nums">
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

        {/* Row 2 — Primary Bar & Donut Visualizations */}
        {analytics && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-8">
              <MonthlyTrendChart
                data={analytics.revenue_trend}
                canSeeFinance={analytics.can_see_finance}
                currency={currency}
              />
            </div>
            <div className="lg:col-span-4">
              <StockDonutChart stockHealth={analytics.stock_health} />
            </div>
          </section>
        )}

        {/* Row 3 — Ageing, Order Pipeline & Demand */}
        {analytics && (
          <section
            className={`grid grid-cols-1 gap-5 ${
              analytics.invoice_ageing ? 'lg:grid-cols-3' : 'lg:grid-cols-2'
            }`}
          >
            {analytics.invoice_ageing && (
              <InvoiceAgeingCard ageing={analytics.invoice_ageing} currency={currency} />
            )}
            <PipelineAndSourcingCard
              pipeline={analytics.order_pipeline}
              sourcingMix={analytics.sourcing_mix}
            />
            <TopMaterialsCard materials={analytics.top_materials} />
          </section>
        )}

        {/* Row 4 — Live Returns / Alerts Queue & Audit Feed */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 rounded-xl border border-[#cbe2ee] bg-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-[#082e49]">
                  Upcoming &amp; Overdue Returns
                </h2>
                <p className="text-xs text-[#557a90]">Orders currently on site awaiting check-in</p>
              </div>
              <Link href="/returns" className="text-xs font-medium text-[#0f766e] hover:underline">
                Returns →
              </Link>
            </div>

            {!analytics ? (
              <p className="text-xs text-[#557a90]">Loading return schedule...</p>
            ) : analytics.due_returns_preview.length === 0 ? (
              <p className="rounded-lg border border-[#e1f0f8] bg-[#f7fbfe] px-3.5 py-4 text-center text-xs text-[#557a90]">
                No dispatched equipment waiting for return.
              </p>
            ) : (
              <div className="divide-y divide-[#e1f0f8]">
                {analytics.due_returns_preview.map((item) => (
                  <div
                    key={item.id}
                    className="py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-mono font-semibold text-[#0a3654]">
                        {item.order_number}{' '}
                        <span className="font-sans font-medium text-[#082e49]">
                          · {item.customer_name}
                        </span>
                      </p>
                      <p className="font-mono text-[11px] text-[#557a90]">
                        Due {item.expected_return_date}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                        item.is_overdue
                          ? 'border-rose-200 bg-rose-50 text-rose-700'
                          : 'border-amber-200 bg-amber-50 text-amber-800'
                      }`}
                    >
                      {item.days_delta < 0
                        ? `${Math.abs(item.days_delta)}d overdue`
                        : item.days_delta === 0
                          ? 'Due today'
                          : `In ${item.days_delta}d`}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {analytics && analytics.alerts_preview.length > 0 && (
              <div className="border-t border-[#e1f0f8] pt-3 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-[#557a90]">
                    Priority Operational Alerts
                  </p>
                  {hasPermission('view_management_control') && (
                    <Link
                      href="/control"
                      className="text-[11px] font-medium text-[#0f766e] hover:underline"
                    >
                      Control Center →
                    </Link>
                  )}
                </div>
                <div className="space-y-1.5">
                  {analytics.alerts_preview.slice(0, 3).map((al) => (
                    <Link
                      key={al.id}
                      href={al.action_href ?? '/dashboard'}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#e1f0f8] bg-[#f7fbfe] px-3 py-2 text-xs hover:border-[#0d9488] transition-colors"
                    >
                      <span className="truncate font-medium text-[#082e49]">{al.title}</span>
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          al.severity === 'critical'
                            ? 'bg-rose-50 text-rose-700'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {al.category_label}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-6 rounded-xl border border-[#cbe2ee] bg-white p-5 flex flex-col justify-between space-y-4">
            <div>
              <div className="flex items-center justify-between mb-3">
                <div>
                  <h2 className="text-sm font-semibold text-[#082e49]">Recent Activity</h2>
                  <p className="text-xs text-[#557a90]">Live staff actions &amp; audit trace</p>
                </div>
                {hasPermission('view_audit_logs') && (
                  <Link
                    href="/settings/audit-logs"
                    className="text-xs font-medium text-[#0f766e] hover:underline"
                  >
                    View all →
                  </Link>
                )}
              </div>

              {!hasPermission('view_audit_logs') ? (
                <p className="text-xs text-[#557a90]">
                  Audit logs are visible to Administrators and Managers.
                </p>
              ) : overview && overview.recent_activity.length > 0 ? (
                <ul className="divide-y divide-[#e1f0f8]">
                  {overview.recent_activity.slice(0, 5).map((entry) => (
                    <li
                      key={entry.id}
                      className="py-2.5 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-[#082e49]">
                          {entry.summary}
                        </p>
                        <p className="text-[11px] text-[#557a90]">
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
                <p className="text-xs text-[#557a90]">No activity recorded yet.</p>
              )}
            </div>

            {activeSettings && (
              <div className="border-t border-[#e1f0f8] pt-3 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="font-mono uppercase text-[#557a90]">
                  {activeSettings.currency} · VAT {activeSettings.tax_rate}% · Terms{' '}
                  {activeSettings.default_payment_terms_days}d
                </span>
                <div className="flex flex-wrap gap-1.5 font-mono text-[#082e49]">
                  {[
                    activeSettings.order_prefix,
                    activeSettings.proforma_prefix,
                    activeSettings.packlist_prefix,
                    activeSettings.delivery_note_prefix,
                    activeSettings.return_prefix,
                    activeSettings.invoice_prefix,
                    activeSettings.receipt_prefix,
                  ].map((pfx) => (
                    <span
                      key={pfx}
                      className="rounded border border-[#e1f0f8] bg-[#f7fbfe] px-1.5 py-0.5 text-[10px]"
                    >
                      {pfx}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
