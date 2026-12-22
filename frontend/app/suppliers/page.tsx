'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { FormEvent, Suspense, useEffect, useState } from 'react';
import { AppShell } from '@/components/app-shell';
import { useAuth } from '@/components/auth-provider';
import { ConfirmDeleteModal } from '@/components/confirm-delete-modal';
import { useToast } from '@/components/toast-provider';
import { ApiError, apiRequest } from '@/lib/api';
import type { LocationItem, PaginatedResponse, SupplierItem } from '@/lib/types';

type Tab = 'suppliers' | 'locations';

function SuppliersAndYardsContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { user, hasPermission } = useAuth();
  const toast = useToast();
  const canManage = hasPermission('manage_catalogue') || hasPermission('manage_stock');
  const canView = canManage || hasPermission('view_catalogue') || hasPermission('view_stock');

  const tabParam = searchParams.get('tab');
  const urlTab: Tab | null =
    tabParam === 'suppliers' || tabParam === 'locations' ? tabParam : null;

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
    ])
      .then(([supRes, locRes]) => {
        if (cancelled) return;
        setSuppliers(supRes.data);
        setLocations(locRes.data);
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
            </div>

            <div className="flex items-center gap-3">
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter..."
                className="w-52 rounded-lg border border-[#bcd8e7] bg-white px-3 py-1.5 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
              />
              {canManage && (
                <button
                  type="button"
                  onClick={() =>
                    tab === 'suppliers' ? openSupplierModal() : openLocationModal()
                  }
                  className="rounded-lg bg-[#14b8a6] px-3.5 py-2 text-xs font-semibold text-[#04282b] hover:bg-[#2dd4bf] cursor-pointer"
                >
                  {tab === 'suppliers' ? '+ Add Supplier' : '+ Add Yard'}
                </button>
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
