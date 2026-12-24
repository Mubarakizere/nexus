'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AppShell } from '@/components/app-shell';
import { useAuth } from '@/components/auth-provider';
import { ConfirmDeleteModal } from '@/components/confirm-delete-modal';
import { OrderBuilderModal } from '@/components/orders/order-builder-modal';
import { OrderDetailModal } from '@/components/orders/order-detail-modal';
import { DocumentViewerModal } from '@/components/orders/document-viewer-modal';
import { PaginationBar } from '@/components/pagination-bar';
import { useToast } from '@/components/toast-provider';
import { ApiError, apiRequest } from '@/lib/api';
import type {
  CustomerItem,
  JobSiteItem,
  LocationItem,
  MaterialItem,
  PacklistDocument,
  PaginatedResponse,
  ProformaDocument,
  RentalOrderSummary,
  SupplierItem,
} from '@/lib/types';

export default function OrdersPage() {
  const { user, companySettings, hasPermission, hasRole } = useAuth();
  const toast = useToast();

  const canManage = hasPermission('manage_orders');
  const canView = canManage || hasPermission('view_orders');
  const canViewProforma = hasRole('admin', 'manager', 'sales', 'finance');
  const canIssuePacklist = hasRole('admin', 'manager', 'sales', 'store');

  const [orders, setOrders] = useState<RentalOrderSummary[]>([]);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [mixedFilter, setMixedFilter] = useState('');
  const [docFilter, setDocFilter] = useState('');
  const [reloadNonce, setReloadNonce] = useState(0);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Lookup options for order builder
  const [customers, setCustomers] = useState<CustomerItem[]>([]);
  const [jobSites, setJobSites] = useState<JobSiteItem[]>([]);
  const [materials, setMaterials] = useState<MaterialItem[]>([]);
  const [locations, setLocations] = useState<LocationItem[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierItem[]>([]);

  // Modals
  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<RentalOrderSummary | null>(null);
  const [detailOrder, setDetailOrder] = useState<RentalOrderSummary | null>(null);
  const [activeDoc, setActiveDoc] = useState<ProformaDocument | PacklistDocument | null>(null);
  const [deletingOrder, setDeletingOrder] = useState<RentalOrderSummary | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const requestKey = `${page}|${search.trim()}|${statusFilter}|${mixedFilter}|${docFilter}|${reloadNonce}`;
  const loading = Boolean(user && canView && loadedKey !== requestKey);

  useEffect(() => {
    if (!user || !canView) return;
    let cancelled = false;

    const params = new URLSearchParams({ page: String(page), per_page: '8' });
    if (search.trim()) params.set('search', search.trim());
    if (statusFilter) params.set('status', statusFilter);
    if (mixedFilter !== '') params.set('is_mixed_source', mixedFilter);
    if (docFilter === 'has_proforma') params.set('has_proforma', '1');
    if (docFilter === 'no_proforma') params.set('has_proforma', '0');
    if (docFilter === 'has_packlist') params.set('has_packlist', '1');

    apiRequest<PaginatedResponse<RentalOrderSummary>>(`/rental-orders?${params.toString()}`)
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
        setError(err instanceof Error ? err.message : 'Failed to load rental orders.');
        setLoadedKey(requestKey);
      });

    return () => {
      cancelled = true;
    };
  }, [user, canView, page, search, statusFilter, mixedFilter, docFilter, requestKey]);

  useEffect(() => {
    if (!user || !canManage) return;
    let cancelled = false;

    Promise.all([
      apiRequest<PaginatedResponse<CustomerItem>>('/customers?per_page=100&is_active=1'),
      apiRequest<PaginatedResponse<JobSiteItem>>('/job-sites?per_page=100&is_active=1'),
      apiRequest<PaginatedResponse<MaterialItem>>('/materials?per_page=100&is_active=1'),
      apiRequest<PaginatedResponse<LocationItem>>('/locations?per_page=100&is_active=1'),
      apiRequest<PaginatedResponse<SupplierItem>>('/suppliers?per_page=100&is_active=1'),
    ])
      .then(([custRes, siteRes, matRes, locRes, supRes]) => {
        if (cancelled) return;
        setCustomers(custRes.data);
        setJobSites(siteRes.data);
        setMaterials(matRes.data);
        setLocations(locRes.data);
        setSuppliers(supRes.data);
      })
      .catch(() => {
        // Primary query renders errors if lookups are blocked.
      });

    return () => {
      cancelled = true;
    };
  }, [user, canManage]);

  const openOrderDetail = async (orderId: number) => {
    try {
      const res = await apiRequest<{ rental_order: RentalOrderSummary }>(
        `/rental-orders/${orderId}`
      );
      setDetailOrder(res.rental_order);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to open order.');
    }
  };

  const openEditOrder = async (orderId: number) => {
    try {
      const res = await apiRequest<{ rental_order: RentalOrderSummary }>(
        `/rental-orders/${orderId}`
      );
      setDetailOrder(null);
      setEditingOrder(res.rental_order);
      setBuilderOpen(true);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to load order.');
    }
  };

  const openOrderDoc = async (orderId: number, kind: 'proforma' | 'packlist') => {
    try {
      const res = await apiRequest<{ document: ProformaDocument | PacklistDocument }>(
        `/rental-orders/${orderId}/documents/${kind}`
      );
      setActiveDoc(res.document);
    } catch (err: unknown) {
      toast.error(
        err instanceof ApiError ? err.message : `Unable to load ${kind}.`
      );
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingOrder) return;
    setDeleting(true);
    setDeleteError(null);

    try {
      await apiRequest(`/rental-orders/${deletingOrder.id}`, {
        method: 'DELETE',
      });
      toast.success(`Draft ${deletingOrder.order_number} deleted.`);
      setDeletingOrder(null);
      setReloadNonce((n) => n + 1);
    } catch (err: unknown) {
      const msg = err instanceof ApiError ? err.message : 'Delete failed.';
      setDeleteError(msg);
      toast.error(msg);
    } finally {
      setDeleting(false);
    }
  };

  const sourcingBadge = (summary: RentalOrderSummary['sourcing_summary']) => {
    switch (summary) {
      case 'mixed':
        return (
          <span className="inline-flex items-center rounded-full bg-[#14b8a6]/15 px-2 py-0.5 text-[11px] font-semibold text-[#0f766e]">
            Mixed Source
          </span>
        );
      case 'supplier':
        return (
          <span className="inline-flex items-center rounded-full bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
            Supplier
          </span>
        );
      case 'owned':
        return (
          <span className="inline-flex items-center rounded-full bg-[#eef7fc] px-2 py-0.5 text-[11px] font-medium text-[#0a3654]">
            Owned
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
            Unallocated
          </span>
        );
    }
  };

  return (
    <AppShell
      title="Rental Orders"
      actions={
        <Link
          href="/rates?tab=availability"
          className="rounded-lg border border-[#cbe2ee] bg-white px-3 py-1.5 text-xs font-medium text-[#0a3654] hover:border-[#0d9488] transition-colors"
        >
          Availability
        </Link>
      }
    >
      {!canView ? (
        <div className="rounded-xl border border-[#bcd8e7] bg-[#e1f0f8] p-6 text-sm text-[#082e49]">
          Your role does not have permission to view rental orders.
        </div>
      ) : (
        <div className="space-y-5 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#cbe2ee] pb-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Order #, PF-, PK-, customer, site..."
                className="w-60 rounded-lg border border-[#bcd8e7] bg-white px-3 py-1.5 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
              />
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="rounded-lg border border-[#bcd8e7] bg-white px-3 py-1.5 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
              >
                <option value="">All Statuses ({total})</option>
                <option value="draft">Draft</option>
                <option value="confirmed">Confirmed</option>
                <option value="dispatched">Dispatched</option>
                <option value="partially_returned">Partially Returned</option>
                <option value="returned">Returned</option>
                <option value="cancelled">Cancelled</option>
              </select>
              <select
                value={docFilter}
                onChange={(e) => {
                  setDocFilter(e.target.value);
                  setPage(1);
                }}
                className="rounded-lg border border-[#bcd8e7] bg-white px-3 py-1.5 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
              >
                <option value="">All Documents</option>
                <option value="has_proforma">Issued Proforma (PF-)</option>
                <option value="no_proforma">No Proforma Yet</option>
                <option value="has_packlist">Issued Packlist (PK-)</option>
              </select>
              <select
                value={mixedFilter}
                onChange={(e) => {
                  setMixedFilter(e.target.value);
                  setPage(1);
                }}
                className="rounded-lg border border-[#bcd8e7] bg-white px-3 py-1.5 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
              >
                <option value="">All Sources</option>
                <option value="1">Mixed Source Only</option>
                <option value="0">Single Source</option>
              </select>
            </div>

            {canManage && (
              <button
                type="button"
                onClick={() => {
                  setEditingOrder(null);
                  setBuilderOpen(true);
                }}
                className="rounded-lg bg-[#14b8a6] px-3.5 py-2 text-xs font-semibold text-[#04282b] hover:bg-[#2dd4bf] cursor-pointer"
              >
                + New Order
              </button>
            )}
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {error}
            </div>
          )}

          <div className="grid gap-3 md:hidden">
            {loading ? (
              <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
                Loading rental orders...
              </div>
            ) : orders.length === 0 ? (
              <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
                No rental orders found.
              </div>
            ) : (
              orders.map((ord) => (
                <div
                  key={ord.id}
                  className="rounded-xl border border-[#cbe2ee] bg-white p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono font-semibold text-[#082e49]">
                        {ord.order_number}
                      </p>
                      <p className="text-xs text-[#3d637a] truncate">
                        {ord.customer?.name}
                        {ord.job_site ? ` · ${ord.job_site.site_name}` : ''}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-[#0a3654]/10 px-2 py-0.5 text-[11px] font-semibold text-[#0a3654]">
                      {ord.status_label}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    {sourcingBadge(ord.sourcing_summary)}
                    <span className="font-mono font-semibold text-[#082e49]">
                      {ord.total_amount.toLocaleString()} {ord.currency}
                    </span>
                  </div>
                  {(ord.proforma_number || ord.packlist_number) && (
                    <div className="flex flex-wrap gap-1.5">
                      {canViewProforma && ord.proforma_number && (
                        <button
                          type="button"
                          onClick={() => void openOrderDoc(ord.id, 'proforma')}
                          className="rounded border border-[#bcd8e7] bg-[#eef7fc] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0a3654] cursor-pointer"
                        >
                          {ord.proforma_number}
                        </button>
                      )}
                      {ord.packlist_number && (
                        <button
                          type="button"
                          onClick={() => void openOrderDoc(ord.id, 'packlist')}
                          className="rounded border border-[#14b8a6]/35 bg-[#14b8a6]/10 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#0f766e] cursor-pointer"
                        >
                          {ord.packlist_number}
                        </button>
                      )}
                    </div>
                  )}
                  <div className="flex justify-end gap-1.5 border-t border-[#e1f0f8] pt-2 text-xs">
                    <button
                      type="button"
                      onClick={() => void openOrderDetail(ord.id)}
                      className="rounded-md border border-[#bcd8e7] bg-[#eef7fc] px-2.5 py-1 font-medium text-[#0a3654]"
                    >
                      View
                    </button>
                    {canManage &&
                      (ord.status === 'draft' || ord.status === 'confirmed') && (
                        <button
                          type="button"
                          onClick={() => void openEditOrder(ord.id)}
                          className="rounded-md border border-[#bcd8e7] px-2.5 py-1 font-medium text-[#0a3654]"
                        >
                          Edit
                        </button>
                      )}
                    {canManage && ord.status === 'draft' && (
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError(null);
                          setDeletingOrder(ord);
                        }}
                        className="rounded-md border border-rose-200 px-2.5 py-1 font-medium text-rose-700"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="hidden md:block rounded-xl border border-[#cbe2ee] bg-white overflow-hidden">
            <table className="w-full table-fixed text-left text-sm">
              <thead className="border-b border-[#cbe2ee] bg-[#f4fafe] text-xs font-mono uppercase text-[#557a90]">
                <tr>
                  <th className="w-[21%] px-3 py-2.5">Order</th>
                  <th className="w-[24%] px-3 py-2.5">Customer &amp; Site</th>
                  <th className="w-[19%] px-3 py-2.5">Source &amp; Status</th>
                  <th className="w-[16%] px-3 py-2.5">Total</th>
                  <th className="w-[20%] px-3 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e1f0f8]">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-6 text-center text-[#557a90]">
                      Loading rental orders...
                    </td>
                  </tr>
                ) : orders.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-6 text-center text-[#557a90]">
                      No rental orders found.
                    </td>
                  </tr>
                ) : (
                  orders.map((ord) => (
                    <tr key={ord.id} className="hover:bg-[#f4fafe]">
                      <td className="px-3 py-2.5">
                        <p className="font-mono font-semibold text-[#082e49] truncate">
                          {ord.order_number}
                        </p>
                        <p className="text-[11px] text-[#557a90] truncate">
                          {ord.start_date} → {ord.expected_return_date}
                        </p>
                        {(ord.proforma_number || ord.packlist_number) && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {canViewProforma && ord.proforma_number && (
                              <button
                                type="button"
                                onClick={() => void openOrderDoc(ord.id, 'proforma')}
                                className="rounded border border-[#bcd8e7] bg-[#eef7fc] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
                              >
                                {ord.proforma_number}
                              </button>
                            )}
                            {ord.packlist_number && (
                              <button
                                type="button"
                                onClick={() => void openOrderDoc(ord.id, 'packlist')}
                                className="rounded border border-[#14b8a6]/35 bg-[#14b8a6]/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#0f766e] hover:border-[#0d9488] cursor-pointer"
                              >
                                {ord.packlist_number}
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-xs">
                        <p className="font-medium text-[#082e49] truncate">
                          {ord.customer?.name ?? '—'}
                        </p>
                        <p className="text-[#557a90] truncate">
                          {ord.job_site?.site_name ?? 'No site assigned'}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 space-y-1">
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="inline-flex items-center rounded-full bg-[#0a3654]/10 px-2 py-0.5 text-[11px] font-semibold text-[#0a3654]">
                            {ord.status_label}
                          </span>
                          {sourcingBadge(ord.sourcing_summary)}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-xs">
                        <p className="font-mono font-semibold text-[#082e49] truncate">
                          {ord.total_amount.toLocaleString()} {ord.currency}
                        </p>
                        <p className="text-[11px] text-[#557a90] truncate">
                          {ord.items_count} line(s)
                          {ord.supplier_total_qty > 0
                            ? ` · ${ord.supplier_total_qty} sup.`
                            : ''}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void openOrderDetail(ord.id)}
                            className="rounded-md border border-[#bcd8e7] bg-[#eef7fc] px-2 py-1 text-xs font-medium text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
                          >
                            View
                          </button>
                          {canManage &&
                            (ord.status === 'draft' || ord.status === 'confirmed') && (
                              <button
                                type="button"
                                onClick={() => void openEditOrder(ord.id)}
                                className="rounded-md border border-[#bcd8e7] px-2 py-1 text-xs font-medium text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
                              >
                                Edit
                              </button>
                            )}
                          {canManage && ord.status === 'draft' && (
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError(null);
                                setDeletingOrder(ord);
                              }}
                              className="rounded-md border border-rose-200 px-2 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
                            >
                              Delete
                            </button>
                          )}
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

      {builderOpen && (
        <OrderBuilderModal
          editingOrder={editingOrder}
          companySettings={companySettings}
          customers={customers}
          jobSites={jobSites}
          materials={materials}
          locations={locations}
          suppliers={suppliers}
          onClose={() => {
            setBuilderOpen(false);
            setEditingOrder(null);
          }}
          onSaved={(saved) => {
            setBuilderOpen(false);
            setEditingOrder(null);
            setDetailOrder(saved);
            setReloadNonce((n) => n + 1);
          }}
        />
      )}

      {detailOrder && (
        <OrderDetailModal
          order={detailOrder}
          canManage={canManage}
          onClose={() => setDetailOrder(null)}
          onEdit={() => {
            setEditingOrder(detailOrder);
            setDetailOrder(null);
            setBuilderOpen(true);
          }}
          onUpdated={(updated) => {
            setDetailOrder(updated);
            setReloadNonce((n) => n + 1);
          }}
        />
      )}

      {activeDoc && (
        <DocumentViewerModal
          document={activeDoc}
          canIssue={
            activeDoc.document_type === 'proforma'
              ? canViewProforma
              : canIssuePacklist
          }
          onClose={() => setActiveDoc(null)}
          onIssued={() => setReloadNonce((n) => n + 1)}
        />
      )}

      <ConfirmDeleteModal
        open={Boolean(deletingOrder)}
        title={`Delete draft ${deletingOrder?.order_number ?? 'order'}?`}
        description="Only draft orders can be permanently deleted. Confirmed orders must be cancelled instead."
        loading={deleting}
        error={deleteError}
        onCancel={() => setDeletingOrder(null)}
        onConfirm={handleConfirmDelete}
      />
    </AppShell>
  );
}
