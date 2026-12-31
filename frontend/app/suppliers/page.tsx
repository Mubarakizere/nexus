'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { FormEvent, Suspense, useEffect, useState } from 'react';
import { AppShell } from '@/components/app-shell';
import { useAuth } from '@/components/auth-provider';
import { ConfirmDeleteModal } from '@/components/confirm-delete-modal';
import { useToast } from '@/components/toast-provider';
import { ApiError, apiRequest, API_BASE_URL, getStoredToken } from '@/lib/api';
import type {
  LocationItem,
  PaginatedResponse,
  PaymentMethodValue,
  SupplierItem,
  SupplierPayablesResponse,
  SupplierPaymentItem,
} from '@/lib/types';

type Tab = 'suppliers' | 'locations' | 'payables';

function SuppliersAndYardsContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { user, hasPermission } = useAuth();
  const toast = useToast();
  const canManage = hasPermission('manage_catalogue') || hasPermission('manage_stock');
  const canViewPayables =
    hasPermission('manage_invoices') ||
    hasPermission('manage_stock') ||
    hasPermission('view_management_control');
  const canRecordPayables = hasPermission('manage_invoices');
  const canView =
    canManage ||
    canViewPayables ||
    hasPermission('view_catalogue') ||
    hasPermission('view_stock');

  const tabParam = searchParams.get('tab');
  const urlTab: Tab | null =
    tabParam === 'suppliers' || tabParam === 'locations' || tabParam === 'payables'
      ? tabParam
      : null;

  const [tabOverride, setTabOverride] = useState<{
    urlParam: string | null;
    tab: Tab;
  } | null>(null);

  const tab: Tab =
    tabOverride && tabOverride.urlParam === tabParam
      ? tabOverride.tab
      : urlTab ?? 'suppliers';

  const setTab = (nextTab: Tab) => {
    setTabOverride({ urlParam: tabParam, tab: nextTab });
    router.replace(`${pathname}?tab=${nextTab}`, { scroll: false });
  };
  const [search, setSearch] = useState('');
  const [reloadNonce, setReloadNonce] = useState(0);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [suppliers, setSuppliers] = useState<SupplierItem[]>([]);
  const [locations, setLocations] = useState<LocationItem[]>([]);
  const [payables, setPayables] = useState<SupplierPayablesResponse | null>(null);
  const [supplierPayments, setSupplierPayments] = useState<SupplierPaymentItem[]>([]);

  const [payModalOpen, setPayModalOpen] = useState(false);
  const [payForm, setPayForm] = useState({
    supplier_id: '',
    order_allocation_id: '',
    purchase_id: '',
    amount: '',
    payment_date: '',
    payment_method: 'bank_transfer' as PaymentMethodValue,
    reference: '',
    notes: '',
  });
  const [paySaving, setPaySaving] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);

  const [supplierModalOpen, setSupplierModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<SupplierItem | null>(null);
  const [supplierForm, setSupplierForm] = useState({
    name: '',
    contact_person: '',
    phone: '',
    email: '',
    address: '',
    default_terms: '',
    notes: '',
    is_active: true,
  });

  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [editingLocation, setEditingLocation] = useState<LocationItem | null>(null);
  const [locationForm, setLocationForm] = useState({
    code: '',
    name: '',
    address: '',
    notes: '',
    is_active: true,
  });

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: 'supplier' | 'location';
    id: number;
    label: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const requestKey = `${tab}|${search.trim()}|${reloadNonce}`;
  const loading = Boolean(user && canView && loadedKey !== requestKey);

  useEffect(() => {
    if (!user || !canView) return;

    let cancelled = false;
    const params = new URLSearchParams({ per_page: '100' });
    if (search.trim()) params.set('search', search.trim());

    Promise.all([
      apiRequest<PaginatedResponse<SupplierItem>>(`/suppliers?${params.toString()}`),
      apiRequest<PaginatedResponse<LocationItem>>(`/locations?${params.toString()}`),
      canViewPayables
        ? apiRequest<{ data: SupplierPayablesResponse }>(
            `/supplier-payments/payables?${search.trim() ? `search=${encodeURIComponent(search.trim())}` : ''}`
          )
        : Promise.resolve(null),
      canViewPayables
        ? apiRequest<PaginatedResponse<SupplierPaymentItem>>(
            `/supplier-payments?per_page=30${search.trim() ? `&search=${encodeURIComponent(search.trim())}` : ''}`
          )
        : Promise.resolve(null),
    ])
      .then(([supRes, locRes, payRes, payHistRes]) => {
        if (cancelled) return;
        setSuppliers(supRes.data);
        setLocations(locRes.data);
        if (payRes) setPayables(payRes.data);
        if (payHistRes) setSupplierPayments(payHistRes.data);
        setError(null);
        setLoadedKey(requestKey);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Failed to load data.');
        setLoadedKey(requestKey);
      });

    return () => {
      cancelled = true;
    };
  }, [user, canView, search, requestKey]);

  const openPayModal = (opts?: {
    supplierId?: number;
    allocationId?: number;
    purchaseId?: number;
    suggestedAmount?: number;
  }) => {
    setPayError(null);
    setPayForm({
      supplier_id: opts?.supplierId
        ? String(opts.supplierId)
        : suppliers[0]?.id
          ? String(suppliers[0].id)
          : '',
      order_allocation_id: opts?.allocationId ? String(opts.allocationId) : '',
      purchase_id: opts?.purchaseId ? String(opts.purchaseId) : '',
      amount:
        opts?.suggestedAmount && opts.suggestedAmount > 0
          ? String(opts.suggestedAmount)
          : '',
      payment_date: new Date().toISOString().slice(0, 10),
      payment_method: 'bank_transfer',
      reference: '',
      notes: '',
    });
    setPayModalOpen(true);
  };

  const handleSaveSupplierPayment = async (e: FormEvent) => {
    e.preventDefault();
    setPaySaving(true);
    setPayError(null);
    try {
      await apiRequest('/supplier-payments', {
        method: 'POST',
        body: {
          supplier_id: Number(payForm.supplier_id),
          order_allocation_id: payForm.order_allocation_id
            ? Number(payForm.order_allocation_id)
            : null,
          purchase_id: payForm.purchase_id ? Number(payForm.purchase_id) : null,
          amount: Number(payForm.amount),
          payment_date: payForm.payment_date,
          payment_method: payForm.payment_method,
          reference: payForm.reference.trim() || null,
          notes: payForm.notes.trim() || null,
        },
      });
      setPayModalOpen(false);
      toast.success('Supplier payment recorded.');
      setReloadNonce((n) => n + 1);
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : 'Unable to record supplier payment.';
      setPayError(msg);
      toast.error(msg);
    } finally {
      setPaySaving(false);
    }
  };

  const openVoucherPdf = async (paymentId: number) => {
    try {
      const token = getStoredToken();
      const res = await fetch(
        `${API_BASE_URL}/supplier-payments/${paymentId}/voucher/pdf`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        }
      );
      if (!res.ok) throw new Error('Unable to generate voucher PDF.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to open voucher PDF.');
    }
  };

  const openSupplierModal = (s?: SupplierItem) => {
    setEditingSupplier(s ?? null);
    setSupplierForm({
      name: s?.name ?? '',
      contact_person: s?.contact_person ?? '',
      phone: s?.phone ?? '',
      email: s?.email ?? '',
      address: s?.address ?? '',
      default_terms: s?.default_terms ?? '',
      notes: s?.notes ?? '',
      is_active: s?.is_active ?? true,
    });
    setFormError(null);
    setSupplierModalOpen(true);
  };

  const openLocationModal = (l?: LocationItem) => {
    setEditingLocation(l ?? null);
    setLocationForm({
      code: l?.code ?? '',
      name: l?.name ?? '',
      address: l?.address ?? '',
      notes: l?.notes ?? '',
      is_active: l?.is_active ?? true,
    });
    setFormError(null);
    setLocationModalOpen(true);
  };

  const handleSaveSupplier = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setFormError(null);

    try {
      if (editingSupplier) {
        await apiRequest(`/suppliers/${editingSupplier.id}`, {
          method: 'PUT',
          body: supplierForm,
        });
      } else {
        await apiRequest('/suppliers', {
          method: 'POST',
          body: supplierForm,
        });
      }
      setSupplierModalOpen(false);
      setReloadNonce((n) => n + 1);
      toast.success(
        editingSupplier
          ? `Updated ${supplierForm.name}.`
          : `Added supplier ${supplierForm.name}.`,
      );
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? (err.errors ? Object.values(err.errors)[0]?.[0] : undefined) ?? err.message
          : 'Unable to save supplier.';
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveLocation = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setFormError(null);

    try {
      if (editingLocation) {
        await apiRequest(`/locations/${editingLocation.id}`, {
          method: 'PUT',
          body: locationForm,
        });
      } else {
        await apiRequest('/locations', {
          method: 'POST',
          body: locationForm,
        });
      }
      setLocationModalOpen(false);
      setReloadNonce((n) => n + 1);
      toast.success(
        editingLocation
          ? `Updated ${locationForm.name}.`
          : `Added yard ${locationForm.name}.`,
      );
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? (err.errors ? Object.values(err.errors)[0]?.[0] : undefined) ?? err.message
          : 'Unable to save yard.';
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError(null);

    try {
      const endpoint =
        deleteTarget.kind === 'supplier'
          ? `/suppliers/${deleteTarget.id}`
          : `/locations/${deleteTarget.id}`;
      await apiRequest(endpoint, { method: 'DELETE' });
      toast.success(`Deleted ${deleteTarget.label}.`);
      setDeleteTarget(null);
      setReloadNonce((n) => n + 1);
    } catch (err) {
      const msg =
        err instanceof ApiError ? err.message : 'Unable to delete record.';
      setDeleteError(msg);
      toast.error(msg);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AppShell
      title="Suppliers & Yards"
      subtitle="Manage construction equipment suppliers and NEXUS storage locations."
      actions={
        canView ? (
          <Link
            href="/inventory"
            className="rounded-lg border border-[#cbe2ee] bg-white px-3 py-1.5 text-xs font-medium text-[#0a3654] hover:border-[#0d9488] transition-colors"
          >
            Materials &amp; Stock
          </Link>
        ) : undefined
      }
    >
      {!canView ? (
        <div className="rounded-xl border border-[#bcd8e7] bg-[#e1f0f8] p-6 text-sm text-[#082e49]">
          Your role does not have permission to view suppliers and yard locations.
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#cbe2ee] pb-3">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setTab('suppliers')}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                  tab === 'suppliers'
                    ? 'bg-[#0a3654] text-white'
                    : 'border border-[#cbe2ee] bg-white text-[#3d637a] hover:border-[#0d9488]'
                }`}
              >
                Suppliers ({suppliers.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('locations')}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                  tab === 'locations'
                    ? 'bg-[#0a3654] text-white'
                    : 'border border-[#cbe2ee] bg-white text-[#3d637a] hover:border-[#0d9488]'
                }`}
              >
                Yards &amp; Stores ({locations.length})
              </button>
              {canViewPayables && (
                <button
                  type="button"
                  onClick={() => setTab('payables')}
                  className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                    tab === 'payables'
                      ? 'bg-[#0a3654] text-white'
                      : 'border border-[#cbe2ee] bg-white text-[#3d637a] hover:border-[#0d9488]'
                  }`}
                >
                  Payables &amp; Payouts ({payables?.suppliers.length ?? 0})
                </button>
              )}
            </div>

            <div className="flex items-center gap-3">
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter..."
                className="w-52 rounded-lg border border-[#bcd8e7] bg-white px-3 py-1.5 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
              />
              {tab === 'payables' ? (
                canRecordPayables && (
                  <button
                    type="button"
                    onClick={() => openPayModal()}
                    className="rounded-lg bg-[#14b8a6] px-3.5 py-2 text-xs font-semibold text-[#04282b] hover:bg-[#2dd4bf] cursor-pointer"
                  >
                    + Record Payment
                  </button>
                )
              ) : (
                canManage && (
                  <button
                    type="button"
                    onClick={() =>
                      tab === 'suppliers' ? openSupplierModal() : openLocationModal()
                    }
                    className="rounded-lg bg-[#14b8a6] px-3.5 py-2 text-xs font-semibold text-[#04282b] hover:bg-[#2dd4bf] cursor-pointer"
                  >
                    {tab === 'suppliers' ? '+ Add Supplier' : '+ Add Yard'}
                  </button>
                )
              )}
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {error}
            </div>
          )}

          {tab === 'suppliers' ? (
            <>
              <div className="grid gap-3 md:hidden">
                {loading ? (
                  <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
                    Loading suppliers...
                  </div>
                ) : suppliers.length === 0 ? (
                  <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
                    No suppliers found.
                  </div>
                ) : (
                  suppliers.map((s) => (
                    <div
                      key={s.id}
                      className="rounded-xl border border-[#cbe2ee] bg-white p-4 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-[#082e49] truncate">{s.name}</p>
                          <p className="text-xs text-[#557a90]">
                            {s.contact_person ?? s.phone ?? '—'}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            s.is_active
                              ? 'bg-[#14b8a6]/15 text-[#0f766e]'
                              : 'bg-[#eef7fc] text-[#557a90]'
                          }`}
                        >
                          {s.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                      {s.default_terms && (
                        <p className="text-xs text-[#3d637a]">{s.default_terms}</p>
                      )}
                      {canManage && (
                        <div className="flex justify-end gap-1.5 border-t border-[#e1f0f8] pt-2.5 text-xs">
                          <button
                            type="button"
                            onClick={() => openSupplierModal(s)}
                            className="rounded-md border border-[#bcd8e7] px-2.5 py-1 font-medium text-[#0a3654]"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteError(null);
                              setDeleteTarget({
                                kind: 'supplier',
                                id: s.id,
                                label: s.name,
                              });
                            }}
                            className="rounded-md border border-rose-200 px-2.5 py-1 font-medium text-rose-700"
                          >
                            Delete
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="hidden md:block rounded-xl border border-[#cbe2ee] bg-white overflow-hidden">
                <table className="w-full table-fixed text-left text-sm">
                  <thead className="border-b border-[#cbe2ee] bg-[#f4fafe] text-xs font-mono uppercase text-[#557a90]">
                    <tr>
                      <th className="w-[28%] px-4 py-3">Supplier</th>
                      <th className="w-[26%] px-4 py-3">Contact</th>
                      <th className="w-[20%] px-4 py-3">Terms</th>
                      <th className="w-[11%] px-4 py-3">Status</th>
                      {canManage && <th className="w-[15%] px-4 py-3 text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e1f0f8]">
                    {loading ? (
                      <tr>
                        <td
                          colSpan={canManage ? 5 : 4}
                          className="px-4 py-8 text-center text-[#557a90]"
                        >
                          Loading suppliers...
                        </td>
                      </tr>
                    ) : suppliers.length === 0 ? (
                      <tr>
                        <td
                          colSpan={canManage ? 5 : 4}
                          className="px-4 py-8 text-center text-[#557a90]"
                        >
                          No suppliers found.
                        </td>
                      </tr>
                    ) : (
                      suppliers.map((s) => (
                        <tr key={s.id} className="hover:bg-[#f4fafe]">
                          <td className="px-4 py-3">
                            <p className="font-medium text-[#082e49] truncate">{s.name}</p>
                            {s.address && (
                              <p className="text-xs text-[#557a90] truncate">{s.address}</p>
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#3d637a]">
                            <p className="font-medium text-[#082e49] truncate">
                              {s.contact_person ?? '—'}
                            </p>
                            <p className="font-mono text-[#557a90] truncate">
                              {[s.phone, s.email].filter(Boolean).join(' · ') || '—'}
                            </p>
                          </td>
                          <td className="px-4 py-3 text-xs text-[#3d637a] truncate">
                            {s.default_terms ?? '—'}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                                s.is_active
                                  ? 'bg-[#14b8a6]/15 text-[#0f766e]'
                                  : 'bg-[#eef7fc] text-[#557a90]'
                              }`}
                            >
                              {s.is_active ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          {canManage && (
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openSupplierModal(s)}
                                  className="rounded-md border border-[#bcd8e7] px-2 py-1 text-xs font-medium text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDeleteError(null);
                                    setDeleteTarget({
                                      kind: 'supplier',
                                      id: s.id,
                                      label: s.name,
                                    });
                                  }}
                                  className="rounded-md border border-rose-200 px-2 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
                                >
                                  Delete
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          ) : tab === 'payables' ? (
            <div className="space-y-6">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#557a90]">
                    Total Supplier Cost Owed
                  </p>
                  <p className="mt-1 text-xl font-bold text-[#082e49]">
                    {(payables?.summary.total_supplier_cost ?? 0).toLocaleString()}{' '}
                    {payables?.summary.currency ?? 'RWF'}
                  </p>
                </div>
                <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#557a90]">
                    Total Paid to Suppliers
                  </p>
                  <p className="mt-1 text-xl font-bold text-[#0f766e]">
                    {(payables?.summary.total_paid ?? 0).toLocaleString()}{' '}
                    {payables?.summary.currency ?? 'RWF'}
                  </p>
                </div>
                <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#557a90]">
                    Outstanding Balance Due
                  </p>
                  <p className="mt-1 text-xl font-bold text-amber-700">
                    {(payables?.summary.total_balance_due ?? 0).toLocaleString()}{' '}
                    {payables?.summary.currency ?? 'RWF'}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-[#cbe2ee] bg-white overflow-x-auto">
                <div className="border-b border-[#e1f0f8] px-4 py-3">
                  <h3 className="text-sm font-semibold text-[#082e49]">
                    Supplier Payable Balances
                  </h3>
                </div>
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#eef7fc] text-xs uppercase text-[#3d637a]">
                    <tr>
                      <th className="px-4 py-2.5">Supplier</th>
                      <th className="px-4 py-2.5">Allocations</th>
                      <th className="px-4 py-2.5">Total Cost</th>
                      <th className="px-4 py-2.5">Total Paid</th>
                      <th className="px-4 py-2.5">Balance Due</th>
                      <th className="px-4 py-2.5">Last Payment</th>
                      {canRecordPayables && <th className="px-4 py-2.5 text-right">Action</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e1f0f8]">
                    {!payables || payables.suppliers.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-6 text-center text-[#557a90]">
                          No supplier-rented allocations or payments recorded yet.
                        </td>
                      </tr>
                    ) : (
                      payables.suppliers.map((row) => (
                        <tr key={row.supplier_id} className="hover:bg-[#f7fbfe]">
                          <td className="px-4 py-3 font-medium text-[#082e49]">
                            {row.supplier_name}
                          </td>
                          <td className="px-4 py-3 text-[#3d637a]">{row.allocations_count}</td>
                          <td className="px-4 py-3 font-medium text-[#082e49]">
                            {row.total_cost.toLocaleString()} {row.currency}
                          </td>
                          <td className="px-4 py-3 font-medium text-[#0f766e]">
                            {row.total_paid.toLocaleString()} {row.currency}
                          </td>
                          <td className="px-4 py-3 font-semibold text-amber-700">
                            {row.balance_due.toLocaleString()} {row.currency}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#557a90]">
                            {row.last_payment_date ?? '—'}
                          </td>
                          {canRecordPayables && (
                            <td className="px-4 py-3 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  openPayModal({
                                    supplierId: row.supplier_id,
                                    suggestedAmount: row.balance_due,
                                  })
                                }
                                className="rounded-md bg-[#0a3654] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#0d466d] cursor-pointer"
                              >
                                Pay
                              </button>
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="rounded-xl border border-[#cbe2ee] bg-white overflow-x-auto">
                <div className="border-b border-[#e1f0f8] px-4 py-3">
                  <h3 className="text-sm font-semibold text-[#082e49]">
                    Supplier-Rented Order Allocations
                  </h3>
                </div>
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#eef7fc] text-xs uppercase text-[#3d637a]">
                    <tr>
                      <th className="px-4 py-2.5">Order</th>
                      <th className="px-4 py-2.5">Supplier</th>
                      <th className="px-4 py-2.5">Material</th>
                      <th className="px-4 py-2.5">Qty</th>
                      <th className="px-4 py-2.5">Total Cost</th>
                      <th className="px-4 py-2.5">Paid</th>
                      <th className="px-4 py-2.5">Remaining</th>
                      <th className="px-4 py-2.5">Return Due</th>
                      {canRecordPayables && <th className="px-4 py-2.5 text-right">Action</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e1f0f8]">
                    {!payables || payables.allocations.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="px-4 py-6 text-center text-[#557a90]">
                          No supplier-rented allocations found.
                        </td>
                      </tr>
                    ) : (
                      payables.allocations.map((alloc) => (
                        <tr key={alloc.id} className="hover:bg-[#f7fbfe]">
                          <td className="px-4 py-3 font-mono text-xs font-semibold text-[#0a3654]">
                            {alloc.order_number}
                          </td>
                          <td className="px-4 py-3 text-[#082e49]">{alloc.supplier_name}</td>
                          <td className="px-4 py-3 text-[#3d637a]">
                            {alloc.material_name} ({alloc.material_code})
                          </td>
                          <td className="px-4 py-3 text-[#082e49]">
                            {alloc.allocated_qty} {alloc.material_unit}
                          </td>
                          <td className="px-4 py-3 font-medium text-[#082e49]">
                            {alloc.supplier_total_cost.toLocaleString()} {alloc.currency}
                          </td>
                          <td className="px-4 py-3 text-[#0f766e]">
                            {alloc.paid_amount.toLocaleString()} {alloc.currency}
                          </td>
                          <td className="px-4 py-3 font-semibold text-amber-700">
                            {alloc.balance_due.toLocaleString()} {alloc.currency}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#557a90]">
                            {alloc.supplier_return_due_date ?? '—'}
                          </td>
                          {canRecordPayables && (
                            <td className="px-4 py-3 text-right">
                              {alloc.balance_due > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openPayModal({
                                      supplierId: alloc.supplier_id,
                                      allocationId: alloc.id,
                                      suggestedAmount: alloc.balance_due,
                                    })
                                  }
                                  className="rounded-md border border-[#bcd8e7] px-2.5 py-1 text-xs font-medium text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
                                >
                                  Pay Line
                                </button>
                              )}
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="rounded-xl border border-[#cbe2ee] bg-white overflow-x-auto">
                <div className="border-b border-[#e1f0f8] px-4 py-3">
                  <h3 className="text-sm font-semibold text-[#082e49]">
                    Stock Purchases (Bought Inventory Payables)
                  </h3>
                </div>
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#eef7fc] text-xs uppercase text-[#3d637a]">
                    <tr>
                      <th className="px-4 py-2.5">PO Ref #</th>
                      <th className="px-4 py-2.5">Date</th>
                      <th className="px-4 py-2.5">Supplier</th>
                      <th className="px-4 py-2.5">Yard</th>
                      <th className="px-4 py-2.5">Total Cost</th>
                      <th className="px-4 py-2.5">Paid</th>
                      <th className="px-4 py-2.5">Remaining</th>
                      <th className="px-4 py-2.5">Status</th>
                      {canRecordPayables && <th className="px-4 py-2.5 text-right">Action</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e1f0f8]">
                    {!payables || payables.purchases.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="px-4 py-6 text-center text-[#557a90]">
                          No stock purchases recorded yet.
                        </td>
                      </tr>
                    ) : (
                      payables.purchases.map((po) => (
                        <tr key={po.id} className="hover:bg-[#f7fbfe]">
                          <td className="px-4 py-3 font-mono text-xs font-semibold text-[#0a3654]">
                            {po.reference_no}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#557a90]">{po.purchase_date}</td>
                          <td className="px-4 py-3 text-[#082e49]">{po.supplier_name}</td>
                          <td className="px-4 py-3 text-xs text-[#3d637a]">{po.location_name}</td>
                          <td className="px-4 py-3 font-medium text-[#082e49]">
                            {po.total_cost.toLocaleString()} {po.currency}
                          </td>
                          <td className="px-4 py-3 text-[#0f766e]">
                            {po.paid_amount.toLocaleString()} {po.currency}
                          </td>
                          <td className="px-4 py-3 font-semibold text-amber-700">
                            {po.balance_due.toLocaleString()} {po.currency}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-medium uppercase ${
                                po.payment_status === 'paid'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : po.payment_status === 'partial'
                                    ? 'bg-amber-50 text-amber-800'
                                    : 'bg-rose-50 text-rose-700'
                              }`}
                            >
                              {po.payment_status}
                            </span>
                          </td>
                          {canRecordPayables && (
                            <td className="px-4 py-3 text-right">
                              {po.balance_due > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openPayModal({
                                      supplierId: po.supplier_id,
                                      purchaseId: po.id,
                                      suggestedAmount: po.balance_due,
                                    })
                                  }
                                  className="rounded-md border border-[#bcd8e7] px-2.5 py-1 text-xs font-medium text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
                                >
                                  Pay PO
                                </button>
                              )}
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="rounded-xl border border-[#cbe2ee] bg-white overflow-x-auto">
                <div className="border-b border-[#e1f0f8] px-4 py-3">
                  <h3 className="text-sm font-semibold text-[#082e49]">
                    Supplier Payment History
                  </h3>
                </div>
                <table className="w-full text-left text-sm">
                  <thead className="bg-[#eef7fc] text-xs uppercase text-[#3d637a]">
                    <tr>
                      <th className="px-4 py-2.5">Voucher #</th>
                      <th className="px-4 py-2.5">Date</th>
                      <th className="px-4 py-2.5">Supplier</th>
                      <th className="px-4 py-2.5">Order</th>
                      <th className="px-4 py-2.5">Method</th>
                      <th className="px-4 py-2.5">Reference</th>
                      <th className="px-4 py-2.5 text-right">Amount</th>
                      <th className="px-4 py-2.5 text-right">Voucher</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e1f0f8]">
                    {supplierPayments.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-6 text-center text-[#557a90]">
                          No supplier payments recorded yet.
                        </td>
                      </tr>
                    ) : (
                      supplierPayments.map((p) => (
                        <tr key={p.id} className="hover:bg-[#f7fbfe]">
                          <td className="px-4 py-3 font-mono text-xs font-semibold text-[#0f766e]">
                            {p.payment_number}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#3d637a]">{p.payment_date}</td>
                          <td className="px-4 py-3 font-medium text-[#082e49]">
                            {p.supplier_name}
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-[#557a90]">
                            {p.order_number ?? p.purchase_reference_no ?? 'General'}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#3d637a]">
                            {p.payment_method_label}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#557a90]">
                            {p.reference ?? '—'}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold text-[#082e49]">
                            {p.amount.toLocaleString()} {p.currency}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => void openVoucherPdf(p.id)}
                              className="rounded-md border border-[#bcd8e7] px-2.5 py-1 text-xs font-medium text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
                            >
                              PDF
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <>
              <div className="grid gap-3 md:hidden">
                {loading ? (
                  <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
                    Loading yards...
                  </div>
                ) : locations.length === 0 ? (
                  <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
                    No yards found.
                  </div>
                ) : (
                  locations.map((l) => (
                    <div
                      key={l.id}
                      className="rounded-xl border border-[#cbe2ee] bg-white p-4 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-mono text-xs font-semibold text-[#0f766e]">
                            {l.code}
                          </p>
                          <p className="font-semibold text-[#082e49] truncate">{l.name}</p>
                          {l.address && (
                            <p className="text-xs text-[#557a90] truncate">{l.address}</p>
                          )}
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            l.is_active
                              ? 'bg-[#14b8a6]/15 text-[#0f766e]'
                              : 'bg-[#eef7fc] text-[#557a90]'
                          }`}
                        >
                          {l.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                      {canManage && (
                        <div className="flex justify-end gap-1.5 border-t border-[#e1f0f8] pt-2.5 text-xs">
                          <button
                            type="button"
                            onClick={() => openLocationModal(l)}
                            className="rounded-md border border-[#bcd8e7] px-2.5 py-1 font-medium text-[#0a3654]"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteError(null);
                              setDeleteTarget({
                                kind: 'location',
                                id: l.id,
                                label: l.name,
                              });
                            }}
                            className="rounded-md border border-rose-200 px-2.5 py-1 font-medium text-rose-700"
                          >
                            Delete
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="hidden md:block rounded-xl border border-[#cbe2ee] bg-white overflow-hidden">
                <table className="w-full table-fixed text-left text-sm">
                  <thead className="border-b border-[#cbe2ee] bg-[#f4fafe] text-xs font-mono uppercase text-[#557a90]">
                    <tr>
                      <th className="w-[15%] px-4 py-3">Code</th>
                      <th className="w-[28%] px-4 py-3">Yard / Store</th>
                      <th className="w-[31%] px-4 py-3">Address</th>
                      <th className="w-[11%] px-4 py-3">Status</th>
                      {canManage && <th className="w-[15%] px-4 py-3 text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e1f0f8]">
                    {loading ? (
                      <tr>
                        <td
                          colSpan={canManage ? 5 : 4}
                          className="px-4 py-8 text-center text-[#557a90]"
                        >
                          Loading yard locations...
                        </td>
                      </tr>
                    ) : locations.length === 0 ? (
                      <tr>
                        <td
                          colSpan={canManage ? 5 : 4}
                          className="px-4 py-8 text-center text-[#557a90]"
                        >
                          No yard locations found.
                        </td>
                      </tr>
                    ) : (
                      locations.map((l) => (
                        <tr key={l.id} className="hover:bg-[#f4fafe]">
                          <td className="px-4 py-3 font-mono text-xs font-semibold text-[#0f766e] truncate">
                            {l.code}
                          </td>
                          <td className="px-4 py-3 font-medium text-[#082e49] truncate">
                            {l.name}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#3d637a] truncate">
                            {l.address ?? '—'}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                                l.is_active
                                  ? 'bg-[#14b8a6]/15 text-[#0f766e]'
                                  : 'bg-[#eef7fc] text-[#557a90]'
                              }`}
                            >
                              {l.is_active ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          {canManage && (
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openLocationModal(l)}
                                  className="rounded-md border border-[#bcd8e7] px-2 py-1 text-xs font-medium text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDeleteError(null);
                                    setDeleteTarget({
                                      kind: 'location',
                                      id: l.id,
                                      label: l.name,
                                    });
                                  }}
                                  className="rounded-md border border-rose-200 px-2 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
                                >
                                  Delete
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}

      {payModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#041c2c]/60 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#cbe2ee] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-[#082e49]">
                Record Supplier Payment
              </h2>
              <button
                type="button"
                onClick={() => setPayModalOpen(false)}
                className="text-sm text-[#557a90] hover:text-[#082e49] cursor-pointer"
              >
                Close
              </button>
            </div>
            {payError && (
              <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
                {payError}
              </div>
            )}
            <form onSubmit={handleSaveSupplierPayment} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Supplier
                </label>
                <select
                  required
                  value={payForm.supplier_id}
                  onChange={(e) =>
                    setPayForm({
                      ...payForm,
                      supplier_id: e.target.value,
                      order_allocation_id: '',
                      purchase_id: '',
                    })
                  }
                  className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                >
                  <option value="">Select supplier...</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Order Allocation (Optional)
                </label>
                <select
                  value={payForm.order_allocation_id}
                  onChange={(e) =>
                    setPayForm({
                      ...payForm,
                      order_allocation_id: e.target.value,
                      purchase_id: '',
                    })
                  }
                  className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                >
                  <option value="">General supplier account payment</option>
                  {(payables?.allocations ?? [])
                    .filter((a) => String(a.supplier_id) === payForm.supplier_id)
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.order_number} · {a.material_name} (Due:{' '}
                        {a.balance_due.toLocaleString()} {a.currency})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Stock Purchase PO (Optional)
                </label>
                <select
                  value={payForm.purchase_id}
                  onChange={(e) =>
                    setPayForm({
                      ...payForm,
                      purchase_id: e.target.value,
                      order_allocation_id: '',
                    })
                  }
                  className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                >
                  <option value="">None (not tied to a PO)</option>
                  {(payables?.purchases ?? [])
                    .filter(
                      (po) =>
                        String(po.supplier_id) === payForm.supplier_id &&
                        po.balance_due > 0
                    )
                    .map((po) => (
                      <option key={po.id} value={po.id}>
                        {po.reference_no} ({po.purchase_date}) · Due:{' '}
                        {po.balance_due.toLocaleString()} {po.currency}
                      </option>
                    ))}
                </select>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    Amount
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={payForm.amount}
                    onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                    className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    Payment Date
                  </label>
                  <input
                    type="date"
                    required
                    value={payForm.payment_date}
                    onChange={(e) =>
                      setPayForm({ ...payForm, payment_date: e.target.value })
                    }
                    className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                  />
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    Payment Method
                  </label>
                  <select
                    value={payForm.payment_method}
                    onChange={(e) =>
                      setPayForm({
                        ...payForm,
                        payment_method: e.target.value as PaymentMethodValue,
                      })
                    }
                    className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                  >
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="mobile_money">Mobile Money</option>
                    <option value="cash">Cash</option>
                    <option value="cheque">Cheque</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    Reference (Txn / Cheque #)
                  </label>
                  <input
                    type="text"
                    value={payForm.reference}
                    onChange={(e) =>
                      setPayForm({ ...payForm, reference: e.target.value })
                    }
                    className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Notes
                </label>
                <textarea
                  rows={2}
                  value={payForm.notes}
                  onChange={(e) => setPayForm({ ...payForm, notes: e.target.value })}
                  className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayModalOpen(false)}
                  className="rounded-lg border border-[#bcd8e7] px-4 py-2 text-sm font-medium text-[#3d637a] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={paySaving}
                  className="rounded-lg bg-[#0a3654] px-4 py-2 text-sm font-semibold text-white cursor-pointer"
                >
                  {paySaving ? 'Saving...' : 'Record Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {supplierModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#041c2c]/60 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#cbe2ee] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-[#082e49]">
                {editingSupplier ? `Edit ${editingSupplier.name}` : 'New Supplier'}
              </h2>
              <button
                type="button"
                onClick={() => setSupplierModalOpen(false)}
                className="text-sm text-[#557a90] hover:text-[#082e49] cursor-pointer"
              >
                Close
              </button>
            </div>
            {formError && (
              <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
                {formError}
              </div>
            )}
            <form onSubmit={handleSaveSupplier} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    Supplier Name
                  </label>
                  <input
                    type="text"
                    required
                    value={supplierForm.name}
                    onChange={(e) =>
                      setSupplierForm({ ...supplierForm, name: e.target.value })
                    }
                    className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    Contact Person
                  </label>
                  <input
                    type="text"
                    value={supplierForm.contact_person}
                    onChange={(e) =>
                      setSupplierForm({ ...supplierForm, contact_person: e.target.value })
                    }
                    className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                  />
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    Phone
                  </label>
                  <input
                    type="text"
                    value={supplierForm.phone}
                    onChange={(e) =>
                      setSupplierForm({ ...supplierForm, phone: e.target.value })
                    }
                    className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#0a3654] mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    value={supplierForm.email}
                    onChange={(e) =>
                      setSupplierForm({ ...supplierForm, email: e.target.value })
                    }
                    className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Address
                </label>
                <input
                  type="text"
                  value={supplierForm.address}
                  onChange={(e) =>
                    setSupplierForm({ ...supplierForm, address: e.target.value })
                  }
                  className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Default Rental / Payment Terms
                </label>
                <input
                  type="text"
                  value={supplierForm.default_terms}
                  onChange={(e) =>
                    setSupplierForm({ ...supplierForm, default_terms: e.target.value })
                  }
                  className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-[#082e49]">
                <input
                  type="checkbox"
                  checked={supplierForm.is_active}
                  onChange={(e) =>
                    setSupplierForm({ ...supplierForm, is_active: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-[#bcd8e7] accent-[#0d9488]"
                />
                <span>Active supplier</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSupplierModalOpen(false)}
                  className="rounded-lg border border-[#bcd8e7] px-4 py-2 text-sm font-medium text-[#3d637a] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#0a3654] px-4 py-2 text-sm font-semibold text-white cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Supplier'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {locationModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#041c2c]/60 p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#cbe2ee] bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-[#082e49]">
                {editingLocation ? `Edit ${editingLocation.code}` : 'New Yard / Store'}
              </h2>
              <button
                type="button"
                onClick={() => setLocationModalOpen(false)}
                className="text-sm text-[#557a90] hover:text-[#082e49] cursor-pointer"
              >
                Close
              </button>
            </div>
            {formError && (
              <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
                {formError}
              </div>
            )}
            <form onSubmit={handleSaveLocation} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Location Code
                </label>
                <input
                  type="text"
                  required
                  value={locationForm.code}
                  onChange={(e) =>
                    setLocationForm({ ...locationForm, code: e.target.value })
                  }
                  placeholder="e.g. KGL-MAIN"
                  className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 font-mono text-sm uppercase text-[#082e49]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Yard / Store Name
                </label>
                <input
                  type="text"
                  required
                  value={locationForm.name}
                  onChange={(e) =>
                    setLocationForm({ ...locationForm, name: e.target.value })
                  }
                  className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#0a3654] mb-1">
                  Address
                </label>
                <input
                  type="text"
                  value={locationForm.address}
                  onChange={(e) =>
                    setLocationForm({ ...locationForm, address: e.target.value })
                  }
                  className="w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-[#082e49]">
                <input
                  type="checkbox"
                  checked={locationForm.is_active}
                  onChange={(e) =>
                    setLocationForm({ ...locationForm, is_active: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-[#bcd8e7] accent-[#0d9488]"
                />
                <span>Active yard location</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setLocationModalOpen(false)}
                  className="rounded-lg border border-[#bcd8e7] px-4 py-2 text-sm font-medium text-[#3d637a] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#0a3654] px-4 py-2 text-sm font-semibold text-white cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Yard'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.label ?? 'record'}?`}
        description="Records with existing purchase or stock movement history cannot be deleted and must be deactivated instead."
        loading={deleting}
        error={deleteError}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </AppShell>
  );
}

export default function SuppliersAndYardsPage() {
  return (
    <Suspense
      fallback={
        <AppShell title="Suppliers & Yards">
          <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-sm text-[#557a90]">
            Loading suppliers and yards...
          </div>
        </AppShell>
      }
    >
      <SuppliersAndYardsContent />
    </Suspense>
  );
}
