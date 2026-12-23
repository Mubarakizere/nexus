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
import type {
  AvailabilityMaterialRow,
  CustomerItem,
  LocationItem,
  MaterialCategoryItem,
  MaterialItem,
  PaginatedResponse,
  RatePeriodTypeValue,
  RatePlanItem,
} from '@/lib/types';

type RatesTab = 'rates' | 'availability';

function localIsoDate(offsetDays = 0): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + offsetDays);
  const year = dt.getFullYear();
  const month = String(dt.getMonth() + 1).padStart(2, '0');
  const day = String(dt.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

interface RateFormState {
  material_id: string;
  name: string;
  period_type: RatePeriodTypeValue;
  custom_days: string;
  rate_amount: string;
  currency: string;
  effective_from: string;
  effective_to: string;
  applicable_unit: string;
  is_active: boolean;
  notes: string;
}

function emptyRateForm(currency: string): RateFormState {
  return {
    material_id: '',
    name: '',
    period_type: 'daily',
    custom_days: '',
    rate_amount: '',
    currency,
    effective_from: '',
    effective_to: '',
    applicable_unit: '',
    is_active: true,
    notes: '',
  };
}

function RatesAndAvailabilityContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { user, companySettings, hasPermission, hasRole } = useAuth();
  const toast = useToast();

  const canView =
    hasPermission('manage_catalogue') ||
    hasPermission('view_catalogue') ||
    hasPermission('manage_stock') ||
    hasPermission('view_stock') ||
    hasPermission('manage_orders') ||
    hasPermission('view_orders');
  const canManageRates = hasRole('admin', 'manager');
  const canCreateHold = hasRole('admin', 'manager', 'sales');
  const canUpdateHold = hasRole('admin', 'manager', 'sales', 'store');

  const tabParam = searchParams.get('tab');
  const urlTab: RatesTab | null =
    tabParam === 'rates' || tabParam === 'availability' ? tabParam : null;

  const [tabOverride, setTabOverride] = useState<{
    urlParam: string | null;
    tab: RatesTab;
  } | null>(null);

  const tab: RatesTab =
    tabOverride && tabOverride.urlParam === tabParam
      ? tabOverride.tab
      : urlTab ?? 'rates';

  const setTab = (nextTab: RatesTab) => {
    setTabOverride({ urlParam: tabParam, tab: nextTab });
    router.replace(`${pathname}?tab=${nextTab}`, { scroll: false });
  };

  // Shared lookup options
  const [materials, setMaterials] = useState<MaterialItem[]>([]);
  const [categories, setCategories] = useState<MaterialCategoryItem[]>([]);
  const [customers, setCustomers] = useState<CustomerItem[]>([]);
  const [locations, setLocations] = useState<LocationItem[]>([]);

  // Rate plans state
  const [rates, setRates] = useState<RatePlanItem[]>([]);
  const [ratesPage, setRatesPage] = useState(1);
  const [ratesLastPage, setRatesLastPage] = useState(1);
  const [ratesTotal, setRatesTotal] = useState(0);
  const [rateSearch, setRateSearch] = useState('');
  const [rateMaterialFilter, setRateMaterialFilter] = useState('');
  const [ratePeriodFilter, setRatePeriodFilter] = useState('');
  const [rateReloadNonce, setRateReloadNonce] = useState(0);
  const [ratesLoadedKey, setRatesLoadedKey] = useState<string | null>(null);
  const [ratesError, setRatesError] = useState<string | null>(null);

  // Rate modal state
  const defaultCurrency = companySettings?.currency ?? 'RWF';
  const [rateModalOpen, setRateModalOpen] = useState(false);
  const [editingRate, setEditingRate] = useState<RatePlanItem | null>(null);
  const [rateForm, setRateForm] = useState<RateFormState>(() =>
    emptyRateForm(defaultCurrency)
  );
  const [savingRate, setSavingRate] = useState(false);
  const [rateFormError, setRateFormError] = useState<string | null>(null);
  const [deletingRate, setDeletingRate] = useState<RatePlanItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Availability checker state
  const [startDate, setStartDate] = useState(() => localIsoDate(0));
  const [endDate, setEndDate] = useState(() => localIsoDate(7));
  const [availSearch, setAvailSearch] = useState('');
  const [availCategoryId, setAvailCategoryId] = useState('');
  const [neededQty, setNeededQty] = useState('');
  const [availPage, setAvailPage] = useState(1);
  const [availRows, setAvailRows] = useState<AvailabilityMaterialRow[]>([]);
  const [availReloadNonce, setAvailReloadNonce] = useState(0);
  const [availLoadedKey, setAvailLoadedKey] = useState<string | null>(null);
  const [availError, setAvailError] = useState<string | null>(null);
  const [inspectRow, setInspectRow] = useState<AvailabilityMaterialRow | null>(null);

  // Quick hold modal (for creating date-based holds / testing availability)
  const [holdModalOpen, setHoldModalOpen] = useState(false);
  const [holdForm, setHoldForm] = useState(() => ({
    material_id: '',
    customer_id: '',
    location_id: '',
    reference_code: '',
    start_date: localIsoDate(0),
    end_date: localIsoDate(7),
    allocated_qty: '10',
    status: 'confirmed' as 'confirmed' | 'dispatched',
  }));
  const [savingHold, setSavingHold] = useState(false);
  const [holdError, setHoldError] = useState<string | null>(null);
  const [updatingHoldId, setUpdatingHoldId] = useState<number | null>(null);

  useEffect(() => {
    if (!user || !canView) return;
    let cancelled = false;

    Promise.all([
      apiRequest<PaginatedResponse<MaterialItem>>('/materials?per_page=100'),
      apiRequest<{ data: MaterialCategoryItem[] }>('/material-categories?active_only=1'),
      apiRequest<PaginatedResponse<CustomerItem>>('/customers?per_page=100'),
      apiRequest<PaginatedResponse<LocationItem>>('/locations?per_page=100'),
    ])
      .then(([matRes, catRes, custRes, locRes]) => {
        if (cancelled) return;
        setMaterials(matRes.data);
        setCategories(catRes.data);
        setCustomers(custRes.data);
        setLocations(locRes.data);
      })
      .catch(() => {
        // Primary queries report operational errors.
      });

    return () => {
      cancelled = true;
    };
  }, [user, canView]);

  const ratesRequestKey = `${ratesPage}|${rateSearch.trim()}|${rateMaterialFilter}|${ratePeriodFilter}|${rateReloadNonce}`;
  const ratesLoading = Boolean(user && canView && tab === 'rates' && ratesLoadedKey !== ratesRequestKey);

  useEffect(() => {
    if (!user || !canView || tab !== 'rates') return;
    let cancelled = false;

    const params = new URLSearchParams({ page: String(ratesPage), per_page: '8' });
    if (rateSearch.trim()) params.set('search', rateSearch.trim());
    if (rateMaterialFilter) params.set('material_id', rateMaterialFilter);
    if (ratePeriodFilter) params.set('period_type', ratePeriodFilter);

    apiRequest<PaginatedResponse<RatePlanItem>>(`/rate-plans?${params.toString()}`)
      .then((res) => {
        if (cancelled) return;
        setRates(res.data);
        setRatesLastPage(res.meta.last_page);
        setRatesTotal(res.meta.total);
        setRatesError(null);
        setRatesLoadedKey(ratesRequestKey);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setRatesError(err instanceof Error ? err.message : 'Failed to load rate plans.');
        setRatesLoadedKey(ratesRequestKey);
      });

    return () => {
      cancelled = true;
    };
  }, [user, canView, tab, ratesPage, rateSearch, rateMaterialFilter, ratePeriodFilter, ratesRequestKey]);

  const availDatesInvalid = Boolean(startDate && endDate && endDate < startDate);
  const availRequestKey = `${startDate}|${endDate}|${availSearch.trim()}|${availCategoryId}|${neededQty.trim()}|${availReloadNonce}`;
  const availLoading = Boolean(
    user &&
      canView &&
      tab === 'availability' &&
      !availDatesInvalid &&
      availLoadedKey !== availRequestKey
  );

  useEffect(() => {
    if (!user || !canView || tab !== 'availability' || availDatesInvalid) return;
    let cancelled = false;

    const params = new URLSearchParams({
      start_date: startDate,
      end_date: endDate,
    });
    if (availSearch.trim()) params.set('search', availSearch.trim());
    if (availCategoryId) params.set('category_id', availCategoryId);
    const parsedQty = Number.parseInt(neededQty.trim(), 10);
    if (!Number.isNaN(parsedQty) && parsedQty > 0) {
      params.set('requested_qty', String(parsedQty));
    }

    apiRequest<{ data: AvailabilityMaterialRow[] }>(`/availability?${params.toString()}`)
      .then((res) => {
        if (cancelled) return;
        setAvailRows(res.data);
        setAvailError(null);
        setAvailLoadedKey(availRequestKey);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setAvailError(
          err instanceof Error ? err.message : 'Failed to check availability.'
        );
        setAvailLoadedKey(availRequestKey);
      });

    return () => {
      cancelled = true;
    };
  }, [
    user,
    canView,
    tab,
    startDate,
    endDate,
    availSearch,
    availCategoryId,
    neededQty,
    availDatesInvalid,
    availRequestKey,
  ]);

  const openRateModal = (plan?: RatePlanItem) => {
    setEditingRate(plan ?? null);
    setRateForm(
      plan
        ? {
            material_id: String(plan.material_id),
            name: plan.name ?? '',
            period_type: plan.period_type,
            custom_days: plan.custom_days !== null ? String(plan.custom_days) : '',
            rate_amount: String(plan.rate_amount),
            currency: plan.currency,
            effective_from: plan.effective_from ?? '',
            effective_to: plan.effective_to ?? '',
            applicable_unit: plan.applicable_unit ?? '',
            is_active: plan.is_active,
            notes: plan.notes ?? '',
          }
        : {
            ...emptyRateForm(defaultCurrency),
            material_id: materials[0]?.id ? String(materials[0].id) : '',
          }
    );
    setRateFormError(null);
    setRateModalOpen(true);
  };

  const handleSaveRate = async (event: FormEvent) => {
    event.preventDefault();
    setSavingRate(true);
    setRateFormError(null);

    try {
      const payload = {
        material_id: Number(rateForm.material_id),
        name: rateForm.name || null,
        period_type: rateForm.period_type,
        custom_days:
          rateForm.period_type === 'custom' && rateForm.custom_days
            ? Number(rateForm.custom_days)
            : null,
        rate_amount: Number(rateForm.rate_amount),
        currency: rateForm.currency || defaultCurrency,
        effective_from: rateForm.effective_from || null,
        effective_to: rateForm.effective_to || null,
        applicable_unit: rateForm.applicable_unit || null,
        is_active: rateForm.is_active,
        notes: rateForm.notes || null,
      };

      if (editingRate) {
        await apiRequest(`/rate-plans/${editingRate.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        toast.success('Rate plan updated.');
      } else {
        await apiRequest('/rate-plans', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        toast.success('Rate plan created.');
      }

      setRateModalOpen(false);
      setRateReloadNonce((n) => n + 1);
      setAvailReloadNonce((n) => n + 1);
    } catch (err: unknown) {
      const msg = err instanceof ApiError ? err.message : 'Unable to save rate plan.';
      setRateFormError(msg);
      toast.error(msg);
    } finally {
      setSavingRate(false);
    }
  };

  const handleConfirmDeleteRate = async () => {
    if (!deletingRate) return;
    setDeleting(true);
    setDeleteError(null);

    try {
      await apiRequest(`/rate-plans/${deletingRate.id}`, { method: 'DELETE' });
      toast.success('Rate plan deleted.');
      setDeletingRate(null);
      setRateReloadNonce((n) => n + 1);
      setAvailReloadNonce((n) => n + 1);
    } catch (err: unknown) {
      const msg = err instanceof ApiError ? err.message : 'Delete failed.';
      setDeleteError(msg);
      toast.error(msg);
    } finally {
      setDeleting(false);
    }
  };

  const openHoldModal = (defaultMaterialId?: number) => {
    setHoldForm({
      material_id: defaultMaterialId
        ? String(defaultMaterialId)
        : materials[0]?.id
          ? String(materials[0].id)
          : '',
      customer_id: customers[0]?.id ? String(customers[0].id) : '',
      location_id: locations[0]?.id ? String(locations[0].id) : '',
      reference_code: '',
      start_date: startDate,
      end_date: endDate,
      allocated_qty: neededQty.trim() || '10',
      status: 'confirmed',
    });
    setHoldError(null);
    setHoldModalOpen(true);
  };

  const handleSaveHold = async (event: FormEvent) => {
    event.preventDefault();
    setSavingHold(true);
    setHoldError(null);

    try {
      await apiRequest('/stock-reservations', {
        method: 'POST',
        body: JSON.stringify({
          material_id: Number(holdForm.material_id),
          customer_id: holdForm.customer_id ? Number(holdForm.customer_id) : null,
          location_id: holdForm.location_id ? Number(holdForm.location_id) : null,
          reference_code: holdForm.reference_code || null,
          start_date: holdForm.start_date,
          end_date: holdForm.end_date,
          allocated_qty: Number(holdForm.allocated_qty),
          status: holdForm.status,
        }),
      });
      toast.success('Date reservation added.');
      setHoldModalOpen(false);
      setAvailReloadNonce((n) => n + 1);
    } catch (err: unknown) {
      const msg = err instanceof ApiError ? err.message : 'Unable to reserve stock.';
      setHoldError(msg);
      toast.error(msg);
    } finally {
      setSavingHold(false);
    }
  };

  const handleUpdateHoldStatus = async (
    reservationId: number,
    payload: { returned_qty?: number; status?: string }
  ) => {
    setUpdatingHoldId(reservationId);
    try {
      await apiRequest(`/stock-reservations/${reservationId}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      toast.success('Reservation updated.');
      setAvailReloadNonce((n) => n + 1);
      if (inspectRow) {
        const params = new URLSearchParams({
          start_date: startDate,
          end_date: endDate,
          material_id: String(inspectRow.material.id),
        });
        const refreshed = await apiRequest<{ data: AvailabilityMaterialRow[] }>(
          `/availability?${params.toString()}`
        );
        setInspectRow(refreshed.data[0] ?? null);
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to update reservation.');
    } finally {
      setUpdatingHoldId(null);
    }
  };

  return (
    <AppShell
      title="Rates & Availability"
      actions={
        <Link
          href="/customers"
          className="rounded-lg border border-[#cbe2ee] bg-white px-3 py-1.5 text-xs font-medium text-[#0a3654] hover:border-[#0d9488] transition-colors"
        >
          Customers
        </Link>
      }
    >
      {!canView ? (
        <div className="rounded-xl border border-[#bcd8e7] bg-[#e1f0f8] p-6 text-sm text-[#082e49]">
          Your role does not have permission to view rate plans or availability.
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#cbe2ee] pb-3">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setTab('rates')}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                  tab === 'rates'
                    ? 'bg-[#0a3654] text-white'
                    : 'border border-[#cbe2ee] bg-white text-[#3d637a] hover:border-[#0d9488]'
                }`}
              >
                Rate Plans ({ratesTotal})
              </button>
              <button
                type="button"
                onClick={() => setTab('availability')}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                  tab === 'availability'
                    ? 'bg-[#0a3654] text-white'
                    : 'border border-[#cbe2ee] bg-white text-[#3d637a] hover:border-[#0d9488]'
                }`}
              >
                Date Availability
              </button>
            </div>

            {tab === 'rates' && canManageRates && (
              <button
                type="button"
                onClick={() => openRateModal()}
                className="rounded-lg bg-[#14b8a6] px-3.5 py-2 text-xs font-semibold text-[#04282b] hover:bg-[#2dd4bf] cursor-pointer"
              >
                + Add Rate Plan
              </button>
            )}

            {tab === 'availability' && canCreateHold && (
              <button
                type="button"
                onClick={() => openHoldModal()}
                className="rounded-lg bg-[#0a3654] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#0e4d73] cursor-pointer"
              >
                + Add Date Hold
              </button>
            )}
          </div>

          {tab === 'rates' ? (
            <>
              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  type="search"
                  value={rateSearch}
                  onChange={(e) => {
                    setRateSearch(e.target.value);
                    setRatesPage(1);
                  }}
                  placeholder="Search material or label..."
                  className="w-52 rounded-lg border border-[#bcd8e7] bg-white px-3 py-1.5 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
                />
                <select
                  value={rateMaterialFilter}
                  onChange={(e) => {
                    setRateMaterialFilter(e.target.value);
                    setRatesPage(1);
                  }}
                  className="max-w-[210px] rounded-lg border border-[#bcd8e7] bg-white px-3 py-1.5 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
                >
                  <option value="">All Materials</option>
                  {materials.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.code})
                    </option>
                  ))}
                </select>
                <select
                  value={ratePeriodFilter}
                  onChange={(e) => {
                    setRatePeriodFilter(e.target.value);
                    setRatesPage(1);
                  }}
                  className="rounded-lg border border-[#bcd8e7] bg-white px-3 py-1.5 text-sm text-[#082e49] focus:border-[#0d9488] focus:outline-none"
                >
                  <option value="">All Periods</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="custom">Custom</option>
                </select>
              </div>

              {ratesError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                  {ratesError}
                </div>
              )}

              <div className="grid gap-3 md:hidden">
                {ratesLoading ? (
                  <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
                    Loading rate plans...
                  </div>
                ) : rates.length === 0 ? (
                  <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
                    No rate plans found.
                  </div>
                ) : (
                  rates.map((rp) => (
                    <div
                      key={rp.id}
                      className="rounded-xl border border-[#cbe2ee] bg-white p-4 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-semibold text-[#082e49] truncate">
                            {rp.material?.name ?? 'Material'}
                          </p>
                          <p className="text-xs text-[#557a90]">
                            {rp.period_label}
                            {rp.custom_days ? ` (${rp.custom_days}d)` : ''}
                            {rp.name ? ` · ${rp.name}` : ''}
                          </p>
                        </div>
                        <span className="shrink-0 font-mono text-xs font-semibold text-[#0a3654]">
                          {rp.rate_amount.toLocaleString()} {rp.currency}
                        </span>
                      </div>
                      <p className="text-xs text-[#3d637a]">
                        Unit: {rp.applicable_unit ?? rp.material?.unit ?? 'Unit'} ·{' '}
                        {rp.effective_from || rp.effective_to
                          ? `${rp.effective_from ?? '...'} to ${rp.effective_to ?? '...'}`
                          : 'Open dates'}
                      </p>
                      {canManageRates && (
                        <div className="flex justify-end gap-1.5 border-t border-[#e1f0f8] pt-2 text-xs">
                          <button
                            type="button"
                            onClick={() => openRateModal(rp)}
                            className="rounded-md border border-[#bcd8e7] px-2.5 py-1 font-medium text-[#0a3654]"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteError(null);
                              setDeletingRate(rp);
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
                      <th className="w-[32%] px-3 py-2.5">Material</th>
                      <th className="w-[22%] px-3 py-2.5">Period &amp; Dates</th>
                      <th className="w-[17%] px-3 py-2.5">Rate</th>
                      <th className="w-[11%] px-3 py-2.5">Status</th>
                      {canManageRates && <th className="w-[18%] px-3 py-2.5 text-right">Actions</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e1f0f8]">
                    {ratesLoading ? (
                      <tr>
                        <td
                          colSpan={canManageRates ? 5 : 4}
                          className="px-3 py-6 text-center text-[#557a90]"
                        >
                          Loading rate plans...
                        </td>
                      </tr>
                    ) : rates.length === 0 ? (
                      <tr>
                        <td
                          colSpan={canManageRates ? 5 : 4}
                          className="px-3 py-6 text-center text-[#557a90]"
                        >
                          No rate plans found.
                        </td>
                      </tr>
                    ) : (
                      rates.map((rp) => (
                        <tr key={rp.id} className="hover:bg-[#f4fafe]">
                          <td className="px-3 py-2.5">
                            <p className="font-medium text-[#082e49] truncate">
                              {rp.material?.name ?? '—'}
                            </p>
                            <p className="font-mono text-xs text-[#557a90] truncate">
                              {rp.material?.code} · {rp.applicable_unit ?? rp.material?.unit}
                            </p>
                          </td>
                          <td className="px-3 py-2.5 text-xs text-[#3d637a]">
                            <p className="font-semibold text-[#082e49] truncate">
                              {rp.period_label}
                              {rp.custom_days ? ` (${rp.custom_days}d)` : ''}
                              {rp.name ? ` · ${rp.name}` : ''}
                            </p>
                            <p className="text-[11px] text-[#557a90] truncate">
                              {rp.effective_from || rp.effective_to
                                ? `${rp.effective_from ?? '...'} → ${rp.effective_to ?? '...'}`
                                : 'Open dates'}
                            </p>
                          </td>
                          <td className="px-3 py-2.5 font-mono text-xs font-semibold text-[#0a3654] truncate">
                            {rp.rate_amount.toLocaleString()} {rp.currency}
                          </td>
                          <td className="px-3 py-2.5">
                            <span
                              className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                                rp.is_active
                                  ? 'bg-[#14b8a6]/15 text-[#0f766e]'
                                  : 'bg-[#eef7fc] text-[#557a90]'
                              }`}
                            >
                              {rp.is_active ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          {canManageRates && (
                            <td className="px-3 py-2.5 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => openRateModal(rp)}
                                  className="rounded-md border border-[#bcd8e7] px-2 py-1 text-xs font-medium text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDeleteError(null);
                                    setDeletingRate(rp);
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
                page={ratesPage}
                lastPage={ratesLastPage}
                onPageChange={setRatesPage}
              />
            </>
          ) : (
            <>
              <div className="rounded-xl border border-[#cbe2ee] bg-white p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div>
                  <label className="block text-[11px] font-mono uppercase text-[#557a90]">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      setAvailPage(1);
                    }}
                    className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-2.5 py-1.5 text-sm text-[#082e49]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-mono uppercase text-[#557a90]">
                    End Date
                  </label>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => {
                      setEndDate(e.target.value);
                      setAvailPage(1);
                    }}
                    className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-2.5 py-1.5 text-sm text-[#082e49]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-mono uppercase text-[#557a90]">
                    Category
                  </label>
                  <select
                    value={availCategoryId}
                    onChange={(e) => {
                      setAvailCategoryId(e.target.value);
                      setAvailPage(1);
                    }}
                    className="mt-1 w-full rounded-lg border border-[#bcd8e7] bg-white px-2.5 py-1.5 text-sm text-[#082e49]"
                  >
                    <option value="">All Categories</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-mono uppercase text-[#557a90]">
                    Search Material
                  </label>
                  <input
                    type="search"
                    value={availSearch}
                    onChange={(e) => {
                      setAvailSearch(e.target.value);
                      setAvailPage(1);
                    }}
                    placeholder="Code or name..."
                    className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-2.5 py-1.5 text-sm text-[#082e49]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-mono uppercase text-[#557a90]">
                    Needed Qty (Optional)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={neededQty}
                    onChange={(e) => {
                      setNeededQty(e.target.value);
                      setAvailPage(1);
                    }}
                    placeholder="e.g. 120"
                    className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-2.5 py-1.5 text-sm text-[#082e49]"
                  />
                </div>
              </div>

              {availDatesInvalid && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                  End date must be on or after start date.
                </div>
              )}

              {availError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
                  {availError}
                </div>
              )}

              {(() => {
                const availPerPage = 8;
                const availLastPage = Math.max(1, Math.ceil(availRows.length / availPerPage));
                const safeAvailPage = Math.min(availPage, availLastPage);
                const pagedAvailRows = availRows.slice(
                  (safeAvailPage - 1) * availPerPage,
                  safeAvailPage * availPerPage
                );

                return (
                  <>
                    <div className="grid gap-3 md:hidden">
                      {availLoading ? (
                        <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
                          Checking availability...
                        </div>
                      ) : pagedAvailRows.length === 0 ? (
                        <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
                          No active materials matched.
                        </div>
                      ) : (
                        pagedAvailRows.map((row) => {
                          const shortfall = row.shortfall_qty ?? 0;
                          return (
                            <div
                              key={row.material.id}
                              className="rounded-xl border border-[#cbe2ee] bg-white p-4 space-y-2.5"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="font-semibold text-[#082e49] truncate">
                                    {row.material.name}
                                  </p>
                                  <p className="font-mono text-xs text-[#557a90]">
                                    {row.material.code} · {row.material.unit}
                                  </p>
                                </div>
                                <span
                                  className={`shrink-0 rounded-full px-2.5 py-0.5 font-mono text-xs font-semibold ${
                                    row.available_for_dates === 0 || shortfall > 0
                                      ? 'bg-rose-50 text-rose-700'
                                      : 'bg-[#14b8a6]/15 text-[#0f766e]'
                                  }`}
                                >
                                  {row.available_for_dates} free
                                </span>
                              </div>
                              <div className="grid grid-cols-3 gap-2 text-center rounded-lg bg-[#eef7fc] p-2 text-xs">
                                <div>
                                  <p className="text-[10px] text-[#557a90]">Owned</p>
                                  <p className="font-semibold text-[#082e49]">
                                    {row.owned_total_rentable}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-[10px] text-[#557a90]">Held</p>
                                  <p className="font-semibold text-[#082e49]">
                                    {row.reserved_or_out}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-[10px] text-[#557a90]">Damaged/Out</p>
                                  <p className="font-semibold text-[#3d637a]">
                                    {row.unavailable_breakdown.damaged_qty +
                                      row.unavailable_breakdown.under_repair_qty +
                                      row.unavailable_breakdown.lost_qty}
                                  </p>
                                </div>
                              </div>
                              <div className="flex justify-end">
                                <button
                                  type="button"
                                  onClick={() => setInspectRow(row)}
                                  className="rounded-md border border-[#bcd8e7] px-2.5 py-1 text-xs font-medium text-[#0a3654]"
                                >
                                  Details
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>

                    <div className="hidden md:block rounded-xl border border-[#cbe2ee] bg-white overflow-hidden">
                      <table className="w-full table-fixed text-left text-sm">
                        <thead className="border-b border-[#cbe2ee] bg-[#f4fafe] text-xs font-mono uppercase text-[#557a90]">
                          <tr>
                            <th className="w-[25%] px-3 py-2.5">Material</th>
                            <th className="w-[11%] px-3 py-2.5">Owned</th>
                            <th className="w-[11%] px-3 py-2.5">Held</th>
                            <th className="w-[18%] px-3 py-2.5">Available</th>
                            <th className="w-[21%] px-3 py-2.5">Rates</th>
                            <th className="w-[14%] px-3 py-2.5 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#e1f0f8]">
                          {availLoading ? (
                            <tr>
                              <td colSpan={6} className="px-3 py-6 text-center text-[#557a90]">
                                Checking availability for {startDate} to {endDate}...
                              </td>
                            </tr>
                          ) : pagedAvailRows.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="px-3 py-6 text-center text-[#557a90]">
                                No matching active materials found.
                              </td>
                            </tr>
                          ) : (
                            pagedAvailRows.map((row) => {
                              const nonRentable =
                                row.unavailable_breakdown.damaged_qty +
                                row.unavailable_breakdown.under_repair_qty +
                                row.unavailable_breakdown.lost_qty;
                              const shortfall = row.shortfall_qty ?? 0;

                              return (
                                <tr key={row.material.id} className="hover:bg-[#f4fafe]">
                                  <td className="px-3 py-2.5">
                                    <p className="font-medium text-[#082e49] truncate">
                                      {row.material.name}
                                    </p>
                                    <p className="font-mono text-xs text-[#557a90] truncate">
                                      {row.material.code} · {row.material.unit}
                                    </p>
                                  </td>
                                  <td className="px-3 py-2.5 text-xs">
                                    <p className="font-mono font-semibold text-[#082e49]">
                                      {row.owned_total_rentable}
                                    </p>
                                    {nonRentable > 0 && (
                                      <p className="text-[11px] text-[#557a90] truncate">
                                        {nonRentable} unavail.
                                      </p>
                                    )}
                                  </td>
                                  <td className="px-3 py-2.5 text-xs">
                                    <p className="font-mono font-semibold text-[#082e49]">
                                      {row.reserved_or_out}
                                    </p>
                                    {row.overlapping_reservations.length > 0 && (
                                      <p className="text-[11px] text-[#3d637a] truncate">
                                        {row.overlapping_reservations.length} hold(s)
                                      </p>
                                    )}
                                  </td>
                                  <td className="px-3 py-2.5">
                                    <span
                                      className={`inline-flex items-center rounded-full px-2 py-0.5 font-mono text-xs font-semibold ${
                                        row.available_for_dates === 0 || shortfall > 0
                                          ? 'bg-rose-50 text-rose-700'
                                          : 'bg-[#14b8a6]/15 text-[#0f766e]'
                                      }`}
                                    >
                                      {row.available_for_dates} {row.material.unit}
                                    </span>
                                    {shortfall > 0 && (
                                      <p className="mt-1 text-[11px] font-medium text-rose-700 truncate">
                                        Short {shortfall}
                                      </p>
                                    )}
                                  </td>
                                  <td className="px-3 py-2.5 text-xs text-[#3d637a]">
                                    {row.rate_plans.length === 0 ? (
                                      <span className="text-[#557a90]">No rate plan</span>
                                    ) : (
                                      <div className="flex flex-wrap gap-1">
                                        {row.rate_plans.slice(0, 2).map((rp) => (
                                          <span
                                            key={rp.id}
                                            className="rounded border border-[#cbe2ee] bg-[#eef7fc] px-1.5 py-0.5 font-mono text-[11px] text-[#0a3654]"
                                          >
                                            {rp.period_label[0]}: {rp.rate_amount.toLocaleString()}
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                  </td>
                                  <td className="px-3 py-2.5 text-right">
                                    <button
                                      type="button"
                                      onClick={() => setInspectRow(row)}
                                      className="rounded-md border border-[#bcd8e7] px-2.5 py-1 text-xs font-medium text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
                                    >
                                      Details
                                    </button>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>

                    <PaginationBar
                      page={safeAvailPage}
                      lastPage={availLastPage}
                      onPageChange={setAvailPage}
                    />
                  </>
                );
              })()}
            </>
          )}
        </div>
      )}

      {inspectRow && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#041c2c]/60 p-4"
          onClick={() => setInspectRow(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-2xl border border-[#cbe2ee] bg-white shadow-xl max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="border-b border-[#e1f0f8] px-6 py-4 flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#082e49]">
                  {inspectRow.material.name} ({inspectRow.material.code})
                </h2>
                <p className="text-xs text-[#557a90]">
                  Window: {inspectRow.start_date} to {inspectRow.end_date} · Available:{' '}
                  <span className="font-semibold text-[#0f766e]">
                    {inspectRow.available_for_dates} {inspectRow.material.unit}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectRow(null)}
                className="rounded-md border border-[#cbe2ee] px-2.5 py-1 text-xs text-[#3d637a] cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                <div className="rounded-xl border border-[#e1f0f8] bg-[#eef7fc] p-3">
                  <p className="text-[11px] font-mono text-[#557a90]">OWNED</p>
                  <p className="mt-1 text-lg font-semibold text-[#082e49]">
                    {inspectRow.owned_total_rentable}
                  </p>
                </div>
                <div className="rounded-xl border border-[#e1f0f8] bg-[#eef7fc] p-3">
                  <p className="text-[11px] font-mono text-[#557a90]">RESERVED</p>
                  <p className="mt-1 text-lg font-semibold text-[#082e49]">
                    {inspectRow.reserved_or_out}
                  </p>
                </div>
                <div className="rounded-xl border border-[#cbe2ee] bg-white p-3">
                  <p className="text-[11px] font-mono text-[#557a90]">AVAILABLE</p>
                  <p className="mt-1 text-lg font-semibold text-[#0f766e]">
                    {inspectRow.available_for_dates}
                  </p>
                </div>
                <div className="rounded-xl border border-[#e1f0f8] bg-rose-50/70 p-3">
                  <p className="text-[11px] font-mono text-rose-700">DAMAGED/LOST</p>
                  <p className="mt-1 text-lg font-semibold text-rose-800">
                    {inspectRow.unavailable_breakdown.damaged_qty +
                      inspectRow.unavailable_breakdown.under_repair_qty +
                      inspectRow.unavailable_breakdown.lost_qty}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-mono uppercase text-[#557a90]">
                  Owned Stock by Yard
                </h3>
                {inspectRow.locations.length === 0 ? (
                  <p className="text-xs text-[#557a90]">No yard balance recorded.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {inspectRow.locations.map((loc) => (
                      <div
                        key={loc.location_id}
                        className="rounded-xl border border-[#e1f0f8] px-3.5 py-2.5 flex items-center justify-between text-xs"
                      >
                        <span className="font-medium text-[#082e49]">
                          {loc.location_name} ({loc.location_code})
                        </span>
                        <span className="font-mono font-semibold text-[#0a3654]">
                          {loc.available_qty} {inspectRow.material.unit}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-mono uppercase text-[#557a90]">
                    Overlapping Holds ({inspectRow.overlapping_reservations.length})
                  </h3>
                  {canCreateHold && (
                    <button
                      type="button"
                      onClick={() => {
                        setInspectRow(null);
                        openHoldModal(inspectRow.material.id);
                      }}
                      className="rounded-md bg-[#0a3654] px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
                    >
                      + Hold Stock
                    </button>
                  )}
                </div>

                {inspectRow.overlapping_reservations.length === 0 ? (
                  <p className="rounded-xl border border-[#e1f0f8] px-4 py-3 text-xs text-[#557a90]">
                    No overlapping reservations during this window.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {inspectRow.overlapping_reservations.map((res) => (
                      <div
                        key={res.id}
                        className="rounded-xl border border-[#cbe2ee] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-[#082e49]">
                            {res.reference_code}
                            {res.customer_name ? ` · ${res.customer_name}` : ''}
                          </p>
                          <p className="text-[#557a90]">
                            {res.start_date} to {res.end_date} · {res.unreturned_qty}/
                            {res.allocated_qty} unreturned ({res.status})
                          </p>
                        </div>
                        {canUpdateHold && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={updatingHoldId === res.id}
                              onClick={() =>
                                void handleUpdateHoldStatus(res.id, {
                                  returned_qty: res.allocated_qty,
                                  status: 'returned',
                                })
                              }
                              className="rounded-md border border-[#14b8a6] px-2 py-1 text-[11px] font-medium text-[#0f766e] hover:bg-[#14b8a6]/10 cursor-pointer"
                            >
                              Mark Returned
                            </button>
                            <button
                              type="button"
                              disabled={updatingHoldId === res.id}
                              onClick={() =>
                                void handleUpdateHoldStatus(res.id, {
                                  status: 'cancelled',
                                })
                              }
                              className="rounded-md border border-rose-200 px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {rateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#041c2c]/60 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#cbe2ee] bg-white p-6 shadow-xl">
            <h2 className="text-base font-semibold text-[#082e49]">
              {editingRate ? 'Edit Rate Plan' : 'New Rate Plan'}
            </h2>
            <form onSubmit={handleSaveRate} className="mt-4 space-y-3.5">
              {rateFormError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                  {rateFormError}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-[#082e49]">
                  Material
                </label>
                <select
                  required
                  value={rateForm.material_id}
                  onChange={(e) =>
                    setRateForm((f) => ({ ...f, material_id: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-[#bcd8e7] bg-white px-3 py-2 text-sm text-[#082e49]"
                >
                  <option value="">Select material...</option>
                  {materials.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.code})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#082e49]">
                    Period Type
                  </label>
                  <select
                    value={rateForm.period_type}
                    onChange={(e) =>
                      setRateForm((f) => ({
                        ...f,
                        period_type: e.target.value as RatePeriodTypeValue,
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-[#bcd8e7] bg-white px-3 py-2 text-sm text-[#082e49]"
                  >
                    <option value="daily">Daily</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                    <option value="custom">Custom</option>
                  </select>
                </div>
                {rateForm.period_type === 'custom' ? (
                  <div>
                    <label className="block text-xs font-medium text-[#082e49]">
                      Custom Days (optional)
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={rateForm.custom_days}
                      onChange={(e) =>
                        setRateForm((f) => ({ ...f, custom_days: e.target.value }))
                      }
                      placeholder="e.g. 14"
                      className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-[#082e49]">
                      Plan Label (optional)
                    </label>
                    <input
                      type="text"
                      value={rateForm.name}
                      onChange={(e) =>
                        setRateForm((f) => ({ ...f, name: e.target.value }))
                      }
                      placeholder="Standard Rate"
                      className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                    />
                  </div>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#082e49]">
                    Rate Amount
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    value={rateForm.rate_amount}
                    onChange={(e) =>
                      setRateForm((f) => ({ ...f, rate_amount: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#082e49]">
                    Currency
                  </label>
                  <input
                    type="text"
                    value={rateForm.currency}
                    onChange={(e) =>
                      setRateForm((f) => ({ ...f, currency: e.target.value.toUpperCase() }))
                    }
                    className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 font-mono text-sm text-[#082e49]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#082e49]">
                    Unit (optional)
                  </label>
                  <input
                    type="text"
                    value={rateForm.applicable_unit}
                    onChange={(e) =>
                      setRateForm((f) => ({ ...f, applicable_unit: e.target.value }))
                    }
                    placeholder="Material unit"
                    className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#082e49]">
                    Effective From (optional)
                  </label>
                  <input
                    type="date"
                    value={rateForm.effective_from}
                    onChange={(e) =>
                      setRateForm((f) => ({ ...f, effective_from: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#082e49]">
                    Effective To (optional)
                  </label>
                  <input
                    type="date"
                    value={rateForm.effective_to}
                    onChange={(e) =>
                      setRateForm((f) => ({ ...f, effective_to: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                  />
                </div>
              </div>
              {editingRate && (
                <label className="flex items-center gap-2 text-xs text-[#082e49]">
                  <input
                    type="checkbox"
                    checked={rateForm.is_active}
                    onChange={(e) =>
                      setRateForm((f) => ({ ...f, is_active: e.target.checked }))
                    }
                  />
                  Active rate plan
                </label>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRateModalOpen(false)}
                  className="rounded-lg border border-[#bcd8e7] px-4 py-2 text-sm text-[#3d637a] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingRate}
                  className="rounded-lg bg-[#0a3654] px-4 py-2 text-sm font-semibold text-white cursor-pointer"
                >
                  {savingRate ? 'Saving...' : 'Save Rate Plan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {holdModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#041c2c]/60 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#cbe2ee] bg-white p-6 shadow-xl">
            <h2 className="text-base font-semibold text-[#082e49]">
              Reserve Stock for Date Range
            </h2>
            <form onSubmit={handleSaveHold} className="mt-4 space-y-3.5">
              {holdError && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                  {holdError}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-[#082e49]">
                  Material
                </label>
                <select
                  required
                  value={holdForm.material_id}
                  onChange={(e) =>
                    setHoldForm((f) => ({ ...f, material_id: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-[#bcd8e7] bg-white px-3 py-2 text-sm text-[#082e49]"
                >
                  <option value="">Select material...</option>
                  {materials.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.code})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#082e49]">
                    Customer (optional)
                  </label>
                  <select
                    value={holdForm.customer_id}
                    onChange={(e) =>
                      setHoldForm((f) => ({ ...f, customer_id: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-[#bcd8e7] bg-white px-3 py-2 text-sm text-[#082e49]"
                  >
                    <option value="">Unassigned</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#082e49]">
                    Reference
                  </label>
                  <input
                    type="text"
                    value={holdForm.reference_code}
                    onChange={(e) =>
                      setHoldForm((f) => ({ ...f, reference_code: e.target.value }))
                    }
                    placeholder="e.g. HOLD-101"
                    className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#082e49]">
                    Start Date
                  </label>
                  <input
                    type="date"
                    required
                    value={holdForm.start_date}
                    onChange={(e) =>
                      setHoldForm((f) => ({ ...f, start_date: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#082e49]">
                    End Date
                  </label>
                  <input
                    type="date"
                    required
                    value={holdForm.end_date}
                    onChange={(e) =>
                      setHoldForm((f) => ({ ...f, end_date: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#082e49]">
                    Quantity
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={holdForm.allocated_qty}
                    onChange={(e) =>
                      setHoldForm((f) => ({ ...f, allocated_qty: e.target.value }))
                    }
                    className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setHoldModalOpen(false)}
                  className="rounded-lg border border-[#bcd8e7] px-4 py-2 text-sm text-[#3d637a] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingHold}
                  className="rounded-lg bg-[#0a3654] px-4 py-2 text-sm font-semibold text-white cursor-pointer"
                >
                  {savingHold ? 'Reserving...' : 'Create Hold'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(deletingRate)}
        title={`Delete rate plan for ${deletingRate?.material?.name ?? 'material'}?`}
        description="Existing historical rental orders keep their snapshotted rates."
        loading={deleting}
        error={deleteError}
        onCancel={() => setDeletingRate(null)}
        onConfirm={handleConfirmDeleteRate}
      />
    </AppShell>
  );
}

export default function RatesPage() {
  return (
    <Suspense
      fallback={
        <AppShell title="Rates & Availability">
          <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-sm text-[#557a90]">
            Loading rate plans and availability...
          </div>
        </AppShell>
      }
    >
      <RatesAndAvailabilityContent />
    </Suspense>
  );
}
