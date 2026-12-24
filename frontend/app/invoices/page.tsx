'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AppShell } from '@/components/app-shell';
import { useAuth } from '@/components/auth-provider';
import { DocumentViewerModal } from '@/components/orders/document-viewer-modal';
import { OrderDetailModal } from '@/components/orders/order-detail-modal';
import { PaginationBar } from '@/components/pagination-bar';
import { useToast } from '@/components/toast-provider';
import { ApiError, apiRequest } from '@/lib/api';
import type {
  PaginatedResponse,
  ProformaDocument,
  RentalOrderSummary,
} from '@/lib/types';

type InvoiceTab = 'issued' | 'pending';

export default function InvoicesPage() {
  const { user, hasPermission, hasRole } = useAuth();
  const toast = useToast();

  const canAccess =
    hasPermission('manage_orders') || hasPermission('manage_invoices');
  const canManageOrders = hasPermission('manage_orders');
  const canIssueProforma = hasRole('admin', 'manager', 'sales', 'finance');

  const [tab, setTab] = useState<InvoiceTab>('issued');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [orders, setOrders] = useState<RentalOrderSummary[]>([]);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [activeDoc, setActiveDoc] = useState<ProformaDocument | null>(null);
  const [detailOrder, setDetailOrder] = useState<RentalOrderSummary | null>(null);
  const [loadingId, setLoadingId] = useState<number | null>(null);

  const requestKey = `${tab}|${page}|${search.trim()}|${reloadNonce}`;
  const loading = Boolean(user && canAccess && loadedKey !== requestKey);

  useEffect(() => {
    if (!user || !canAccess) return;
    let cancelled = false;

    const params = new URLSearchParams({
      page: String(page),
      per_page: '10',
      has_proforma: tab === 'issued' ? '1' : '0',
    });
    if (search.trim()) params.set('search', search.trim());

    apiRequest<PaginatedResponse<RentalOrderSummary>>(
      `/rental-orders?${params.toString()}`
    )
      .then((res) => {
        if (cancelled) return;
        setOrders(res.data);
        setLastPage(res.meta.last_page);
        setTotal(res.meta.total);
        setError(null);
        setLoadedKey(requestKey);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load proforma invoices.'
        );
        setLoadedKey(requestKey);
      });

    return () => {
      cancelled = true;
    };
  }, [user, canAccess, tab, page, search, requestKey]);

  const openProforma = async (orderId: number) => {
    setLoadingId(orderId);
    try {
      const res = await apiRequest<{ document: ProformaDocument }>(
        `/rental-orders/${orderId}/documents/proforma`
      );
      setActiveDoc(res.document);
    } catch (err: unknown) {
      toast.error(
        err instanceof ApiError ? err.message : 'Unable to load proforma.'
      );
    } finally {
      setLoadingId(null);
    }
  };

  const openOrderDetail = async (orderId: number) => {
    try {
      const res = await apiRequest<{ rental_order: RentalOrderSummary }>(
        `/rental-orders/${orderId}`
      );
      setDetailOrder(res.rental_order);
    } catch (err: unknown) {
      toast.error(
        err instanceof ApiError ? err.message : 'Unable to load order details.'
      );
    }
  };

  return (
    <AppShell
      title="Invoices & Proformas"
      subtitle="Search, reopen, print, or issue rental summary agreements (PF-)"
      actions={
        <Link
          href="/orders"
          className="rounded-lg border border-[#cbe2ee] bg-white px-3 py-1.5 text-xs font-medium text-[#0a3654] hover:border-[#0d9488] transition-colors"
        >
          All Orders
        </Link>
      }
    >
      {!canAccess ? (
        <div className="rounded-xl border border-[#bcd8e7] bg-[#e1f0f8] p-6 text-sm text-[#082e49]">
          Your role does not have permission to view rental invoices and proformas.
        </div>
      ) : (
        <div className="space-y-5 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#cbe2ee] pb-3">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setTab('issued');
                  setPage(1);
                }}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                  tab === 'issued'
                    ? 'bg-[#0a3654] text-white'
                    : 'border border-[#cbe2ee] bg-white text-[#3d637a] hover:border-[#0d9488]'
                }`}
              >
                Issued Agreements / PF- {tab === 'issued' ? `(${total})` : ''}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('pending');
                  setPage(1);
                }}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                  tab === 'pending'
                    ? 'bg-[#0a3654] text-white'
                    : 'border border-[#cbe2ee] bg-white text-[#3d637a] hover:border-[#0d9488]'
                }`}
              >
                Not Issued Yet {tab === 'pending' ? `(${total})` : ''}
              </button>
            </div>

            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search PF-, order #, customer, site..."
              className="w-64 rounded-lg border border-[#bcd8e7] bg-white px-3 py-1.5 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {error}
            </div>
          )}

          {/* Mobile Cards */}
          <div className="grid gap-3 md:hidden">
            {loading ? (
              <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
                Loading documents...
              </div>
            ) : orders.length === 0 ? (
              <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
                {tab === 'issued'
                  ? 'No issued proforma invoices found yet.'
                  : 'Every matching order already has an issued PF-.'}
              </div>
            ) : (
              orders.map((ord) => (
                <div
                  key={ord.id}
                  className="rounded-xl border border-[#cbe2ee] bg-white p-4 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono font-bold text-[#0a3654]">
                        {ord.proforma_number ?? 'PREVIEW'}
                      </p>
                      <p className="text-xs text-[#3d637a] truncate">
                        {ord.order_number} · {ord.customer?.name}
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-[#082e49]">
                      {ord.total_amount.toLocaleString()} {ord.currency}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#557a90]">
                    {ord.start_date} → {ord.expected_return_date} ({ord.duration_days}d)
                  </p>
                  <div className="flex justify-end gap-2 border-t border-[#e1f0f8] pt-2">
                    <button
                      type="button"
                      onClick={() => void openOrderDetail(ord.id)}
                      className="rounded-md border border-[#bcd8e7] px-2.5 py-1 text-xs font-medium text-[#0a3654]"
                    >
                      Order
                    </button>
                    <button
                      type="button"
                      disabled={loadingId === ord.id}
                      onClick={() => void openProforma(ord.id)}
                      className="rounded-md bg-[#14b8a6] px-3 py-1 text-xs font-semibold text-[#04282b]"
                    >
                      {ord.proforma_number ? 'Open / Print' : 'Preview & Issue'}
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block rounded-xl border border-[#cbe2ee] bg-white overflow-hidden">
            <table className="w-full table-fixed text-left text-sm">
              <thead className="border-b border-[#cbe2ee] bg-[#f4fafe] text-xs font-mono uppercase text-[#557a90]">
                <tr>
                  <th className="w-[20%] px-3 py-2.5">Invoice / PF #</th>
                  <th className="w-[26%] px-3 py-2.5">Customer &amp; Site</th>
                  <th className="w-[20%] px-3 py-2.5">Rental Period</th>
                  <th className="w-[16%] px-3 py-2.5 text-right">Amount</th>
                  <th className="w-[18%] px-3 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e1f0f8]">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-6 text-center text-[#557a90]">
                      Loading documents...
                    </td>
                  </tr>
                ) : orders.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-6 text-center text-[#557a90]">
                      {tab === 'issued'
                        ? 'No issued proforma invoices found yet.'
                        : 'Every matching order already has an issued PF-.'}
                    </td>
                  </tr>
                ) : (
                  orders.map((ord) => (
                    <tr key={ord.id} className="hover:bg-[#f4fafe]">
                      <td className="px-3 py-2.5">
                        <p className="font-mono font-bold text-[#0a3654] truncate">
                          {ord.proforma_number ?? 'Not Issued'}
                        </p>
                        <p className="font-mono text-[11px] text-[#557a90] truncate">
                          {ord.order_number} · {ord.status_label}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-xs">
                        <p className="font-medium text-[#082e49] truncate">
                          {ord.customer?.name ?? '—'}
                        </p>
                        <p className="text-[#557a90] truncate">
                          {ord.job_site?.site_name ?? 'No site'}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-xs">
                        <p className="font-mono text-[#082e49] truncate">
                          {ord.start_date} → {ord.expected_return_date}
                        </p>
                        <p className="text-[11px] text-[#557a90]">
                          {ord.duration_days} days
                          {ord.is_extension ? ' · Extension' : ''}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono text-xs font-bold text-[#082e49]">
                        {ord.total_amount.toLocaleString()} {ord.currency}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void openOrderDetail(ord.id)}
                            className="rounded-md border border-[#bcd8e7] px-2 py-1 text-xs font-medium text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
                          >
                            Order
                          </button>
                          <button
                            type="button"
                            disabled={loadingId === ord.id}
                            onClick={() => void openProforma(ord.id)}
                            className="rounded-md bg-[#14b8a6] px-2.5 py-1 text-xs font-semibold text-[#04282b] hover:bg-[#2dd4bf] cursor-pointer"
                          >
                            {ord.proforma_number ? 'Open / Print' : 'Preview & Issue'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <PaginationBar page={page} lastPage={lastPage} onPageChange={setPage} />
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

      {activeDoc && (
        <DocumentViewerModal
          document={activeDoc}
          canIssue={canIssueProforma}
          onClose={() => setActiveDoc(null)}
          onIssued={(issuedDoc) => {
            if (issuedDoc.document_type === 'proforma') {
              setActiveDoc(issuedDoc);
            }
            setReloadNonce((n) => n + 1);
          }}
        />
      )}
    </AppShell>
  );
}
