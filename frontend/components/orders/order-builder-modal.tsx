'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useToast } from '@/components/toast-provider';
import { ApiError, apiRequest } from '@/lib/api';
import type {
  AllocationSourceTypeValue,
  AvailabilityMaterialRow,
  CompanySettings,
  CustomerItem,
  JobSiteItem,
  LocationItem,
  MaterialItem,
  RatePeriodTypeValue,
  RentalOrderSummary,
  SupplierDeliveryModeValue,
  SupplierItem,
} from '@/lib/types';

function localIsoDate(offsetDays = 0): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + offsetDays);
  const year = dt.getFullYear();
  const month = String(dt.getMonth() + 1).padStart(2, '0');
  const day = String(dt.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function inclusiveDays(startDate: string, endDate: string): number {
  if (!startDate || !endDate || endDate < startDate) return 1;
  const start = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDate}T00:00:00`);
  const diff = Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  return Math.max(1, diff + 1);
}

function computeBillingUnits(
  period: RatePeriodTypeValue,
  days: number,
  customDays: number | null,
  customRateMode: string
): number {
  switch (period) {
    case 'daily':
      return days;
    case 'weekly':
      return Number((days / 7).toFixed(4));
    case 'monthly':
      return Number((days / 30).toFixed(4));
    case 'custom':
      if (customDays && customDays > 0 && customRateMode !== 'fixed_override') {
        return Number((days / customDays).toFixed(4));
      }
      return 1;
  }
}

interface DraftAllocation {
  key: string;
  source_type: AllocationSourceTypeValue;
  location_id: string;
  supplier_id: string;
  allocated_qty: string;
  supplier_unit_cost: string;
  supplier_return_due_date: string;
  delivery_mode: SupplierDeliveryModeValue;
}

interface DraftItemLine {
  key: string;
  material_id: string;
  requested_qty: string;
  rate_plan_id: string;
  rate_period_type: RatePeriodTypeValue;
  unit_rate: string;
  allocations: DraftAllocation[];
}

function uid(): string {
  return Math.random().toString(36).slice(2, 10);
}

export function OrderBuilderModal({
  editingOrder,
  companySettings,
  customers,
  jobSites,
  materials,
  locations,
  suppliers,
  onClose,
  onSaved,
}: {
  editingOrder: RentalOrderSummary | null;
  companySettings: CompanySettings | null;
  customers: CustomerItem[];
  jobSites: JobSiteItem[];
  materials: MaterialItem[];
  locations: LocationItem[];
  suppliers: SupplierItem[];
  onClose: () => void;
  onSaved: (order: RentalOrderSummary) => void;
}) {
  const toast = useToast();
  const allowDirectDelivery = companySettings?.allow_direct_supplier_delivery ?? true;
  const customRateMode = companySettings?.custom_rate_mode ?? 'both';
  const defaultCurrency = companySettings?.currency ?? 'RWF';
  const defaultTaxRate = String(companySettings?.tax_rate ?? 0);

  const [customerId, setCustomerId] = useState<string>(() =>
    editingOrder
      ? String(editingOrder.customer_id)
      : customers[0]?.id
        ? String(customers[0].id)
        : ''
  );

  const [jobSiteId, setJobSiteId] = useState<string>(() => {
    if (editingOrder) {
      return editingOrder.job_site_id ? String(editingOrder.job_site_id) : '';
    }
    const firstCustomer = customers[0]?.id;
    const firstSite = jobSites.find((s) => s.customer_id === firstCustomer);
    return firstSite ? String(firstSite.id) : '';
  });

  const [startDate, setStartDate] = useState<string>(() =>
    editingOrder ? editingOrder.start_date : localIsoDate(0)
  );
  const [expectedReturnDate, setExpectedReturnDate] = useState<string>(() =>
    editingOrder ? editingOrder.expected_return_date : localIsoDate(6)
  );
  const [returnDueDate, setReturnDueDate] = useState<string>(() =>
    editingOrder?.return_due_date ?? ''
  );
  const [isExtension, setIsExtension] = useState<boolean>(() =>
    Boolean(editingOrder?.is_extension)
  );
  const [ratePeriodType, setRatePeriodType] = useState<RatePeriodTypeValue>(() =>
    editingOrder ? editingOrder.rate_period_type : 'weekly'
  );
  const [customDays, setCustomDays] = useState<string>(() =>
    editingOrder?.custom_days ? String(editingOrder.custom_days) : ''
  );
  const [fixedOverride, setFixedOverride] = useState<string>(() =>
    editingOrder?.fixed_rate_override !== null && editingOrder?.fixed_rate_override !== undefined
      ? String(editingOrder.fixed_rate_override)
      : ''
  );
  const [currency, setCurrency] = useState<string>(() =>
    editingOrder ? editingOrder.currency : defaultCurrency
  );
  const [deliveryCharge, setDeliveryCharge] = useState<string>(() =>
    editingOrder ? String(editingOrder.delivery_charge) : '0'
  );
  const [depositAmount, setDepositAmount] = useState<string>(() =>
    editingOrder ? String(editingOrder.deposit_amount) : '0'
  );
  const [discountAmount, setDiscountAmount] = useState<string>(() =>
    editingOrder ? String(editingOrder.discount_amount) : '0'
  );
  const [taxRate, setTaxRate] = useState<string>(() =>
    editingOrder ? String(editingOrder.tax_rate) : defaultTaxRate
  );
  const [notes, setNotes] = useState<string>(() => editingOrder?.notes ?? '');

  const [lines, setLines] = useState<DraftItemLine[]>(() => {
    if (editingOrder?.items && editingOrder.items.length > 0) {
      return editingOrder.items.map((item) => ({
        key: uid(),
        material_id: String(item.material_id),
        requested_qty: String(item.requested_qty),
        rate_plan_id: item.rate_plan_id ? String(item.rate_plan_id) : '',
        rate_period_type: item.rate_period_type,
        unit_rate: String(item.unit_rate),
        allocations: item.allocations.map((alloc) => ({
          key: uid(),
          source_type: alloc.source_type,
          location_id: alloc.location_id ? String(alloc.location_id) : locations[0]?.id ? String(locations[0].id) : '',
          supplier_id: alloc.supplier_id ? String(alloc.supplier_id) : suppliers[0]?.id ? String(suppliers[0].id) : '',
          allocated_qty: String(alloc.allocated_qty),
          supplier_unit_cost:
            alloc.supplier_unit_cost !== null && alloc.supplier_unit_cost !== undefined
              ? String(alloc.supplier_unit_cost)
              : '0',
          supplier_return_due_date:
            alloc.supplier_return_due_date ?? editingOrder.expected_return_date,
          delivery_mode: alloc.delivery_mode ?? 'via_nexus',
        })),
      }));
    }

    const defaultMaterialId = materials[0]?.id ? String(materials[0].id) : '';
    const defaultLocationId = locations[0]?.id ? String(locations[0].id) : '';
    return [
      {
        key: uid(),
        material_id: defaultMaterialId,
        requested_qty: '10',
        rate_plan_id: '',
        rate_period_type: 'weekly',
        unit_rate: '0',
        allocations: defaultLocationId
          ? [
              {
                key: uid(),
                source_type: 'owned',
                location_id: defaultLocationId,
                supplier_id: suppliers[0]?.id ? String(suppliers[0].id) : '',
                allocated_qty: '10',
                supplier_unit_cost: '0',
                supplier_return_due_date: localIsoDate(6),
                delivery_mode: 'via_nexus',
              },
            ]
          : [],
      },
    ];
  });

  const [availabilityMap, setAvailabilityMap] = useState<
    Record<number, AvailabilityMaterialRow>
  >({});
  const [availLoadedKey, setAvailLoadedKey] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const datesValid = Boolean(startDate && expectedReturnDate && expectedReturnDate >= startDate);
  const availKey = `${startDate}|${expectedReturnDate}|${editingOrder?.id ?? 'new'}`;
  const loadingAvail = datesValid && availLoadedKey !== availKey;

  useEffect(() => {
    if (!datesValid) return;
    let cancelled = false;

    const params = new URLSearchParams({
      start_date: startDate,
      end_date: expectedReturnDate,
    });
    if (editingOrder?.id) {
      params.set('exclude_order_id', String(editingOrder.id));
    }

    apiRequest<{ data: AvailabilityMaterialRow[] }>(`/availability?${params.toString()}`)
      .then((res) => {
        if (cancelled) return;
        const nextMap: Record<number, AvailabilityMaterialRow> = {};
        for (const row of res.data) {
          nextMap[row.material.id] = row;
        }
        setAvailabilityMap(nextMap);
        setAvailLoadedKey(availKey);

        // Prefill blank/zero unit rates on initial create when rate plans load
        if (!editingOrder) {
          setLines((prev) =>
            prev.map((line) => {
              if (Number(line.unit_rate) > 0) return line;
              const avail = nextMap[Number(line.material_id)];
              const matched = avail?.rate_plans.find(
                (rp) => rp.period_type === line.rate_period_type
              );
              if (!matched) return line;
              return {
                ...line,
                rate_plan_id: String(matched.id),
                unit_rate: String(matched.rate_amount),
              };
            })
          );
        }
      })
      .catch(() => {
        if (cancelled) return;
        setAvailLoadedKey(availKey);
      });

    return () => {
      cancelled = true;
    };
  }, [startDate, expectedReturnDate, datesValid, availKey, editingOrder]);

  const customerSites = jobSites.filter(
    (s) => String(s.customer_id) === customerId && s.is_active
  );

  const handleCustomerChange = (nextCustomerId: string) => {
    setCustomerId(nextCustomerId);
    const matchingSites = jobSites.filter(
      (s) => String(s.customer_id) === nextCustomerId && s.is_active
    );
    setJobSiteId(matchingSites[0] ? String(matchingSites[0].id) : '');
  };

  const applyPeriodAndRateToLine = (
    line: DraftItemLine,
    materialId: string,
    period: RatePeriodTypeValue
  ): DraftItemLine => {
    const avail = availabilityMap[Number(materialId)];
    const matched = avail?.rate_plans.find((rp) => rp.period_type === period);
    return {
      ...line,
      material_id: materialId,
      rate_period_type: period,
      rate_plan_id: matched ? String(matched.id) : '',
      unit_rate: matched ? String(matched.rate_amount) : line.unit_rate,
    };
  };

  const handleOrderPeriodChange = (nextPeriod: RatePeriodTypeValue) => {
    setRatePeriodType(nextPeriod);
    setLines((prev) =>
      prev.map((line) => applyPeriodAndRateToLine(line, line.material_id, nextPeriod))
    );
  };

  const addLine = () => {
    const defaultMatId = materials[0]?.id ? String(materials[0].id) : '';
    const avail = availabilityMap[Number(defaultMatId)];
    const matched = avail?.rate_plans.find((rp) => rp.period_type === ratePeriodType);
    const defaultLocId =
      avail?.locations.find((l) => l.available_qty > 0)?.location_id ?? locations[0]?.id;

    setLines((prev) => [
      ...prev,
      {
        key: uid(),
        material_id: defaultMatId,
        requested_qty: '10',
        rate_plan_id: matched ? String(matched.id) : '',
        rate_period_type: ratePeriodType,
        unit_rate: matched ? String(matched.rate_amount) : '0',
        allocations: defaultLocId
          ? [
              {
                key: uid(),
                source_type: 'owned',
                location_id: String(defaultLocId),
                supplier_id: suppliers[0]?.id ? String(suppliers[0].id) : '',
                allocated_qty: '10',
                supplier_unit_cost: '0',
                supplier_return_due_date: expectedReturnDate,
                delivery_mode: 'via_nexus',
              },
            ]
          : [],
      },
    ]);
  };

  const removeLine = (key: string) => {
    setLines((prev) => (prev.length > 1 ? prev.filter((l) => l.key !== key) : prev));
  };

  const autoSplitLine = (lineKey: string) => {
    setLines((prev) =>
      prev.map((line) => {
        if (line.key !== lineKey) return line;
        const requested = Math.max(1, Number.parseInt(line.requested_qty, 10) || 1);
        const avail = availabilityMap[Number(line.material_id)];
        const freeTotal = avail ? avail.available_for_dates : requested;

        const nextAllocs: DraftAllocation[] = [];
        let remaining = requested;
        let ownedRemaining = Math.min(requested, freeTotal);

        if (ownedRemaining > 0 && avail && avail.locations.length > 0) {
          for (const loc of avail.locations) {
            if (ownedRemaining <= 0) break;
            if (loc.available_qty <= 0) continue;
            const take = Math.min(ownedRemaining, loc.available_qty);
            nextAllocs.push({
              key: uid(),
              source_type: 'owned',
              location_id: String(loc.location_id),
              supplier_id: suppliers[0]?.id ? String(suppliers[0].id) : '',
              allocated_qty: String(take),
              supplier_unit_cost: '0',
              supplier_return_due_date: expectedReturnDate,
              delivery_mode: 'via_nexus',
            });
            ownedRemaining -= take;
            remaining -= take;
          }
        } else if (ownedRemaining > 0 && locations[0]) {
          nextAllocs.push({
            key: uid(),
            source_type: 'owned',
            location_id: String(locations[0].id),
            supplier_id: suppliers[0]?.id ? String(suppliers[0].id) : '',
            allocated_qty: String(ownedRemaining),
            supplier_unit_cost: '0',
            supplier_return_due_date: expectedReturnDate,
            delivery_mode: 'via_nexus',
          });
          remaining -= ownedRemaining;
        }

        if (remaining > 0) {
          nextAllocs.push({
            key: uid(),
            source_type: 'supplier',
            location_id: locations[0]?.id ? String(locations[0].id) : '',
            supplier_id: suppliers[0]?.id ? String(suppliers[0].id) : '',
            allocated_qty: String(remaining),
            supplier_unit_cost: '0',
            supplier_return_due_date: expectedReturnDate,
            delivery_mode: 'via_nexus',
          });
        }

        return { ...line, allocations: nextAllocs };
      })
    );
  };

  const addAllocation = (lineKey: string, sourceType: AllocationSourceTypeValue) => {
    setLines((prev) =>
      prev.map((line) => {
        if (line.key !== lineKey) return line;
        const requested = Number.parseInt(line.requested_qty, 10) || 0;
        const already = line.allocations.reduce(
          (sum, a) => sum + (Number.parseInt(a.allocated_qty, 10) || 0),
          0
        );
        const suggestedQty = Math.max(1, requested - already);

        return {
          ...line,
          allocations: [
            ...line.allocations,
            {
              key: uid(),
              source_type: sourceType,
              location_id: locations[0]?.id ? String(locations[0].id) : '',
              supplier_id: suppliers[0]?.id ? String(suppliers[0].id) : '',
              allocated_qty: String(suggestedQty),
              supplier_unit_cost: '0',
              supplier_return_due_date: expectedReturnDate,
              delivery_mode: 'via_nexus',
            },
          ],
        };
      })
    );
  };

  const updateAllocation = (
    lineKey: string,
    allocKey: string,
    patch: Partial<DraftAllocation>
  ) => {
    setLines((prev) =>
      prev.map((line) =>
        line.key === lineKey
          ? {
              ...line,
              allocations: line.allocations.map((a) =>
                a.key === allocKey ? { ...a, ...patch } : a
              ),
            }
          : line
      )
    );
  };

  const removeAllocation = (lineKey: string, allocKey: string) => {
    setLines((prev) =>
      prev.map((line) =>
        line.key === lineKey
          ? { ...line, allocations: line.allocations.filter((a) => a.key !== allocKey) }
          : line
      )
    );
  };

  const durationDays = inclusiveDays(startDate, expectedReturnDate);
  const parsedCustomDays =
    ratePeriodType === 'custom' && customDays
      ? Number.parseInt(customDays, 10) || null
      : null;

  const lineSubtotals = lines.map((line) => {
    const qty = Math.max(0, Number.parseInt(line.requested_qty, 10) || 0);
    const rate = Math.max(0, Number.parseFloat(line.unit_rate) || 0);
    const units = computeBillingUnits(
      line.rate_period_type,
      durationDays,
      parsedCustomDays,
      customRateMode
    );
    return Number((qty * rate * units).toFixed(2));
  });

  const computedSubtotal = lineSubtotals.reduce((s, v) => s + v, 0);
  const effectiveSubtotal =
    fixedOverride !== '' && customRateMode !== 'prorated_days'
      ? Math.max(0, Number.parseFloat(fixedOverride) || 0)
      : computedSubtotal;

  const parsedDelivery = Math.max(0, Number.parseFloat(deliveryCharge) || 0);
  const parsedDiscount = Math.max(0, Number.parseFloat(discountAmount) || 0);
  const parsedDeposit = Math.max(0, Number.parseFloat(depositAmount) || 0);
  const parsedTaxRate = Math.max(0, Number.parseFloat(taxRate) || 0);

  const taxableBase = Math.max(0, effectiveSubtotal - parsedDiscount + parsedDelivery);
  const computedTax = Number((taxableBase * (parsedTaxRate / 100)).toFixed(2));
  const computedTotal = Number((taxableBase + computedTax).toFixed(2));

  const supplierCostEstimate = lines.reduce((total, line) => {
    const units = computeBillingUnits(
      line.rate_period_type,
      durationDays,
      parsedCustomDays,
      customRateMode
    );
    return (
      total +
      line.allocations.reduce((sub, alloc) => {
        if (alloc.source_type !== 'supplier') return sub;
        const q = Math.max(0, Number.parseInt(alloc.allocated_qty, 10) || 0);
        const c = Math.max(0, Number.parseFloat(alloc.supplier_unit_cost) || 0);
        return sub + q * c * units;
      }, 0)
    );
  }, 0);

  const submitOrder = async (confirmImmediately: boolean) => {
    setSaving(true);
    setFormError(null);

    try {
      const payload = {
        customer_id: Number(customerId),
        job_site_id: jobSiteId ? Number(jobSiteId) : null,
        start_date: startDate,
        expected_return_date: expectedReturnDate,
        return_due_date: returnDueDate || null,
        is_extension: isExtension,
        rate_period_type: ratePeriodType,
        custom_days:
          ratePeriodType === 'custom' && customDays ? Number(customDays) : null,
        fixed_rate_override:
          fixedOverride !== '' && customRateMode !== 'prorated_days'
            ? Number(fixedOverride)
            : null,
        currency: currency || defaultCurrency,
        delivery_charge: parsedDelivery,
        deposit_amount: parsedDeposit,
        discount_amount: parsedDiscount,
        tax_rate: parsedTaxRate,
        notes: notes || null,
        confirm: editingOrder ? false : confirmImmediately,
        items: lines.map((line) => ({
          material_id: Number(line.material_id),
          requested_qty: Number(line.requested_qty),
          rate_plan_id: line.rate_plan_id ? Number(line.rate_plan_id) : null,
          rate_period_type: line.rate_period_type,
          unit_rate: Number(line.unit_rate || 0),
          allocations: line.allocations.map((alloc) => ({
            source_type: alloc.source_type,
            location_id:
              alloc.source_type === 'owned' && alloc.location_id
                ? Number(alloc.location_id)
                : null,
            supplier_id:
              alloc.source_type === 'supplier' && alloc.supplier_id
                ? Number(alloc.supplier_id)
                : null,
            allocated_qty: Number(alloc.allocated_qty),
            supplier_unit_cost:
              alloc.source_type === 'supplier'
                ? Number(alloc.supplier_unit_cost || 0)
                : null,
            supplier_return_due_date:
              alloc.source_type === 'supplier'
                ? alloc.supplier_return_due_date || expectedReturnDate
                : null,
            delivery_mode:
              alloc.source_type === 'supplier' ? alloc.delivery_mode : null,
          })),
        })),
      };

      let savedOrder: RentalOrderSummary;

      if (editingOrder) {
        const res = await apiRequest<{ rental_order: RentalOrderSummary }>(
          `/rental-orders/${editingOrder.id}`,
          {
            method: 'PUT',
            body: payload,
          }
        );
        savedOrder = res.rental_order;
        if (confirmImmediately && editingOrder.status === 'draft') {
          const confirmed = await apiRequest<{ rental_order: RentalOrderSummary }>(
            `/rental-orders/${editingOrder.id}/confirm`,
            { method: 'POST' }
          );
          savedOrder = confirmed.rental_order;
          toast.success(`Order ${savedOrder.order_number} updated & confirmed.`);
        } else {
          toast.success(`Order ${savedOrder.order_number} updated.`);
        }
      } else {
        const res = await apiRequest<{ rental_order: RentalOrderSummary }>(
          '/rental-orders',
          {
            method: 'POST',
            body: payload,
          }
        );
        savedOrder = res.rental_order;
        toast.success(
          confirmImmediately
            ? `Order ${savedOrder.order_number} confirmed.`
            : `Draft ${savedOrder.order_number} saved.`
        );
      }

      onSaved(savedOrder);
    } catch (err: unknown) {
      const msg =
        err instanceof ApiError
          ? (err.errors ? Object.values(err.errors)[0]?.[0] : undefined) ?? err.message
          : 'Unable to save rental order.';
      setFormError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void submitOrder(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#041c2c]/65 p-3 sm:p-5">
      <div className="w-full max-w-4xl rounded-2xl border border-[#cbe2ee] bg-white shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
        <div className="border-b border-[#e1f0f8] px-5 py-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#082e49]">
              {editingOrder
                ? `Edit ${editingOrder.order_number}`
                : 'New Rental Order'}
            </h2>
            <p className="text-xs text-[#557a90]">
              {durationDays} day(s) · Mix NEXUS-owned stock with supplier shortfalls
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-[#cbe2ee] px-2.5 py-1 text-xs text-[#3d637a] hover:border-[#0a3654] cursor-pointer"
          >
            Close
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5">
          {formError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#082e49]">Customer</label>
              <select
                required
                value={customerId}
                onChange={(e) => handleCustomerChange(e.target.value)}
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

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#082e49]">
                Job Site (Optional)
              </label>
              <select
                value={jobSiteId}
                onChange={(e) => setJobSiteId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#bcd8e7] bg-white px-3 py-2 text-sm text-[#082e49]"
              >
                <option value="">No specific job site</option>
                {customerSites.map((site) => (
                  <option key={site.id} value={site.id}>
                    {site.site_name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#082e49]">
                Start Date
              </label>
              <input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#082e49]">
                Expected Return
              </label>
              <input
                type="date"
                required
                value={expectedReturnDate}
                onChange={(e) => setExpectedReturnDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#082e49]">
                Rate Period
              </label>
              <select
                value={ratePeriodType}
                onChange={(e) =>
                  handleOrderPeriodChange(e.target.value as RatePeriodTypeValue)
                }
                className="mt-1 w-full rounded-lg border border-[#bcd8e7] bg-white px-3 py-2 text-sm text-[#082e49]"
              >
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="custom">Custom</option>
              </select>
            </div>

            {ratePeriodType === 'custom' ? (
              <div>
                <label className="block text-xs font-medium text-[#082e49]">
                  Custom Days
                </label>
                <input
                  type="number"
                  min="1"
                  value={customDays}
                  onChange={(e) => setCustomDays(e.target.value)}
                  placeholder="Fixed if blank"
                  className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-[#082e49]">
                  Currency
                </label>
                <input
                  type="text"
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                  className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 font-mono text-sm text-[#082e49]"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#082e49]">
                Return Date (Optional)
              </label>
              <input
                type="date"
                value={returnDueDate}
                onChange={(e) => setReturnDueDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
              />
            </div>

            <div className="sm:col-span-3 flex items-center pt-5">
              <label className="flex items-center gap-2 text-xs font-medium text-[#082e49] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isExtension}
                  onChange={(e) => setIsExtension(e.target.checked)}
                  className="h-4 w-4 rounded border-[#bcd8e7] accent-[#0d9488]"
                />
                <span>Rental Extension Agreement (RENTAL SERVICE FEES - EXTENSION)</span>
              </label>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-mono uppercase tracking-wider text-[#557a90]">
                  Materials &amp; Mixed-Source Allocations
                </h3>
                {loadingAvail && (
                  <p className="text-[11px] text-[#0d9488]">
                    Refreshing date availability...
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={addLine}
                className="rounded-lg border border-[#0d9488] bg-[#eef7fc] px-3 py-1.5 text-xs font-semibold text-[#0a3654] hover:bg-[#e1f0f8] cursor-pointer"
              >
                + Add Material Line
              </button>
            </div>

            {lines.map((line, lineIdx) => {
              const avail = availabilityMap[Number(line.material_id)];
              const ownedFree = avail?.available_for_dates ?? 0;
              const reqQty = Number.parseInt(line.requested_qty, 10) || 0;
              const allocTotal = line.allocations.reduce(
                (s, a) => s + (Number.parseInt(a.allocated_qty, 10) || 0),
                0
              );
              const lineSubtotal = lineSubtotals[lineIdx] ?? 0;

              return (
                <div
                  key={line.key}
                  className="rounded-xl border border-[#cbe2ee] bg-[#f4fafe]/70 p-4 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                    <div className="sm:col-span-4">
                      <label className="block text-[11px] font-medium text-[#082e49]">
                        Material
                      </label>
                      <select
                        required
                        value={line.material_id}
                        onChange={(e) => {
                          const nextMat = e.target.value;
                          setLines((prev) =>
                            prev.map((l) =>
                              l.key === line.key
                                ? applyPeriodAndRateToLine(l, nextMat, l.rate_period_type)
                                : l
                            )
                          );
                        }}
                        className="mt-1 w-full rounded-lg border border-[#bcd8e7] bg-white px-2.5 py-1.5 text-sm text-[#082e49]"
                      >
                        {materials.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name} ({m.code})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-medium text-[#082e49]">
                        Charge Basis
                      </label>
                      <select
                        value={line.rate_period_type}
                        onChange={(e) => {
                          const nextPeriod = e.target.value as RatePeriodTypeValue;
                          setLines((prev) =>
                            prev.map((l) =>
                              l.key === line.key
                                ? applyPeriodAndRateToLine(l, l.material_id, nextPeriod)
                                : l
                            )
                          );
                        }}
                        className="mt-1 w-full rounded-lg border border-[#bcd8e7] bg-white px-2 py-1.5 text-xs text-[#082e49]"
                      >
                        <option value="daily">Daily</option>
                        <option value="weekly">Weekly</option>
                        <option value="monthly">Monthly</option>
                        <option value="custom">Flat / Set</option>
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-medium text-[#082e49]">
                        Needed Qty
                      </label>
                      <input
                        type="number"
                        required
                        min="1"
                        value={line.requested_qty}
                        onChange={(e) => {
                          const nextQty = e.target.value;
                          setLines((prev) =>
                            prev.map((l) =>
                              l.key === line.key ? { ...l, requested_qty: nextQty } : l
                            )
                          );
                        }}
                        className="mt-1 w-full rounded-lg border border-[#bcd8e7] bg-white px-2.5 py-1.5 font-mono text-sm text-[#082e49]"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-medium text-[#082e49]">
                        Rate ({currency})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={line.unit_rate}
                        onChange={(e) => {
                          const nextRate = e.target.value;
                          setLines((prev) =>
                            prev.map((l) =>
                              l.key === line.key
                                ? { ...l, unit_rate: nextRate, rate_plan_id: '' }
                                : l
                            )
                          );
                        }}
                        className="mt-1 w-full rounded-lg border border-[#bcd8e7] bg-white px-2.5 py-1.5 font-mono text-sm text-[#082e49]"
                      />
                    </div>

                    <div className="sm:col-span-2 flex items-center justify-between sm:justify-end gap-2">
                      <div className="text-right">
                        <p className="text-[10px] font-mono text-[#557a90]">LINE</p>
                        <p className="font-mono text-xs font-semibold text-[#082e49]">
                          {lineSubtotal.toLocaleString()} {currency}
                        </p>
                      </div>
                      {lines.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeLine(line.key)}
                          className="rounded-md border border-rose-200 bg-white px-2 py-1 text-xs text-rose-700 hover:bg-rose-50 cursor-pointer"
                        >
                          ×
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs border-t border-[#e1f0f8] pt-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                          ownedFree >= reqQty
                            ? 'bg-[#14b8a6]/15 text-[#0f766e]'
                            : 'bg-amber-50 text-amber-800 border border-amber-200'
                        }`}
                      >
                        Owned Free: {ownedFree}
                        {ownedFree < reqQty
                          ? ` (Short ${Math.max(0, reqQty - ownedFree)})`
                          : ''}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                          allocTotal === reqQty
                            ? 'bg-[#0a3654]/10 text-[#0a3654]'
                            : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        Allocated: {allocTotal}/{reqQty}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => autoSplitLine(line.key)}
                        className="rounded-md bg-[#14b8a6] px-2.5 py-1 text-[11px] font-semibold text-[#04282b] hover:bg-[#2dd4bf] cursor-pointer"
                      >
                        Auto-Split Sourcing
                      </button>
                      <button
                        type="button"
                        onClick={() => addAllocation(line.key, 'owned')}
                        className="rounded-md border border-[#bcd8e7] bg-white px-2 py-1 text-[11px] font-medium text-[#0a3654] cursor-pointer"
                      >
                        + Owned
                      </button>
                      <button
                        type="button"
                        onClick={() => addAllocation(line.key, 'supplier')}
                        className="rounded-md border border-[#bcd8e7] bg-white px-2 py-1 text-[11px] font-medium text-[#0a3654] cursor-pointer"
                      >
                        + Supplier
                      </button>
                    </div>
                  </div>

                  {line.allocations.length > 0 && (
                    <div className="space-y-2">
                      {line.allocations.map((alloc) => (
                        <div
                          key={alloc.key}
                          className="rounded-lg border border-[#cbe2ee] bg-white p-2.5 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center text-xs"
                        >
                          <div className="sm:col-span-2">
                            <span
                              className={`inline-flex rounded px-2 py-0.5 text-[11px] font-semibold ${
                                alloc.source_type === 'owned'
                                  ? 'bg-[#eef7fc] text-[#0a3654]'
                                  : 'bg-[#14b8a6]/15 text-[#0f766e]'
                              }`}
                            >
                              {alloc.source_type === 'owned' ? 'Owned Yard' : 'Supplier'}
                            </span>
                          </div>

                          {alloc.source_type === 'owned' ? (
                            <div className="sm:col-span-6">
                              <select
                                required
                                value={alloc.location_id}
                                onChange={(e) =>
                                  updateAllocation(line.key, alloc.key, {
                                    location_id: e.target.value,
                                  })
                                }
                                className="w-full rounded-md border border-[#bcd8e7] bg-white px-2 py-1 text-xs text-[#082e49]"
                              >
                                <option value="">Select yard...</option>
                                {locations.map((loc) => {
                                  const locAvail = avail?.locations.find(
                                    (al) => al.location_id === loc.id
                                  )?.available_qty;
                                  return (
                                    <option key={loc.id} value={loc.id}>
                                      {loc.name} ({loc.code}
                                      {locAvail !== undefined ? ` · ${locAvail} avail` : ''})
                                    </option>
                                  );
                                })}
                              </select>
                            </div>
                          ) : (
                            <>
                              <div className="sm:col-span-3">
                                <select
                                  required
                                  value={alloc.supplier_id}
                                  onChange={(e) =>
                                    updateAllocation(line.key, alloc.key, {
                                      supplier_id: e.target.value,
                                    })
                                  }
                                  className="w-full rounded-md border border-[#bcd8e7] bg-white px-2 py-1 text-xs text-[#082e49]"
                                >
                                  <option value="">Select supplier...</option>
                                  {suppliers.map((sup) => (
                                    <option key={sup.id} value={sup.id}>
                                      {sup.name}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div className="sm:col-span-2">
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  placeholder="Sup. cost"
                                  value={alloc.supplier_unit_cost}
                                  onChange={(e) =>
                                    updateAllocation(line.key, alloc.key, {
                                      supplier_unit_cost: e.target.value,
                                    })
                                  }
                                  className="w-full rounded-md border border-[#bcd8e7] px-2 py-1 font-mono text-xs text-[#082e49]"
                                />
                              </div>
                              <div className="sm:col-span-2">
                                <input
                                  type="date"
                                  value={alloc.supplier_return_due_date}
                                  onChange={(e) =>
                                    updateAllocation(line.key, alloc.key, {
                                      supplier_return_due_date: e.target.value,
                                    })
                                  }
                                  className="w-full rounded-md border border-[#bcd8e7] px-1.5 py-1 text-[11px] text-[#082e49]"
                                />
                              </div>
                              <div className="sm:col-span-2">
                                <select
                                  value={alloc.delivery_mode}
                                  onChange={(e) =>
                                    updateAllocation(line.key, alloc.key, {
                                      delivery_mode: e.target.value as SupplierDeliveryModeValue,
                                    })
                                  }
                                  className="w-full rounded-md border border-[#bcd8e7] bg-white px-1.5 py-1 text-[11px] text-[#082e49]"
                                >
                                  <option value="via_nexus">Via NEXUS</option>
                                  {allowDirectDelivery && (
                                    <option value="direct_to_site">Direct Site</option>
                                  )}
                                </select>
                              </div>
                            </>
                          )}

                          <div className="sm:col-span-2 flex items-center justify-end gap-1.5">
                            <input
                              type="number"
                              required
                              min="1"
                              value={alloc.allocated_qty}
                              onChange={(e) =>
                                updateAllocation(line.key, alloc.key, {
                                  allocated_qty: e.target.value,
                                })
                              }
                              className="w-20 rounded-md border border-[#bcd8e7] px-2 py-1 font-mono text-xs text-[#082e49]"
                            />
                            <button
                              type="button"
                              onClick={() => removeAllocation(line.key, alloc.key)}
                              className="rounded border border-rose-200 px-1.5 py-1 text-rose-700 hover:bg-rose-50 cursor-pointer"
                            >
                              ×
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 border-t border-[#e1f0f8] pt-4">
            <div>
              <label className="block text-[11px] font-medium text-[#082e49]">
                Delivery ({currency})
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={deliveryCharge}
                onChange={(e) => setDeliveryCharge(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-2.5 py-1.5 font-mono text-xs text-[#082e49]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#082e49]">
                Discount ({currency})
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={discountAmount}
                onChange={(e) => setDiscountAmount(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-2.5 py-1.5 font-mono text-xs text-[#082e49]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#082e49]">
                Deposit ({currency})
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={depositAmount}
                onChange={(e) => setDepositAmount(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-2.5 py-1.5 font-mono text-xs text-[#082e49]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#082e49]">
                Tax Rate (%)
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={taxRate}
                onChange={(e) => setTaxRate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-2.5 py-1.5 font-mono text-xs text-[#082e49]"
              />
            </div>
            {customRateMode !== 'prorated_days' && (
              <div>
                <label className="block text-[11px] font-medium text-[#082e49]">
                  Fixed Override
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={fixedOverride}
                  onChange={(e) => setFixedOverride(e.target.value)}
                  placeholder="Optional"
                  className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-2.5 py-1.5 font-mono text-xs text-[#082e49]"
                />
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-medium text-[#082e49]">Order Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Site instructions or mobilization notes..."
              className="mt-1 w-full rounded-lg border border-[#bcd8e7] px-3 py-2 text-sm text-[#082e49]"
            />
          </div>

          <div className="rounded-xl border border-[#cbe2ee] bg-[#eef7fc] px-4 py-3 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap gap-5 text-xs">
              <div>
                <span className="text-[#557a90]">Subtotal: </span>
                <span className="font-mono font-semibold text-[#082e49]">
                  {effectiveSubtotal.toLocaleString()} {currency}
                </span>
              </div>
              <div>
                <span className="text-[#557a90]">Tax: </span>
                <span className="font-mono font-semibold text-[#082e49]">
                  {computedTax.toLocaleString()} {currency}
                </span>
              </div>
              <div>
                <span className="text-[#557a90]">Supplier Cost: </span>
                <span className="font-mono font-semibold text-[#0f766e]">
                  {supplierCostEstimate.toLocaleString()} {currency}
                </span>
              </div>
            </div>
            <div className="text-right">
              <span className="text-xs text-[#557a90] mr-2">Total Rental:</span>
              <span className="font-mono text-base font-bold text-[#082e49]">
                {computedTotal.toLocaleString()} {currency}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#bcd8e7] px-4 py-2 text-sm text-[#3d637a] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg border border-[#0a3654] bg-white px-4 py-2 text-sm font-semibold text-[#0a3654] hover:bg-[#eef7fc] cursor-pointer"
            >
              {saving
                ? 'Saving...'
                : editingOrder
                  ? 'Save Changes'
                  : 'Save Draft'}
            </button>
            {(!editingOrder || editingOrder.status === 'draft') && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void submitOrder(true)}
                className="rounded-lg bg-[#14b8a6] px-4 py-2 text-sm font-semibold text-[#04282b] hover:bg-[#2dd4bf] cursor-pointer"
              >
                {saving ? 'Confirming...' : 'Save & Confirm'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
