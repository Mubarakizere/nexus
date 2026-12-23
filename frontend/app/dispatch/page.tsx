'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AppShell } from '@/components/app-shell';
import { useAuth } from '@/components/auth-provider';
import { DispatchModal } from '@/components/orders/dispatch-modal';
import { DocumentViewerModal } from '@/components/orders/document-viewer-modal';
import { PaginationBar } from '@/components/pagination-bar';
import { useToast } from '@/components/toast-provider';
import { ApiError, apiRequest } from '@/lib/api';
import type {
  DeliveryNoteDocument,
  DispatchRecord,
  PacklistDocument,
  PaginatedResponse,
  RentalOrderSummary,
} from '@/lib/types';

type DispatchTab = 'log' | 'queue';
type ViewerDoc = PacklistDocument | DeliveryNoteDocument;

export default function DispatchPage() {
  const { user, hasPermission, hasRole } = useAuth();
  const toast = useToast();

  const canDispatch = hasPermission('manage_dispatch');
  const canView = canDispatch || hasPermission('view_orders') || hasPermission('manage_orders');
  const canIssuePacklist = hasRole('admin', 'manager', 'sales', 'store');

  const [tab, setTab] = useState<DispatchTab>('log');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [dispatches, setDispatches] = useState<DispatchRecord[]>([]);
  const [dispatchLastPage, setDispatchLastPage] = useState(1);
  const [dispatchTotal, setDispatchTotal] = useState(0);

  const [queueOrders, setQueueOrders] = useState<RentalOrderSummary[]>([]);
  const [selectedOrderForDispatch, setSelectedOrderForDispatch] =
    useState<RentalOrderSummary | null>(null);
  const [activeDoc, setActiveDoc] = useState<ViewerDoc | null>(null);

  const requestKey = `${tab}|${page}|${search.trim()}|${reloadNonce}`;
  const loading = Boolean(user && canView && loadedKey !== requestKey);

  useEffect(() => {
    if (!user || !canView) return;
    let cancelled = false;

    const dispatchParams = new URLSearchParams({
      page: String(page),
      per_page: '8',
    });
    if (search.trim()) dispatchParams.set('search', search.trim());

    Promise.all([
      apiRequest<PaginatedResponse<DispatchRecord>>(
        `/dispatches?${dispatchParams.toString()}`
      ),
      apiRequest<PaginatedResponse<RentalOrderSummary>>(
        '/rental-orders?per_page=50'
      ),
    ])
      .then(([dispRes, ordRes]) => {
        if (cancelled) return;
        setDispatches(dispRes.data);
        setDispatchLastPage(dispRes.meta.last_page);
        setDispatchTotal(dispRes.meta.total);
        setQueueOrders(
          ordRes.data.filter(
            (o) =>
              (o.status === 'confirmed' || o.status === 'dispatched') &&
              (o.remaining_to_dispatch_qty ?? 0) > 0
          )
        );
        setError(null);
        setLoadedKey(requestKey);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Failed to load dispatch records.');
        setLoadedKey(requestKey);
      });

    return () => {
      cancelled = true;
    };
  }, [user, canView, tab, page, search, requestKey]);

  const openDispatchForOrder = async (orderId: number) => {
    try {
      const res = await apiRequest<{ rental_order: RentalOrderSummary }>(
        `/rental-orders/${orderId}`
      );
      setSelectedOrderForDispatch(res.rental_order);
    } catch (err: unknown) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to load order.');
    }
  };

  const openPacklist = async (orderId: number) => {
    try {
      const res = await apiRequest<{ document: PacklistDocument }>(
        `/rental-orders/${orderId}/documents/packlist`
      );
      setActiveDoc(res.document);
    } catch (err: unknown) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to load packlist.');
    }
  };

  const openDeliveryNote = async (dispatchId: number) => {
    try {
      const res = await apiRequest<{ document: DeliveryNoteDocument }>(
        `/dispatches/${dispatchId}/delivery-note`
      );
      setActiveDoc(res.document);
    } catch (err: unknown) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to load delivery note.');
    }
  };

  return (
    <AppShell
      title="Dispatch & Delivery Notes"
      actions={
        <Link
          href="/orders"
          className="rounded-lg border border-[#cbe2ee] bg-white px-3 py-1.5 text-xs font-medium text-[#0a3654] hover:border-[#0d9488] transition-colors"
        >
          Orders
        </Link>
      }
    >
      {!canView ? (
        <div className="rounded-xl border border-[#bcd8e7] bg-[#e1f0f8] p-6 text-sm text-[#082e49]">
          Your role does not have permission to view dispatch operations.
        </div>
      ) : (
        <div className="space-y-5 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#cbe2ee] pb-3">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setTab('log');
                  setPage(1);
                }}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                  tab === 'log'
                    ? 'bg-[#0a3654] text-white'
                    : 'border border-[#cbe2ee] bg-white text-[#3d637a] hover:border-[#0d9488]'
                }`}
              >
                Dispatches ({dispatchTotal})
              </button>
              <button
                type="button"
                onClick={() => setTab('queue')}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                  tab === 'queue'
                    ? 'bg-[#0a3654] text-white'
                    : 'border border-[#cbe2ee] bg-white text-[#3d637a] hover:border-[#0d9488]'
                }`}
              >
                Ready to Dispatch ({queueOrders.length})
              </button>
            </div>

            {tab === 'log' && (
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search DN-, driver, plate, order..."
                className="w-60 rounded-lg border border-[#bcd8e7] bg-white px-3 py-1.5 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
              />
            )}
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {error}
            </div>
          )}

          {tab === 'log' ? (
            <>
              <div className="grid gap-3 md:hidden">
                {loading ? (
                  <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
                    Loading dispatches...
                  </div>
                ) : dispatches.length === 0 ? (
                  <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
                    No dispatches recorded yet.
                  </div>
                ) : (
                  dispatches.map((d) => (
                    <div
                      key={d.id}
                      className="rounded-xl border border-[#cbe2ee] bg-white p-4 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-mono font-semibold text-[#082e49]">
                            {d.delivery_note_number}
                          </p>
                          <p className="text-xs text-[#3d637a]">
                            {d.order_number} · {d.customer_name}
                          </p>
                        </div>
                        <span className="font-mono text-xs text-[#557a90]">
                          {d.dispatch_date}
                        </span>
                      </div>
                      <p className="text-xs text-[#557a90]">
                        {d.driver_name}
                        {d.vehicle_plate ? ` · ${d.vehicle_plate}` : ''} · {d.total_units} units
                      </p>
                      <div className="flex justify-end border-t border-[#e1f0f8] pt-2">
                        <button
                          type="button"
                          onClick={() => void openDeliveryNote(d.id)}
                          className="rounded-md border border-[#bcd8e7] bg-[#eef7fc] px-2.5 py-1 text-xs font-medium text-[#0a3654]"
                        >
                          Delivery Note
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
                      <th className="w-[20%] px-3 py-2.5">Delivery Note</th>
                      <th className="w-[24%] px-3 py-2.5">Order &amp; Customer</th>
                      <th className="w-[28%] px-3 py-2.5">Driver &amp; Destination</th>
                      <th className="w-[12%] px-3 py-2.5 text-right">Units</th>
                      <th className="w-[16%] px-3 py-2.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e1f0f8]">
                    {loading ? (
                      <tr>
                        <td colSpan={5} className="px-3 py-6 text-center text-[#557a90]">
                          Loading dispatches...
                        </td>
                      </tr>
                    ) : dispatches.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-3 py-6 text-center text-[#557a90]">
                          No dispatches recorded yet.
                        </td>
                      </tr>
                    ) : (
                      dispatches.map((d) => (
                        <tr key={d.id} className="hover:bg-[#f4fafe]">
                          <td className="px-3 py-2.5">
                            <p className="font-mono font-semibold text-[#082e49] truncate">
                              {d.delivery_note_number}
                            </p>
                            <p className="font-mono text-[11px] text-[#557a90] truncate">
                              {d.dispatch_number} · {d.dispatch_date}
                            </p>
                          </td>
                          <td className="px-3 py-2.5 text-xs">
                            <p className="font-mono font-medium text-[#0a3654] truncate">
                              {d.order_number ?? '—'}
                            </p>
                            <p className="text-[#557a90] truncate">
                              {d.customer_name ?? '—'}
                            </p>
                          </td>
                          <td className="px-3 py-2.5 text-xs">
                            <p className="font-medium text-[#082e49] truncate">
                              {d.driver_name}
                              {d.vehicle_plate ? ` · ${d.vehicle_plate}` : ''}
                            </p>
                            <p className="text-[#557a90] truncate">{d.destination}</p>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-semibold text-[#082e49]">
                            {d.total_units}
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <button
                              type="button"
                              onClick={() => void openDeliveryNote(d.id)}
                              className="rounded-md border border-[#bcd8e7] bg-[#eef7fc] px-2.5 py-1 text-xs font-medium text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
                            >
                              Delivery Note
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <PaginationBar
                page={page}
                lastPage={dispatchLastPage}
                onPageChange={setPage}
              />
            </>
          ) : (
            <div className="space-y-3">
              {queueOrders.length === 0 ? (
                <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
                  All confirmed orders are fully dispatched.
                </div>
              ) : (
                queueOrders.map((ord) => (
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
                        {ord.is_mixed_source && (
                          <span className="rounded-full bg-[#14b8a6]/15 px-2 py-0.5 text-[11px] font-semibold text-[#0f766e]">
                            Mixed Source
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#3d637a]">
                        {ord.customer?.name}
                        {ord.job_site ? ` · ${ord.job_site.site_name}` : ''} ·{' '}
                        <span className="font-mono font-semibold text-[#0f766e]">
                          {ord.remaining_to_dispatch_qty} units remaining
                        </span>
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void openPacklist(ord.id)}
                        className="rounded-lg border border-[#bcd8e7] bg-[#eef7fc] px-3 py-1.5 text-xs font-semibold text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
                      >
                        {ord.packlist_number ?? 'Packlist'}
                      </button>
                      {canDispatch && (
                        <button
                          type="button"
                          onClick={() => void openDispatchForOrder(ord.id)}
                          className="rounded-lg bg-[#14b8a6] px-3.5 py-1.5 text-xs font-semibold text-[#04282b] hover:bg-[#2dd4bf] cursor-pointer"
                        >
                          Dispatch
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {selectedOrderForDispatch && (
        <DispatchModal
          order={selectedOrderForDispatch}
          onClose={() => setSelectedOrderForDispatch(null)}
          onDispatched={(disp) => {
            setSelectedOrderForDispatch(null);
            setTab('log');
            setReloadNonce((n) => n + 1);
            void openDeliveryNote(disp.id);
          }}
        />
      )}

      {activeDoc && (
        <DocumentViewerModal
          document={activeDoc}
          canIssue={activeDoc.document_type === 'packlist' ? canIssuePacklist : false}
          onClose={() => setActiveDoc(null)}
          onIssued={() => setReloadNonce((n) => n + 1)}
        />
      )}
    </AppShell>
  );
}
