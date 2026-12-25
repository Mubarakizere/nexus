'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AppShell } from '@/components/app-shell';
import { useAuth } from '@/components/auth-provider';
import { OrderDetailModal } from '@/components/orders/order-detail-modal';
import { useToast } from '@/components/toast-provider';
import { ApiError, apiRequest } from '@/lib/api';
import type { ControlCenterResponse, RentalOrderSummary } from '@/lib/types';

type ControlTab = 'documents' | 'returns' | 'suppliers' | 'billing';

function urgencyBadge(urgency: 'overdue' | 'due_soon' | 'upcoming', daysDelta: number) {
  if (urgency === 'overdue') {
    return (
      <span className="inline-flex rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">
        {Math.abs(daysDelta)}d Overdue
      </span>
    );
  }
  if (urgency === 'due_soon') {
    return (
      <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
        {daysDelta === 0 ? 'Due Today' : `Due in ${daysDelta}d`}
      </span>
    );
  }
  return (
    <span className="inline-flex rounded-full border border-[#cbe2ee] bg-[#eef7fc] px-2.5 py-0.5 text-[11px] font-semibold text-[#0a3654]">
      {daysDelta > 365 ? 'No Date' : `In ${daysDelta}d`}
    </span>
  );
}

export default function ControlCenterPage() {
  const { user, companySettings, hasPermission } = useAuth();
  const toast = useToast();

  const canAccess = hasPermission('view_management_control');
  const canManageOrders = hasPermission('manage_orders');

  const [tab, setTab] = useState<ControlTab>('documents');
  const [windowDays, setWindowDays] = useState<number>(7);
  const [search, setSearch] = useState('');
  const [reloadNonce, setReloadNonce] = useState(0);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [data, setData] = useState<ControlCenterResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);

  const [detailOrder, setDetailOrder] = useState<RentalOrderSummary | null>(null);
  const [loadingOrderId, setLoadingOrderId] = useState<number | null>(null);

  const currency = companySettings?.currency ?? 'RWF';
  const requestKey = `${windowDays}|${search.trim()}|${reloadNonce}|${canAccess}`;
  const loading = Boolean(user && canAccess && loadedKey !== requestKey);

  useEffect(() => {
    if (!user || !canAccess) return;
    let cancelled = false;

    const params = new URLSearchParams({ window_days: String(windowDays) });
    if (search.trim()) params.set('search', search.trim());

    apiRequest<ControlCenterResponse>(`/control-center?${params.toString()}`)
      .then((res) => {
        if (cancelled) return;
        setData(res);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof ApiError ? err.message : 'Unable to load control center.');
      })
      .finally(() => {
        if (!cancelled) setLoadedKey(requestKey);
      });

    return () => {
      cancelled = true;
    };
  }, [canAccess, requestKey, search, user, windowDays]);

  const openOrder = async (orderId: number) => {
    setLoadingOrderId(orderId);
    try {
      const res = await apiRequest<{ rental_order: RentalOrderSummary }>(
        `/rental-orders/${orderId}`
      );
      setDetailOrder(res.rental_order);
    } catch (err: unknown) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to open order.');
    } finally {
      setLoadingOrderId(null);
    }
  };

  const handleScanAlerts = async () => {
    setScanning(true);
    try {
      const res = await apiRequest<{ message: string }>('/notifications/scan', {
        method: 'POST',
      });
      toast.success(res.message);
      setReloadNonce((n) => n + 1);
    } catch (err: unknown) {
      toast.error(err instanceof ApiError ? err.message : 'Alert scan failed.');
    } finally {
      setScanning(false);
    }
  };

  const summary = data?.summary;
  const worklists = data?.worklists;

  return (
    <AppShell
      title="Control Center"
      subtitle="Live operations workbench — orders, documents, deadlines, stock & receivables"
      actions={
        <div className="flex items-center gap-2">
          {canAccess && (
            <button
              type="button"
              disabled={scanning}
              onClick={() => void handleScanAlerts()}
              className="rounded-lg bg-[#14b8a6] px-3 py-1.5 text-xs font-semibold text-[#04282b] hover:bg-[#2dd4bf] disabled:opacity-50 cursor-pointer"
            >
              {scanning ? 'Scanning...' : 'Scan Alerts'}
            </button>
          )}
          <Link
            href="/orders"
            className="rounded-lg border border-[#cbe2ee] bg-white px-3 py-1.5 text-xs font-medium text-[#0a3654] hover:border-[#0d9488]"
          >
            Orders
          </Link>
        </div>
      }
    >
      {!canAccess ? (
        <div className="rounded-xl border border-[#bcd8e7] bg-[#e1f0f8] p-6 text-sm text-[#082e49]">
          Management Control Center is restricted to Administrators and Managers.
        </div>
      ) : (
        <div className="space-y-5 print:hidden">
          {/* 4 Daily Questions KPI Strip */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl border border-[#cbe2ee] bg-white p-4 space-y-1">
              <p className="font-mono text-[10px] uppercase tracking-wider text-[#557a90]">
                Q1 · Yard &amp; Stock Exceptions
              </p>
              <p className="font-mono text-2xl font-bold text-[#082e49]">
                {summary ? summary.low_stock_count : '—'}{' '}
                <span className="text-xs font-normal text-[#557a90]">low stock items</span>
              </p>
              <p className="text-xs text-[#3d637a]">
                {summary
                  ? `${summary.available_units.toLocaleString()} free · ${summary.damaged_repair_units} dmg/repair · ${summary.lost_units} lost`
                  : 'Loading...'}
              </p>
            </div>

            <div className="rounded-xl border border-[#cbe2ee] bg-white p-4 space-y-1">
              <p className="font-mono text-[10px] uppercase tracking-wider text-[#557a90]">
                Q2 · Active Orders &amp; Docs
              </p>
              <p className="font-mono text-2xl font-bold text-[#082e49]">
                {summary ? summary.active_orders_count : '—'}{' '}
                <span className="text-xs font-normal text-[#557a90]">
                  active ({summary?.mixed_orders_count ?? 0} mixed)
                </span>
              </p>
              <p className="text-xs text-[#3d637a]">
                {summary
                  ? `${summary.pending_proformas_count} need PF- · ${summary.pending_packlists_count} need PK- · ${summary.draft_orders_count} drafts`
                  : 'Loading...'}
              </p>
            </div>

            <div className="rounded-xl border border-[#cbe2ee] bg-white p-4 space-y-1">
              <p className="font-mono text-[10px] uppercase tracking-wider text-[#557a90]">
                Q3 · Customer &amp; Supplier Deadlines
              </p>
              <p
                className={`font-mono text-2xl font-bold ${
                  summary &&
                  summary.overdue_customer_returns_count +
                    summary.overdue_supplier_returns_count >
                    0
                    ? 'text-rose-700'
                    : 'text-[#082e49]'
                }`}
              >
                {summary
                  ? summary.overdue_customer_returns_count +
                    summary.overdue_supplier_returns_count
                  : '—'}{' '}
                <span className="text-xs font-normal text-[#557a90]">overdue returns</span>
              </p>
              <p className="text-xs text-[#3d637a]">
                {summary
                  ? `${summary.due_soon_customer_returns_count} cust soon · ${summary.due_soon_supplier_returns_count} supp soon · ${summary.pending_dispatch_count} dispatch`
                  : 'Loading...'}
              </p>
            </div>

            <div className="rounded-xl border border-[#cbe2ee] bg-white p-4 space-y-1">
              <p className="font-mono text-[10px] uppercase tracking-wider text-[#557a90]">
                Q4 · Receivables &amp; Invoices
              </p>
              <p
                className={`font-mono text-xl font-bold ${
                  summary && summary.overdue_balance > 0 ? 'text-rose-700' : 'text-[#0a3654]'
                }`}
              >
                {summary
                  ? `${summary.outstanding_balance.toLocaleString()} ${currency}`
                  : '—'}
              </p>
              <p className="text-xs text-[#3d637a]">
                {summary
                  ? `${summary.overdue_invoices_count} overdue INV- · ${summary.orders_needing_final_invoice_count} need INV-`
                  : 'Loading...'}
              </p>
            </div>
          </section>

          {/* Workbench Filter Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#cbe2ee] pb-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setTab('documents')}
                className={`rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                  tab === 'documents'
                    ? 'bg-[#0a3654] text-white'
                    : 'border border-[#cbe2ee] bg-white text-[#3d637a] hover:border-[#0d9488]'
                }`}
              >
                Pending Orders &amp; Docs ({worklists?.pending_documents_and_drafts.length ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setTab('returns')}
                className={`rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                  tab === 'returns'
                    ? 'bg-[#0a3654] text-white'
                    : 'border border-[#cbe2ee] bg-white text-[#3d637a] hover:border-[#0d9488]'
                }`}
              >
                Customer Returns ({worklists?.customer_return_deadlines.length ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setTab('suppliers')}
                className={`rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                  tab === 'suppliers'
                    ? 'bg-[#0a3654] text-white'
                    : 'border border-[#cbe2ee] bg-white text-[#3d637a] hover:border-[#0d9488]'
                }`}
              >
                Supplier Deadlines ({worklists?.supplier_return_deadlines.length ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setTab('billing')}
                className={`rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                  tab === 'billing'
                    ? 'bg-[#0a3654] text-white'
                    : 'border border-[#cbe2ee] bg-white text-[#3d637a] hover:border-[#0d9488]'
                }`}
              >
                Billing &amp; Exceptions (
                {(worklists?.receivables_and_invoices.length ?? 0) +
                  (worklists?.stock_and_damage_exceptions.length ?? 0)}
                )
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={windowDays}
                onChange={(e) => setWindowDays(Number(e.target.value))}
                className="rounded-lg border border-[#bcd8e7] bg-white px-2.5 py-1.5 text-xs font-medium text-[#082e49]"
              >
                <option value={3}>Next 3 days</option>
                <option value={7}>Next 7 days</option>
                <option value={14}>Next 14 days</option>
                <option value={30}>Next 30 days</option>
              </select>

              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter order, client, supplier, INV-..."
                className="w-56 rounded-lg border border-[#bcd8e7] bg-white px-3 py-1.5 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {error}
            </div>
          )}

          {loading ? (
            <div className="rounded-xl border border-[#cbe2ee] bg-white p-8 text-center text-sm text-[#557a90]">
              Loading live control center snapshot...
            </div>
          ) : tab === 'documents' ? (
            <div className="rounded-xl border border-[#cbe2ee] bg-white overflow-hidden">
              {(worklists?.pending_documents_and_drafts.length ?? 0) === 0 ? (
                <p className="p-6 text-center text-sm text-[#557a90]">
                  All active orders have issued PF-/PK- documents and full dispatches.
                </p>
              ) : (
                <div className="divide-y divide-[#e1f0f8]">
                  {worklists?.pending_documents_and_drafts.map((row) => (
                    <div
                      key={row.id}
                      className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-[#f4fafe]"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-[#0a3654]">
                            {row.order_number}
                          </span>
                          <span className="rounded-full bg-[#eef7fc] border border-[#cbe2ee] px-2 py-0.5 text-[11px] font-semibold text-[#0a3654]">
                            {row.status_label}
                          </span>
                          {row.is_mixed_source && (
                            <span className="rounded-full bg-[#14b8a6]/15 px-2 py-0.5 text-[10px] font-semibold text-[#0f766e]">
                              Mixed
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#082e49] font-medium">
                          {row.customer_name}
                          {row.job_site_name ? ` · ${row.job_site_name}` : ''}
                        </p>
                        <div className="flex flex-wrap gap-1.5 pt-0.5">
                          {row.flags.map((flag, i) => (
                            <span
                              key={i}
                              className="rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-900"
                            >
                              {flag}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono text-xs font-semibold text-[#082e49]">
                          {row.total_amount.toLocaleString()} {row.currency}
                        </span>
                        <button
                          type="button"
                          disabled={loadingOrderId === row.id}
                          onClick={() => void openOrder(row.id)}
                          className="rounded-lg bg-[#0a3654] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0e4d73] cursor-pointer"
                        >
                          {loadingOrderId === row.id ? 'Loading...' : 'Inspect / Issue'}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : tab === 'returns' ? (
            <div className="rounded-xl border border-[#cbe2ee] bg-white overflow-hidden">
              {(worklists?.customer_return_deadlines.length ?? 0) === 0 ? (
                <p className="p-6 text-center text-sm text-[#557a90]">
                  No customer returns overdue or due within the selected {windowDays}-day window.
                </p>
              ) : (
                <div className="divide-y divide-[#e1f0f8]">
                  {worklists?.customer_return_deadlines.map((row) => (
                    <div
                      key={row.id}
                      className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-[#f4fafe]"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-bold text-[#0a3654]">
                            {row.order_number}
                          </span>
                          {urgencyBadge(row.urgency, row.days_delta)}
                          <span className="font-mono text-[11px] text-[#557a90]">
                            Expected: {row.expected_return_date}
                          </span>
                        </div>
                        <p className="text-xs font-medium text-[#082e49]">
                          {row.customer_name}
                          {row.customer_phone ? ` · ${row.customer_phone}` : ''}
                          {row.job_site_name ? ` · ${row.job_site_name}` : ''}
                        </p>
                        <p className="font-mono text-[11px] text-[#557a90]">
                          Outstanding on site: {row.remaining_to_return_qty} /{' '}
                          {row.dispatched_total_qty} units
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void openOrder(row.id)}
                          className="rounded-lg border border-[#bcd8e7] px-3 py-1.5 text-xs font-semibold text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
                        >
                          Inspect
                        </button>
                        <Link
                          href="/returns"
                          className="rounded-lg bg-[#14b8a6] px-3 py-1.5 text-xs font-semibold text-[#04282b] hover:bg-[#2dd4bf]"
                        >
                          Record Return
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : tab === 'suppliers' ? (
            <div className="rounded-xl border border-[#cbe2ee] bg-white overflow-hidden">
              {(worklists?.supplier_return_deadlines.length ?? 0) === 0 ? (
                <p className="p-6 text-center text-sm text-[#557a90]">
                  No supplier rental return deadlines pending in the next {windowDays} days.
                </p>
              ) : (
                <div className="divide-y divide-[#e1f0f8]">
                  {worklists?.supplier_return_deadlines.map((row) => (
                    <div
                      key={row.allocation_id}
                      className="p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-[#f4fafe]"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-sm text-[#082e49]">
                            {row.supplier_name}
                          </span>
                          {urgencyBadge(row.urgency, row.days_delta)}
                          <span className="font-mono text-[11px] text-[#557a90]">
                            Due: {row.supplier_return_due_date ?? 'Not set'}
                          </span>
                        </div>
                        <p className="text-xs text-[#3d637a]">
                          {row.remaining_supplier_return_qty} {row.unit} of{' '}
                          <strong>{row.material_name}</strong> ({row.material_code}) · Order{' '}
                          <span className="font-mono">{row.order_number}</span> ({row.customer_name})
                        </p>
                        <p className="text-[11px] text-[#557a90]">
                          {row.delivery_mode_label}
                          {row.supplier_phone ? ` · Tel: ${row.supplier_phone}` : ''}
                          {row.supplier_total_cost > 0
                            ? ` · Est. Supplier Cost: ${row.supplier_total_cost.toLocaleString()} ${currency}`
                            : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void openOrder(row.order_id)}
                          className="rounded-lg border border-[#bcd8e7] px-3 py-1.5 text-xs font-semibold text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
                        >
                          Order
                        </button>
                        <Link
                          href="/returns"
                          className="rounded-lg bg-[#0a3654] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0e4d73]"
                        >
                          Supplier Tracker
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Unpaid & Overdue Invoices + Orders Needing Final Invoice */}
              <div className="rounded-xl border border-[#cbe2ee] bg-white p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#082e49]">
                    Unpaid &amp; Overdue Final Invoices
                  </h3>
                  <Link
                    href="/invoices"
                    className="text-xs font-semibold text-[#0f766e] hover:underline"
                  >
                    Open Invoices →
                  </Link>
                </div>

                {(worklists?.receivables_and_invoices.length ?? 0) === 0 ? (
                  <p className="text-xs text-[#557a90]">No unpaid final invoices pending.</p>
                ) : (
                  <div className="space-y-2.5">
                    {worklists?.receivables_and_invoices.map((inv) => (
                      <div
                        key={inv.id}
                        className="rounded-lg border border-[#e1f0f8] bg-[#f4fafe] p-3 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-[#0a3654]">
                              {inv.invoice_number}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                inv.status === 'overdue'
                                  ? 'bg-rose-50 text-rose-700'
                                  : 'bg-amber-50 text-amber-800'
                              }`}
                            >
                              {inv.status_label}
                            </span>
                          </div>
                          <p className="truncate text-[#3d637a]">
                            {inv.customer_name} · {inv.order_number} · Due {inv.due_date}
                          </p>
                        </div>
                        <div className="text-right shrink-0 space-y-1">
                          <p className="font-mono font-bold text-[#082e49]">
                            {inv.balance_due.toLocaleString()} {inv.currency}
                          </p>
                          <button
                            type="button"
                            onClick={() => void openOrder(inv.rental_order_id)}
                            className="text-[11px] font-semibold text-[#0f766e] hover:underline cursor-pointer"
                          >
                            Pay / Open Order
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {(worklists?.orders_needing_final_invoice.length ?? 0) > 0 && (
                  <div className="border-t border-[#e1f0f8] pt-3 space-y-2">
                    <h4 className="font-mono text-[10px] uppercase tracking-wider text-[#557a90]">
                      Dispatched / Returned Orders Without Final Invoice
                    </h4>
                    {worklists?.orders_needing_final_invoice.map((ord) => (
                      <div
                        key={ord.id}
                        className="flex items-center justify-between gap-2 text-xs py-1"
                      >
                        <div className="min-w-0">
                          <span className="font-mono font-semibold text-[#0a3654]">
                            {ord.order_number}
                          </span>{' '}
                          <span className="text-[#3d637a]">
                            · {ord.customer_name} ({ord.status_label})
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void openOrder(ord.id)}
                          className="rounded-md bg-[#14b8a6] px-2.5 py-1 text-[11px] font-semibold text-[#04282b] cursor-pointer shrink-0"
                        >
                          Issue INV-
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Low Stock & Damage/Loss Exceptions */}
              <div className="rounded-xl border border-[#cbe2ee] bg-white p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[#082e49]">
                    Low Stock, Repair &amp; Loss Exceptions
                  </h3>
                  <Link
                    href="/inventory"
                    className="text-xs font-semibold text-[#0f766e] hover:underline"
                  >
                    Manage Stock →
                  </Link>
                </div>

                {(worklists?.stock_and_damage_exceptions.length ?? 0) === 0 ? (
                  <p className="text-xs text-[#557a90]">
                    No low stock or damaged/lost stock balances flagged.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {worklists?.stock_and_damage_exceptions.map((mat) => (
                      <div
                        key={mat.material_id}
                        className="rounded-lg border border-[#e1f0f8] bg-[#f4fafe] p-3 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#082e49] truncate">
                            {mat.name} ({mat.code})
                          </p>
                          <p className="font-mono text-[11px] text-[#557a90]">
                            Free: {mat.available_qty} / Min {mat.low_stock_threshold} {mat.unit}
                          </p>
                        </div>
                        <div className="text-right font-mono text-[11px] shrink-0">
                          {mat.is_low_stock && (
                            <span className="inline-block rounded bg-amber-100 px-1.5 py-0.5 font-semibold text-amber-900 mr-1">
                              Low Stock
                            </span>
                          )}
                          {(mat.damaged_qty > 0 || mat.under_repair_qty > 0 || mat.lost_qty > 0) && (
                            <span className="inline-block rounded bg-rose-100 px-1.5 py-0.5 font-semibold text-rose-800">
                              D:{mat.damaged_qty} R:{mat.under_repair_qty} L:{mat.lost_qty}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {(worklists?.damage_loss_inspections.length ?? 0) > 0 && (
                  <div className="border-t border-[#e1f0f8] pt-3 space-y-2">
                    <h4 className="font-mono text-[10px] uppercase tracking-wider text-[#557a90]">
                      Recent Return Inspections With Damage / Loss
                    </h4>
                    {worklists?.damage_loss_inspections.map((ri) => (
                      <div
                        key={ri.id}
                        className="flex items-center justify-between gap-2 text-xs py-1"
                      >
                        <div className="min-w-0">
                          <span className="font-mono font-semibold text-[#0a3654]">
                            {ri.return_number}
                          </span>{' '}
                          <span className="text-[#3d637a]">
                            · {ri.order_number} · D:{ri.damaged_qty} R:{ri.under_repair_qty} L:
                            {ri.lost_qty}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void openOrder(ri.rental_order_id)}
                          className="text-[11px] font-semibold text-[#0f766e] hover:underline cursor-pointer shrink-0"
                        >
                          Inspect
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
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
    </AppShell>
  );
}
