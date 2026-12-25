'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AppShell } from '@/components/app-shell';
import { useAuth } from '@/components/auth-provider';
import { DocumentViewerModal } from '@/components/orders/document-viewer-modal';
import { PaginationBar } from '@/components/pagination-bar';
import { ReturnInspectionModal } from '@/components/returns/return-inspection-modal';
import { SupplierReturnModal } from '@/components/returns/supplier-return-modal';
import { useToast } from '@/components/toast-provider';
import { ApiError, apiRequest } from '@/lib/api';
import type {
  ClosingReportDocument,
  PaginatedResponse,
  RentalOrderSummary,
  ReturnInspectionRecord,
  SupplierReturnRow,
} from '@/lib/types';

type ReturnsTab = 'awaiting' | 'inspections' | 'supplier';

export default function ReturnsPage() {
  const { user, hasPermission } = useAuth();
  const toast = useToast();

  const canManageReturns = hasPermission('manage_returns');
  const canView =
    canManageReturns || hasPermission('view_orders') || hasPermission('manage_orders');

  const [tab, setTab] = useState<ReturnsTab>('awaiting');
  const [search, setSearch] = useState('');
  const [supplierFilter, setSupplierFilter] = useState<'pending' | 'closed' | ''>('pending');
  const [page, setPage] = useState(1);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [awaitingOrders, setAwaitingOrders] = useState<RentalOrderSummary[]>([]);
  const [inspections, setInspections] = useState<ReturnInspectionRecord[]>([]);
  const [inspLastPage, setInspLastPage] = useState(1);
  const [inspTotal, setInspTotal] = useState(0);

  const [supplierRows, setSupplierRows] = useState<SupplierReturnRow[]>([]);
  const [supLastPage, setSupLastPage] = useState(1);
  const [supTotal, setSupTotal] = useState(0);

  const [inspectingOrder, setInspectingOrder] = useState<RentalOrderSummary | null>(null);
  const [supplierModalRow, setSupplierModalRow] = useState<SupplierReturnRow | null>(null);
  const [closingDoc, setClosingDoc] = useState<ClosingReportDocument | null>(null);
  const [todayIso, setTodayIso] = useState('');

  const requestKey = `${tab}|${page}|${search.trim()}|${supplierFilter}|${reloadNonce}`;
  const loading = Boolean(user && canView && loadedKey !== requestKey);

  useEffect(() => {
    if (!user || !canView) return;
    let cancelled = false;

    const inspParams = new URLSearchParams({
      page: tab === 'inspections' ? String(page) : '1',
      per_page: '8',
    });
    if (search.trim()) inspParams.set('search', search.trim());

    const supParams = new URLSearchParams({
      page: tab === 'supplier' ? String(page) : '1',
      per_page: '10',
    });
    if (supplierFilter) supParams.set('status', supplierFilter);
    if (search.trim()) supParams.set('search', search.trim());

    Promise.all([
      apiRequest<PaginatedResponse<RentalOrderSummary>>('/rental-orders?per_page=50'),
      apiRequest<PaginatedResponse<ReturnInspectionRecord>>(
        `/return-inspections?${inspParams.toString()}`
      ),
      apiRequest<PaginatedResponse<SupplierReturnRow>>(
        `/supplier-returns?${supParams.toString()}`
      ),
    ])
      .then(([ordRes, inspRes, supRes]) => {
        if (cancelled) return;
        const activeReturnOrders = ordRes.data.filter(
          (o) =>
            (o.status === 'dispatched' || o.status === 'partially_returned') &&
            (o.remaining_to_return_qty ?? 0) > 0
        );
        const filteredOrders = search.trim()
          ? activeReturnOrders.filter(
              (o) =>
                o.order_number.toLowerCase().includes(search.trim().toLowerCase()) ||
                (o.customer?.name ?? '').toLowerCase().includes(search.trim().toLowerCase())
            )
          : activeReturnOrders;

        setAwaitingOrders(filteredOrders);
        setInspections(inspRes.data);
        setInspLastPage(inspRes.meta.last_page);
        setInspTotal(inspRes.meta.total);

        setSupplierRows(supRes.data);
        setSupLastPage(supRes.meta.last_page);
        setSupTotal(supRes.meta.total);

        setTodayIso(new Date().toISOString().slice(0, 10));
        setError(null);
        setLoadedKey(requestKey);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Failed to load returns workspace.');
        setLoadedKey(requestKey);
      });

    return () => {
      cancelled = true;
    };
  }, [user, canView, tab, page, search, supplierFilter, requestKey]);

  const openInspectionModal = async (orderId: number) => {
    try {
      const res = await apiRequest<{ rental_order: RentalOrderSummary }>(
        `/rental-orders/${orderId}`
      );
      setInspectingOrder(res.rental_order);
    } catch (err: unknown) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to load order.');
    }
  };

  const openClosingReport = async (orderId: number) => {
    try {
      const res = await apiRequest<{ document: ClosingReportDocument }>(
        `/rental-orders/${orderId}/documents/closing-report`
      );
      setClosingDoc(res.document);
    } catch (err: unknown) {
      toast.error(
        err instanceof ApiError ? err.message : 'Unable to open closing report.'
      );
    }
  };

  return (
    <AppShell
      title="Returns & Closing"
      actions={
        <Link
          href="/dispatch"
          className="rounded-lg border border-[#cbe2ee] bg-white px-3 py-1.5 text-xs font-medium text-[#0a3654] hover:border-[#0d9488] transition-colors"
        >
          Dispatch
        </Link>
      }
    >
      {!canView ? (
        <div className="rounded-xl border border-[#bcd8e7] bg-[#e1f0f8] p-6 text-sm text-[#082e49]">
          Your role does not have permission to view returns and inspections.
        </div>
      ) : (
        <div className="space-y-5 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#cbe2ee] pb-3">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setTab('awaiting');
                  setPage(1);
                }}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                  tab === 'awaiting'
                    ? 'bg-[#0a3654] text-white'
                    : 'border border-[#cbe2ee] bg-white text-[#3d637a] hover:border-[#0d9488]'
                }`}
              >
                Awaiting Return ({awaitingOrders.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('inspections');
                  setPage(1);
                }}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                  tab === 'inspections'
                    ? 'bg-[#0a3654] text-white'
                    : 'border border-[#cbe2ee] bg-white text-[#3d637a] hover:border-[#0d9488]'
                }`}
              >
                Return Inspections ({inspTotal})
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('supplier');
                  setPage(1);
                }}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                  tab === 'supplier'
                    ? 'bg-[#0a3654] text-white'
                    : 'border border-[#cbe2ee] bg-white text-[#3d637a] hover:border-[#0d9488]'
                }`}
              >
                Supplier Returns ({supTotal})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {tab === 'supplier' && (
                <select
                  value={supplierFilter}
                  onChange={(e) => {
                    setSupplierFilter(e.target.value as 'pending' | 'closed' | '');
                    setPage(1);
                  }}
                  className="rounded-lg border border-[#bcd8e7] bg-white px-2.5 py-1.5 text-xs text-[#082e49]"
                >
                  <option value="pending">Pending Supplier Return</option>
                  <option value="closed">Returned / Closed</option>
                  <option value="">All Supplier Lines</option>
                </select>
              )}
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search RET-, order #, supplier, customer..."
                className="w-64 rounded-lg border border-[#bcd8e7] bg-white px-3 py-1.5 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {error}
            </div>
          )}

          {tab === 'awaiting' && (
            <div className="space-y-3">
              {loading ? (
                <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
                  Loading active rentals...
                </div>
              ) : awaitingOrders.length === 0 ? (
                <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
                  No unreturned materials on site right now.
                </div>
              ) : (
                awaitingOrders.map((ord) => {
                  const isOverdue = Boolean(todayIso) && ord.expected_return_date < todayIso;
                  return (
                    <div
                      key={ord.id}
                      className="rounded-xl border border-[#cbe2ee] bg-white p-4 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-semibold text-sm text-[#082e49]">
                            {ord.order_number}
                          </span>
                          <span className="rounded-full bg-[#0a3654]/10 px-2 py-0.5 text-[11px] font-semibold text-[#0a3654]">
                            {ord.status_label}
                          </span>
                          {isOverdue && (
                            <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
                              Overdue Return
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#3d637a]">
                          {ord.customer?.name}
                          {ord.job_site ? ` · ${ord.job_site.site_name}` : ''} · Due:{' '}
                          <span className="font-mono font-medium">
                            {ord.expected_return_date}
                          </span>{' '}
                          · Out on site:{' '}
                          <span className="font-mono font-bold text-[#0f766e]">
                            {ord.remaining_to_return_qty} units
                          </span>
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void openClosingReport(ord.id)}
                          className="rounded-lg border border-[#bcd8e7] bg-[#eef7fc] px-3 py-1.5 text-xs font-semibold text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
                        >
                          Closing Report
                        </button>
                        {canManageReturns && (
                          <button
                            type="button"
                            onClick={() => void openInspectionModal(ord.id)}
                            className="rounded-lg bg-[#14b8a6] px-3.5 py-1.5 text-xs font-semibold text-[#04282b] hover:bg-[#2dd4bf] cursor-pointer"
                          >
                            + Record Return
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {tab === 'inspections' && (
            <>
              <div className="grid gap-3 md:hidden">
                {loading ? (
                  <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
                    Loading inspections...
                  </div>
                ) : inspections.length === 0 ? (
                  <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
                    No return inspections recorded yet.
                  </div>
                ) : (
                  inspections.map((ri) => (
                    <div
                      key={ri.id}
                      className="rounded-xl border border-[#cbe2ee] bg-white p-4 space-y-2 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-mono font-bold text-[#082e49]">
                            {ri.return_number}
                          </p>
                          <p className="text-[#3d637a]">
                            {ri.order_number} · {ri.customer_name}
                          </p>
                        </div>
                        <span className="font-mono text-[#557a90]">{ri.return_date}</span>
                      </div>
                      <p className="font-mono text-[#082e49]">
                        Good: {ri.good_units ?? 0} · Damaged: {ri.damaged_units ?? 0} ·
                        Repair: {ri.under_repair_units ?? 0} · Lost: {ri.lost_units ?? 0}
                      </p>
                      {(ri.total_repair_fee > 0 || ri.total_replacement_fee > 0) && (
                        <p className="font-mono text-rose-700 font-semibold">
                          Fees: {(ri.total_repair_fee + ri.total_replacement_fee).toLocaleString()}
                        </p>
                      )}
                      <div className="flex justify-end border-t border-[#e1f0f8] pt-2">
                        <button
                          type="button"
                          onClick={() => void openClosingReport(ri.rental_order_id)}
                          className="rounded-md border border-[#bcd8e7] bg-[#eef7fc] px-2.5 py-1 text-xs font-medium text-[#0a3654]"
                        >
                          Closing Report
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="hidden md:block rounded-xl border border-[#cbe2ee] bg-white overflow-hidden">
                <table className="w-full table-fixed text-left text-sm">
                  <thead className="border-b border-[#cbe2ee] bg-[#f4fafe] text-xs font-mono uppercase text-[#557a90]">
                    <tr>
                      <th className="w-[16%] px-3 py-2.5">Return #</th>
                      <th className="w-[22%] px-3 py-2.5">Order &amp; Customer</th>
                      <th className="w-[24%] px-3 py-2.5">Condition Breakdown</th>
                      <th className="w-[10%] px-3 py-2.5 text-right">Units</th>
                      <th className="w-[14%] px-3 py-2.5 text-right">Fees</th>
                      <th className="w-[14%] px-3 py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e1f0f8]">
                    {loading ? (
                      <tr>
                        <td colSpan={6} className="px-3 py-6 text-center text-[#557a90]">
                          Loading inspections...
                        </td>
                      </tr>
                    ) : inspections.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-3 py-6 text-center text-[#557a90]">
                          No return inspections recorded yet.
                        </td>
                      </tr>
                    ) : (
                      inspections.map((ri) => {
                        const feeTotal = ri.total_repair_fee + ri.total_replacement_fee;
                        return (
                        <tr key={ri.id} className="hover:bg-[#f4fafe]">
                          <td className="px-3 py-2.5">
                            <p className="font-mono font-semibold text-[#082e49]">
                              {ri.return_number}
                            </p>
                            <p className="font-mono text-[11px] text-[#557a90]">
                              {ri.return_date}
                            </p>
                          </td>
                          <td className="px-3 py-2.5 text-xs">
                            <p className="font-mono font-medium text-[#0a3654] truncate">
                              {ri.order_number ?? '—'}
                            </p>
                            <p className="text-[#557a90] truncate">
                              {ri.customer_name ?? '—'}
                            </p>
                          </td>
                          <td className="px-3 py-2.5 font-mono text-xs">
                            <span className="text-emerald-700">G:{ri.good_units ?? 0}</span> ·{' '}
                            <span className="text-amber-700">D:{ri.damaged_units ?? 0}</span> ·{' '}
                            <span className="text-sky-700">R:{ri.under_repair_units ?? 0}</span> ·{' '}
                            <span className="text-rose-700">L:{ri.lost_units ?? 0}</span>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-semibold text-[#082e49]">
                            {ri.total_returned_units}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono text-xs font-semibold text-rose-700">
                            {feeTotal > 0 ? feeTotal.toLocaleString() : '—'}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => void openClosingReport(ri.rental_order_id)}
                              className="rounded-md border border-[#bcd8e7] bg-[#eef7fc] px-2.5 py-1 text-xs font-medium text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
                            >
                              Closing Report
                            </button>
                          </td>
                        </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <PaginationBar page={page} lastPage={inspLastPage} onPageChange={setPage} />
            </>
          )}

          {tab === 'supplier' && (
            <>
              <div className="space-y-2.5">
                {loading ? (
                  <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
                    Loading supplier return obligations...
                  </div>
                ) : supplierRows.length === 0 ? (
                  <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
                    No supplier-rented items match this filter.
                  </div>
                ) : (
                  supplierRows.map((row) => {
                    const isOverdue =
                      Boolean(todayIso) &&
                      row.remaining_supplier_return_qty > 0 &&
                      Boolean(row.supplier_return_due_date) &&
                      (row.supplier_return_due_date ?? '') < todayIso;

                    return (
                      <div
                        key={row.id}
                        className="rounded-xl border border-[#cbe2ee] bg-white p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-sm text-[#082e49]">
                              {row.supplier_name}
                            </span>
                            <span className="font-mono text-[#0a3654]">
                              {row.order_number}
                            </span>
                            {isOverdue && (
                              <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-800">
                                Supplier Due Passed
                              </span>
                            )}
                          </div>
                          <p className="text-[#3d637a]">
                            {row.material_name} ({row.material_code}) · Client:{' '}
                            {row.customer_name}
                          </p>
                          <p className="font-mono text-[#557a90]">
                            Sent: {row.dispatched_qty} · Returned from client:{' '}
                            {row.returned_from_customer_qty} · Returned to supplier:{' '}
                            <strong className="text-[#082e49]">
                              {row.supplier_returned_qty}
                            </strong>{' '}
                            {row.supplier_return_due_date
                              ? `· Due: ${row.supplier_return_due_date}`
                              : ''}
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void openClosingReport(row.rental_order_id)}
                            className="rounded-lg border border-[#bcd8e7] px-2.5 py-1.5 font-medium text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
                          >
                            Closing Report
                          </button>
                          {canManageReturns && row.remaining_supplier_return_qty > 0 ? (
                            <button
                              type="button"
                              onClick={() => setSupplierModalRow(row)}
                              className="rounded-lg bg-[#14b8a6] px-3 py-1.5 font-semibold text-[#04282b] hover:bg-[#2dd4bf] cursor-pointer"
                            >
                              Return to Supplier ({row.remaining_supplier_return_qty})
                            </button>
                          ) : (
                            <span className="rounded-full bg-emerald-100 px-2.5 py-1 font-semibold text-emerald-800">
                              Closed
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <PaginationBar page={page} lastPage={supLastPage} onPageChange={setPage} />
            </>
          )}
        </div>
      )}

      {inspectingOrder && (
        <ReturnInspectionModal
          order={inspectingOrder}
          onClose={() => setInspectingOrder(null)}
          onRecorded={(ri) => {
            setInspectingOrder(null);
            setTab('inspections');
            setPage(1);
            setReloadNonce((n) => n + 1);
            void openClosingReport(ri.rental_order_id);
          }}
        />
      )}

      {supplierModalRow && (
        <SupplierReturnModal
          row={supplierModalRow}
          onClose={() => setSupplierModalRow(null)}
          onRecorded={() => {
            setSupplierModalRow(null);
            setReloadNonce((n) => n + 1);
          }}
        />
      )}

      {closingDoc && (
        <DocumentViewerModal
          document={closingDoc}
          canIssue={false}
          onClose={() => setClosingDoc(null)}
        />
      )}
    </AppShell>
  );
}
