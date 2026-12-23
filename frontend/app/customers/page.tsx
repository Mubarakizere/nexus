'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { FormEvent, Suspense, useEffect, useState } from 'react';
import { AppShell } from '@/components/app-shell';
import { useAuth } from '@/components/auth-provider';
import { ConfirmDeleteModal } from '@/components/confirm-delete-modal';
import { PaginationBar } from '@/components/pagination-bar';
import { useToast } from '@/components/toast-provider';
import { ApiError, apiRequest } from '@/lib/api';
import type { CustomerItem, JobSiteItem, PaginatedResponse } from '@/lib/types';

type CustomerTab = 'customers' | 'sites';

interface CustomerFormState {
  name: string;
  contact_person: string;
  phone: string;
  email: string;
  billing_address: string;
  tax_id: string;
  notes: string;
  is_active: boolean;
}

interface SiteFormState {
  customer_id: string;
  site_name: string;
  address: string;
  site_contact: string;
  phone: string;
  delivery_notes: string;
  is_active: boolean;
}

const EMPTY_CUSTOMER_FORM: CustomerFormState = {
  name: '',
  contact_person: '',
  phone: '',
  email: '',
  billing_address: '',
  tax_id: '',
  notes: '',
  is_active: true,
};

const EMPTY_SITE_FORM: SiteFormState = {
  customer_id: '',
  site_name: '',
  address: '',
  site_contact: '',
  phone: '',
  delivery_notes: '',
  is_active: true,
};

function CustomersContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { user, hasPermission } = useAuth();
  const toast = useToast();

  const canManage = hasPermission('manage_customers');
  const canView =
    canManage ||
    hasPermission('manage_orders') ||
    hasPermission('view_orders') ||
    hasPermission('view_reports');

  const tabParam = searchParams.get('tab');
  const urlTab: CustomerTab | null =
    tabParam === 'customers' || tabParam === 'sites' ? tabParam : null;

  const [tabOverride, setTabOverride] = useState<{
    urlParam: string | null;
    tab: CustomerTab;
  } | null>(null);

  const tab: CustomerTab =
    tabOverride && tabOverride.urlParam === tabParam
      ? tabOverride.tab
      : urlTab ?? 'customers';

  const setTab = (nextTab: CustomerTab) => {
    setTabOverride({ urlParam: tabParam, tab: nextTab });
    router.replace(`${pathname}?tab=${nextTab}`, { scroll: false });
  };

  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [customers, setCustomers] = useState<CustomerItem[]>([]);
  const [customersLastPage, setCustomersLastPage] = useState(1);
  const [customersTotal, setCustomersTotal] = useState(0);

  const [jobSites, setJobSites] = useState<JobSiteItem[]>([]);
  const [sitesLastPage, setSitesLastPage] = useState(1);
  const [sitesTotal, setSitesTotal] = useState(0);

  const [detailCustomer, setDetailCustomer] = useState<CustomerItem | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerItem | null>(null);
  const [customerForm, setCustomerForm] = useState<CustomerFormState>(EMPTY_CUSTOMER_FORM);

  const [siteModalOpen, setSiteModalOpen] = useState(false);
  const [editingSite, setEditingSite] = useState<JobSiteItem | null>(null);
  const [siteForm, setSiteForm] = useState<SiteFormState>(EMPTY_SITE_FORM);

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<{
    kind: 'customer' | 'site';
    id: number;
    label: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const requestKey = `${tab}|${page}|${search.trim()}|${reloadNonce}`;
  const loading = Boolean(user && canView && loadedKey !== requestKey);

  useEffect(() => {
    if (!user || !canView) return;

    let cancelled = false;
    const params = new URLSearchParams({ page: String(page), per_page: '10' });
    if (search.trim()) params.set('search', search.trim());

    Promise.all([
      apiRequest<PaginatedResponse<CustomerItem>>(`/customers?${params.toString()}`),
      apiRequest<PaginatedResponse<JobSiteItem>>(`/job-sites?${params.toString()}`),
    ])
      .then(([custRes, siteRes]) => {
        if (cancelled) return;
        setCustomers(custRes.data);
        setCustomersLastPage(custRes.meta.last_page);
        setCustomersTotal(custRes.meta.total);
        setJobSites(siteRes.data);
        setSitesLastPage(siteRes.meta.last_page);
        setSitesTotal(siteRes.meta.total);
        setError(null);
        setLoadedKey(requestKey);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Failed to load customers.');
        setLoadedKey(requestKey);
      });

    return () => {
      cancelled = true;
    };
  }, [user, canView, page, search, requestKey]);

  const loadCustomerDetail = async (customerId: number) => {
    setLoadingDetail(true);
    try {
      const res = await apiRequest<{ customer: CustomerItem }>(`/customers/${customerId}`);
      setDetailCustomer(res.customer);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to load customer details.');
    } finally {
      setLoadingDetail(false);
    }
  };

  const openCustomerModal = (customer?: CustomerItem) => {
    setEditingCustomer(customer ?? null);
    setCustomerForm(
      customer
        ? {
            name: customer.name,
            contact_person: customer.contact_person ?? '',
            phone: customer.phone ?? '',
            email: customer.email ?? '',
            billing_address: customer.billing_address ?? '',
            tax_id: customer.tax_id ?? '',
            notes: customer.notes ?? '',
            is_active: customer.is_active,
          }
        : EMPTY_CUSTOMER_FORM
    );
    setFormError(null);
    setCustomerModalOpen(true);
  };

  const openSiteModal = (site?: JobSiteItem, defaultCustomerId?: number) => {
    setEditingSite(site ?? null);
    setSiteForm(
      site
        ? {
            customer_id: String(site.customer_id),
            site_name: site.site_name,
            address: site.address ?? '',
            site_contact: site.site_contact ?? '',
            phone: site.phone ?? '',
            delivery_notes: site.delivery_notes ?? '',
            is_active: site.is_active,
          }
        : {
            ...EMPTY_SITE_FORM,
            customer_id: defaultCustomerId
              ? String(defaultCustomerId)
              : customers[0]?.id
                ? String(customers[0].id)
                : '',
          }
    );
    setFormError(null);
    setSiteModalOpen(true);
  };

  const handleSaveCustomer = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setFormError(null);

    try {
      const payload = {
        name: customerForm.name,
        contact_person: customerForm.contact_person || null,
        phone: customerForm.phone || null,
        email: customerForm.email || null,
        billing_address: customerForm.billing_address || null,
        tax_id: customerForm.tax_id || null,
        notes: customerForm.notes || null,
        is_active: customerForm.is_active,
      };

      if (editingCustomer) {
        await apiRequest(`/customers/${editingCustomer.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        toast.success('Customer updated.');
        if (detailCustomer?.id === editingCustomer.id) {
          void loadCustomerDetail(editingCustomer.id);
        }
      } else {
        await apiRequest('/customers', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        toast.success('Customer created.');
      }

      setCustomerModalOpen(false);
      setReloadNonce((n) => n + 1);
    } catch (err: unknown) {
      const msg =
        err instanceof ApiError ? err.message : 'Unable to save customer.';
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSite = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setFormError(null);

    try {
      const payload = {
        customer_id: Number(siteForm.customer_id),
        site_name: siteForm.site_name,
        address: siteForm.address || null,
        site_contact: siteForm.site_contact || null,
        phone: siteForm.phone || null,
        delivery_notes: siteForm.delivery_notes || null,
        is_active: siteForm.is_active,
      };

      if (editingSite) {
        await apiRequest(`/job-sites/${editingSite.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        toast.success('Job site updated.');
      } else {
        await apiRequest('/job-sites', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        toast.success('Job site added.');
      }

      setSiteModalOpen(false);
      setReloadNonce((n) => n + 1);
      if (detailCustomer && Number(siteForm.customer_id) === detailCustomer.id) {
        void loadCustomerDetail(detailCustomer.id);
      }
    } catch (err: unknown) {
      const msg =
        err instanceof ApiError ? err.message : 'Unable to save job site.';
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
        deleteTarget.kind === 'customer'
          ? `/customers/${deleteTarget.id}`
          : `/job-sites/${deleteTarget.id}`;

      await apiRequest(endpoint, { method: 'DELETE' });
      toast.success(
        deleteTarget.kind === 'customer' ? 'Customer deleted.' : 'Job site deleted.'
      );

      if (deleteTarget.kind === 'customer' && detailCustomer?.id === deleteTarget.id) {
        setDetailCustomer(null);
      } else if (deleteTarget.kind === 'site' && detailCustomer) {
        void loadCustomerDetail(detailCustomer.id);
      }

      setDeleteTarget(null);
      setReloadNonce((n) => n + 1);
    } catch (err: unknown) {
      const msg = err instanceof ApiError ? err.message : 'Delete failed.';
      setDeleteError(msg);
      toast.error(msg);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AppShell
      title="Customers & Sites"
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
          Your role does not have permission to view customers.
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#cbe2ee] pb-3">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setTab('customers');
                  setPage(1);
                }}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                  tab === 'customers'
                    ? 'bg-[#0a3654] text-white'
                    : 'border border-[#cbe2ee] bg-white text-[#3d637a] hover:border-[#0d9488]'
                }`}
              >
                Customers ({customersTotal})
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('sites');
                  setPage(1);
                }}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                  tab === 'sites'
                    ? 'bg-[#0a3654] text-white'
                    : 'border border-[#cbe2ee] bg-white text-[#3d637a] hover:border-[#0d9488]'
                }`}
              >
                Job Sites ({sitesTotal})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search customer, site, phone..."
                className="w-56 rounded-lg border border-[#bcd8e7] bg-white px-3 py-1.5 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
              />
              {canManage && (
                <button
                  type="button"
                  onClick={() =>
                    tab === 'customers' ? openCustomerModal() : openSiteModal()
                  }
                  className="rounded-lg bg-[#14b8a6] px-3.5 py-2 text-xs font-semibold text-[#04282b] hover:bg-[#2dd4bf] cursor-pointer"
                >
                  {tab === 'customers' ? '+ Add Customer' : '+ Add Site'}
                </button>
              )}
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {error}
            </div>
          )}

          {tab === 'customers' ? (
            <>
              <div className="grid gap-3 md:hidden">
                {loading ? (
                  <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
                    Loading customers...
                  </div>
                ) : customers.length === 0 ? (
                  <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
                    No customers found.
                  </div>
                ) : (
                  customers.map((c) => (
                    <div
                      key={c.id}
                      className="rounded-xl border border-[#cbe2ee] bg-white p-4 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-[#082e49] truncate">{c.name}</p>
                          <p className="text-xs text-[#557a90] truncate">
                            {c.contact_person ?? c.phone ?? '—'}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            c.is_active
                              ? 'bg-[#14b8a6]/15 text-[#0f766e]'
                              : 'bg-[#eef7fc] text-[#557a90]'
                          }`}
                        >
                          {c.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                      <p className="text-xs text-[#3d637a]">
                        {c.job_sites_count ?? 0} job sites · {c.stock_reservations_count ?? 0} holds
                      </p>
                      <div className="flex justify-end gap-1.5 border-t border-[#e1f0f8] pt-2.5 text-xs">
                        <button
                          type="button"
                          onClick={() => void loadCustomerDetail(c.id)}
                          className="rounded-md border border-[#bcd8e7] bg-[#eef7fc] px-2.5 py-1 font-medium text-[#0a3654]"
                        >
                          Sites
                        </button>
                        {canManage && (
                          <>
                            <button
                              type="button"
                              onClick={() => openCustomerModal(c)}
                              className="rounded-md border border-[#bcd8e7] px-2.5 py-1 font-medium text-[#0a3654]"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError(null);
                                setDeleteTarget({
                                  kind: 'customer',
                                  id: c.id,
                                  label: c.name,
                                });
                              }}
                              className="rounded-md border border-rose-200 px-2.5 py-1 font-medium text-rose-700"
                            >
                              Delete
                            </button>
                          </>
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
                      <th className="w-[26%] px-3 py-2.5">Customer</th>
                      <th className="w-[24%] px-3 py-2.5">Contact</th>
                      <th className="w-[14%] px-3 py-2.5">Sites &amp; Holds</th>
                      <th className="w-[12%] px-3 py-2.5">Status</th>
                      <th className="w-[24%] px-3 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e1f0f8]">
                    {loading ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-[#557a90]">
                          Loading customers...
                        </td>
                      </tr>
                    ) : customers.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-[#557a90]">
                          No customers found.
                        </td>
                      </tr>
                    ) : (
                      customers.map((c) => (
                        <tr key={c.id} className="hover:bg-[#f4fafe]">
                          <td className="px-3 py-2.5">
                            <p className="font-medium text-[#082e49] truncate">{c.name}</p>
                            {c.tax_id && (
                              <p className="font-mono text-xs text-[#557a90] truncate">
                                TIN {c.tax_id}
                              </p>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-xs text-[#3d637a]">
                            <p className="font-medium text-[#082e49] truncate">
                              {c.contact_person ?? '—'}
                            </p>
                            <p className="font-mono text-[#557a90] truncate">
                              {[c.phone, c.email].filter(Boolean).join(' · ') || '—'}
                            </p>
                          </td>
                          <td className="px-3 py-2.5 text-xs text-[#3d637a]">
                            <span>{c.job_sites_count ?? 0} sites</span>
                            <span className="text-[#9ec6dc]"> · </span>
                            <span>{c.stock_reservations_count ?? 0} holds</span>
                          </td>
                          <td className="px-3 py-2.5">
                            <span
                              className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                                c.is_active
                                  ? 'bg-[#14b8a6]/15 text-[#0f766e]'
                                  : 'bg-[#eef7fc] text-[#557a90]'
                              }`}
                            >
                              {c.is_active ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void loadCustomerDetail(c.id)}
                                className="rounded-md border border-[#bcd8e7] bg-[#eef7fc] px-2 py-1 text-xs font-medium text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
                              >
                                Sites
                              </button>
                              {canManage && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openCustomerModal(c)}
                                    className="rounded-md border border-[#bcd8e7] px-2 py-1 text-xs font-medium text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
                                  >
                                    Edit
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setDeleteError(null);
                                      setDeleteTarget({
                                        kind: 'customer',
                                        id: c.id,
                                        label: c.name,
                                      });
                                    }}
                                    className="rounded-md border border-rose-200 px-2 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
                                  >
                                    Delete
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <PaginationBar
                page={page}
                lastPage={customersLastPage}
                onPageChange={setPage}
              />
            </>
          ) : (
            <>
              <div className="grid gap-3 md:hidden">
                {loading ? (
                  <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
                    Loading job sites...
                  </div>
                ) : jobSites.length === 0 ? (
                  <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
                    No job sites found.
                  </div>
                ) : (
                  jobSites.map((site) => (
                    <div
                      key={site.id}
                      className="rounded-xl border border-[#cbe2ee] bg-white p-4 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-[#082e49] truncate">
                            {site.site_name}
                          </p>
                          <p className="text-xs text-[#0f766e] truncate">
                            {site.customer?.name ?? '—'}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            site.is_active
                              ? 'bg-[#14b8a6]/15 text-[#0f766e]'
                              : 'bg-[#eef7fc] text-[#557a90]'
                          }`}
                        >
                          {site.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                      <p className="text-xs text-[#557a90] truncate">
                        {[site.address, site.site_contact, site.phone]
                          .filter(Boolean)
                          .join(' · ') || '—'}
                      </p>
                      {canManage && (
                        <div className="flex justify-end gap-1.5 border-t border-[#e1f0f8] pt-2 text-xs">
                          <button
                            type="button"
                            onClick={() => openSiteModal(site)}
                            className="rounded-md border border-[#bcd8e7] px-2.5 py-1 font-medium text-[#0a3654]"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteError(null);
                              setDeleteTarget({
                                kind: 'site',
                                id: site.id,
                                label: site.site_name,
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
                      <th className="w-[24%] px-3 py-2.5">Job Site</th>
                      <th className="w-[20%] px-3 py-2.5">Customer</th>
                      <th className="w-[26%] px-3 py-2.5">Contact &amp; Address</th>
                      <th className="w-[12%] px-3 py-2.5">Status</th>
                      {canManage && <th className="w-[18%] px-3 py-2.5 text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e1f0f8]">
                    {loading ? (
                      <tr>
                        <td
                          colSpan={canManage ? 5 : 4}
                          className="px-4 py-8 text-center text-[#557a90]"
                        >
                          Loading job sites...
                        </td>
                      </tr>
                    ) : jobSites.length === 0 ? (
                      <tr>
                        <td
                          colSpan={canManage ? 5 : 4}
                          className="px-4 py-8 text-center text-[#557a90]"
                        >
                          No job sites found.
                        </td>
                      </tr>
                    ) : (
                      jobSites.map((site) => (
                        <tr key={site.id} className="hover:bg-[#f4fafe]">
                          <td className="px-3 py-2.5">
                            <p className="font-medium text-[#082e49] truncate">
                              {site.site_name}
                            </p>
                            {site.delivery_notes && (
                              <p className="text-xs text-[#557a90] truncate">
                                {site.delivery_notes}
                              </p>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-xs font-medium text-[#0a3654] truncate">
                            {site.customer?.name ?? '—'}
                          </td>
                          <td className="px-3 py-2.5 text-xs text-[#3d637a]">
                            <p className="truncate">
                              {[site.site_contact, site.phone].filter(Boolean).join(' · ') || '—'}
                            </p>
                            {site.address && (
                              <p className="text-[#557a90] truncate">{site.address}</p>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            <span
                              className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                                site.is_active
                                  ? 'bg-[#14b8a6]/15 text-[#0f766e]'
                                  : 'bg-[#eef7fc] text-[#557a90]'
                              }`}
                            >
                              {site.is_active ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          {canManage && (
                            <td className="px-3 py-2.5 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openSiteModal(site)}
                                  className="rounded-md border border-[#bcd8e7] px-2 py-1 text-xs font-medium text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDeleteError(null);
                                    setDeleteTarget({
                                      kind: 'site',
                                      id: site.id,
                                      label: site.site_name,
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

              <PaginationBar
                page={page}
                lastPage={sitesLastPage}
                onPageChange={setPage}
              />
            </>
          )}
        </div>
      )}

      {detailCustomer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#041c2c]/60 p-4"
          onClick={() => setDetailCustomer(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-2xl border border-[#cbe2ee] bg-white shadow-xl max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="border-b border-[#e1f0f8] px-6 py-4 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-[#082e49] truncate">
                  {detailCustomer.name}
                </h2>
                <p className="text-xs text-[#557a90]">
                  {[
                    detailCustomer.contact_person,
                    detailCustomer.phone,
                    detailCustomer.tax_id ? `TIN ${detailCustomer.tax_id}` : null,
                  ]
                    .filter(Boolean)
                    .join(' · ') || 'Customer account'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailCustomer(null)}
                className="rounded-md border border-[#cbe2ee] px-2.5 py-1 text-xs text-[#3d637a] hover:border-[#0a3654] cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6">
              {loadingDetail ? (
                <p className="text-xs text-[#557a90]">Refreshing details...</p>
              ) : null}

              {detailCustomer.billing_address && (
                <div className="rounded-xl border border-[#e1f0f8] bg-[#eef7fc]/60 px-4 py-3 text-xs text-[#3d637a]">
                  <span className="font-semibold text-[#082e49]">Billing: </span>
                  {detailCustomer.billing_address}
                </div>
              )}

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-mono uppercase tracking-wider text-[#557a90]">
                    Job Sites ({detailCustomer.job_sites?.length ?? 0})
                  </h3>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => openSiteModal(undefined, detailCustomer.id)}
                      className="rounded-lg bg-[#14b8a6] px-3 py-1.5 text-xs font-semibold text-[#04282b] hover:bg-[#2dd4bf] cursor-pointer"
                    >
                      + Add Job Site
                    </button>
                  )}
                </div>

                {(detailCustomer.job_sites?.length ?? 0) === 0 ? (
                  <p className="rounded-xl border border-[#e1f0f8] px-4 py-4 text-xs text-[#557a90]">
                    No job sites linked to this customer yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {detailCustomer.job_sites?.map((site) => (
                      <div
                        key={site.id}
                        className="rounded-xl border border-[#cbe2ee] px-4 py-3 flex items-start justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#082e49]">
                            {site.site_name}
                          </p>
                          <p className="text-xs text-[#557a90]">
                            {[site.address, site.site_contact, site.phone]
                              .filter(Boolean)
                              .join(' · ') || 'No site address'}
                          </p>
                          {site.delivery_notes && (
                            <p className="mt-1 text-xs text-[#3d637a]">
                              {site.delivery_notes}
                            </p>
                          )}
                        </div>
                        {canManage && (
                          <div className="flex shrink-0 gap-1.5 text-xs">
                            <button
                              type="button"
                              onClick={() => openSiteModal(site)}
                              className="rounded-md border border-[#bcd8e7] px-2 py-1 text-[#0a3654] cursor-pointer"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setDeleteError(null);
                                setDeleteTarget({
                                  kind: 'site',
                                  id: site.id,
                                  label: site.site_name,
                                });
                              }}
                              className="rounded-md border border-rose-200 px-2 py-1 text-rose-700 cursor-pointer"
                            >
                              Delete
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-mono uppercase tracking-wider text-[#557a90]">
                    Rental Orders ({detailCustomer.rental_orders?.length ?? 0})
                  </h3>
                  <Link
                    href="/orders"
                    className="text-xs font-medium text-[#0f766e] hover:underline"
                  >
                    Open Orders
                  </Link>
                </div>
                {(detailCustomer.rental_orders?.length ?? 0) === 0 ? (
                  <p className="rounded-xl border border-[#e1f0f8] px-4 py-3 text-xs text-[#557a90]">
                    No rental orders yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {detailCustomer.rental_orders?.map((ord) => (
                      <div
                        key={ord.id}
                        className="rounded-xl border border-[#cbe2ee] bg-white px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#082e49] truncate">
                            {ord.order_number}
                            {ord.is_mixed_source ? ' · Mixed' : ''}
                          </p>
                          <p className="text-[#557a90] truncate">
                            {ord.start_date} to {ord.expected_return_date}
                            {ord.job_site ? ` · ${ord.job_site.site_name}` : ''}
                          </p>
                        </div>
                        <span className="shrink-0 font-mono font-semibold text-[#0a3654]">
                          {Number(ord.total_amount).toLocaleString()} {ord.currency}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                <h3 className="text-xs font-mono uppercase tracking-wider text-[#557a90]">
                  Stock Holds ({detailCustomer.stock_reservations?.length ?? 0})
                </h3>
                {(detailCustomer.stock_reservations?.length ?? 0) === 0 ? (
                  <p className="rounded-xl border border-[#e1f0f8] px-4 py-4 text-xs text-[#557a90]">
                    No active holds or rental orders yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {detailCustomer.stock_reservations?.map((res) => (
                      <div
                        key={res.id}
                        className="rounded-xl border border-[#e1f0f8] bg-[#f4fafe] px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-[#082e49] truncate">
                            {res.reference_code} · {res.material?.name ?? 'Material'}
                          </p>
                          <p className="text-[#557a90]">
                            {res.start_date} to {res.end_date}
                            {res.job_site ? ` · ${res.job_site.site_name}` : ''}
                          </p>
                        </div>
                        <span className="shrink-0 font-mono font-semibold text-[#0a3654]">
                          {res.unreturned_qty}/{res.allocated_qty} out
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {customerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#041c2c]/60 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#cbe2ee] bg-white p-6 shadow-xl">
            <h2 className="text-base font-semibold text-[#082e49]">
              {editingCustomer ? `Edit ${editingCustomer.name}` : 'New Customer'}
            </h2>
            <form onSubmit={handleSaveCustomer} className="mt-4 space-y-3.5">
              {formError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                  {formError}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-[#082e49]">
                  Company / Customer Name
                </label>
                <input
                  type="text"
                  required
                  value={customerForm.name}
                  onChange={(e) =>
                    setCustomerForm((f) => ({ ...f, name: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#082e49]">
                    Contact Person
                  </label>
                  <input
                    type="text"
                    value={customerForm.contact_person}
                    onChange={(e) =>
                      setCustomerForm((f) => ({ ...f, contact_person: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#082e49]">
                    Phone
                  </label>
                  <input
                    type="text"
                    value={customerForm.phone}
                    onChange={(e) =>
                      setCustomerForm((f) => ({ ...f, phone: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#082e49]">
                    Email
                  </label>
                  <input
                    type="email"
                    value={customerForm.email}
                    onChange={(e) =>
                      setCustomerForm((f) => ({ ...f, email: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#082e49]">
                    Tax ID / TIN
                  </label>
                  <input
                    type="text"
                    value={customerForm.tax_id}
                    onChange={(e) =>
                      setCustomerForm((f) => ({ ...f, tax_id: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#082e49]">
                  Billing Address
                </label>
                <input
                  type="text"
                  value={customerForm.billing_address}
                  onChange={(e) =>
                    setCustomerForm((f) => ({ ...f, billing_address: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#082e49]">
                  Notes
                </label>
                <textarea
                  rows={2}
                  value={customerForm.notes}
                  onChange={(e) =>
                    setCustomerForm((f) => ({ ...f, notes: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                />
              </div>
              {editingCustomer && (
                <label className="flex items-center gap-2 text-xs text-[#082e49]">
                  <input
                    type="checkbox"
                    checked={customerForm.is_active}
                    onChange={(e) =>
                      setCustomerForm((f) => ({ ...f, is_active: e.target.checked }))
                    }
                  />
                  Active customer
                </label>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCustomerModalOpen(false)}
                  className="rounded-lg border border-[#bcd8e7] px-4 py-2 text-sm text-[#3d637a] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#0a3654] px-4 py-2 text-sm font-semibold text-white cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {siteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#041c2c]/60 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#cbe2ee] bg-white p-6 shadow-xl">
            <h2 className="text-base font-semibold text-[#082e49]">
              {editingSite ? `Edit ${editingSite.site_name}` : 'New Job Site'}
            </h2>
            <form onSubmit={handleSaveSite} className="mt-4 space-y-3.5">
              {formError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                  {formError}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-[#082e49]">
                  Customer
                </label>
                <select
                  required
                  value={siteForm.customer_id}
                  onChange={(e) =>
                    setSiteForm((f) => ({ ...f, customer_id: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-[#bcd8e7] bg-white px-3 py-2 text-sm text-[#082e49]"
                >
                  <option value="">Select customer...</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#082e49]">
                  Site / Project Name
                </label>
                <input
                  type="text"
                  required
                  value={siteForm.site_name}
                  onChange={(e) =>
                    setSiteForm((f) => ({ ...f, site_name: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#082e49]">
                  Site Address
                </label>
                <input
                  type="text"
                  value={siteForm.address}
                  onChange={(e) =>
                    setSiteForm((f) => ({ ...f, address: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#082e49]">
                    Site Contact
                  </label>
                  <input
                    type="text"
                    value={siteForm.site_contact}
                    onChange={(e) =>
                      setSiteForm((f) => ({ ...f, site_contact: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#082e49]">
                    Phone
                  </label>
                  <input
                    type="text"
                    value={siteForm.phone}
                    onChange={(e) =>
                      setSiteForm((f) => ({ ...f, phone: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#082e49]">
                  Delivery Notes
                </label>
                <textarea
                  rows={2}
                  value={siteForm.delivery_notes}
                  onChange={(e) =>
                    setSiteForm((f) => ({ ...f, delivery_notes: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                />
              </div>
              {editingSite && (
                <label className="flex items-center gap-2 text-xs text-[#082e49]">
                  <input
                    type="checkbox"
                    checked={siteForm.is_active}
                    onChange={(e) =>
                      setSiteForm((f) => ({ ...f, is_active: e.target.checked }))
                    }
                  />
                  Active site
                </label>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSiteModalOpen(false)}
                  className="rounded-lg border border-[#bcd8e7] px-4 py-2 text-sm text-[#3d637a] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#0a3654] px-4 py-2 text-sm font-semibold text-white cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Site'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.label ?? 'record'}?`}
        description="Customers or sites with existing rental reservations cannot be deleted and must be deactivated instead."
        loading={deleting}
        error={deleteError}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </AppShell>
  );
}

export default function CustomersPage() {
  return (
    <Suspense
      fallback={
        <AppShell title="Customers & Sites">
          <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-sm text-[#557a90]">
            Loading customers and job sites...
          </div>
        </AppShell>
      }
    >
      <CustomersContent />
    </Suspense>
  );
}
