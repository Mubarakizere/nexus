'use client';

import { useEffect, useState } from 'react';
import { AppShell } from '@/components/app-shell';
import { useAuth } from '@/components/auth-provider';
import { useToast } from '@/components/toast-provider';
import { API_BASE_URL, ApiError, apiRequest, getStoredToken } from '@/lib/api';
import type {
  CustomerItem,
  LocationItem,
  ManagementReportResponse,
  PaginatedResponse,
  ReportKeyValue,
  SupplierItem,
} from '@/lib/types';

const REPORT_TABS: Array<{ key: ReportKeyValue; label: string; short: string }> = [
  { key: 'rentals-revenue', label: '1. Rentals & Revenue', short: 'Revenue' },
  { key: 'customer-balances', label: '2. Customer Balances', short: 'Customers' },
  { key: 'customer-returns', label: '3. Returns Schedule', short: 'Returns' },
  { key: 'stock-status', label: '4. Stock Breakdown', short: 'Stock' },
  { key: 'owned-vs-supplier', label: '5. Owned vs Supplier', short: 'Sourcing' },
  { key: 'invoice-ageing', label: '6. Invoice Ageing', short: 'Ageing' },
  { key: 'damage-loss', label: '7. Damage & Loss', short: 'Losses' },
];

const CURRENCY_KEYS = new Set([
  'contracted_order_value',
  'billed_revenue',
  'collected_revenue',
  'uncollected_from_billed',
  'total_contracted',
  'total_billed',
  'total_paid',
  'balance_due',
  'overdue_balance',
  'customer_rental_revenue',
  'supplier_cost',
  'estimated_margin',
  'total_amount',
  'paid_amount',
  'repair_fee',
  'replacement_fee',
  'total_recovery_charged',
]);

function formatCellValue(key: string, val: unknown, currency: string): string {
  if (val === null || val === undefined || val === '') return '—';
  if (typeof val === 'boolean') return val ? 'Yes' : 'No';
  if (typeof val === 'number') {
    if (CURRENCY_KEYS.has(key)) {
      return `${val.toLocaleString()} ${currency}`;
    }
    return val.toLocaleString();
  }
  return String(val);
}

function asNum(summary: Record<string, unknown>, key: string): number {
  const val = summary[key];
  return typeof val === 'number' ? val : Number(val ?? 0) || 0;
}

export default function ReportsPage() {
  const { user, companySettings, hasPermission } = useAuth();
  const toast = useToast();

  const canViewReports = hasPermission('view_reports');
  const currency = companySettings?.currency ?? 'RWF';

  const [activeKey, setActiveKey] = useState<ReportKeyValue>('rentals-revenue');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [urgency, setUrgency] = useState('');
  const [groupBy, setGroupBy] = useState<'month' | 'day'>('month');
  const [search, setSearch] = useState('');

  const [customers, setCustomers] = useState<CustomerItem[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierItem[]>([]);
  const [locations, setLocations] = useState<LocationItem[]>([]);

  const [report, setReport] = useState<ManagementReportResponse | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [exportingCsv, setExportingCsv] = useState(false);

  // Load filter dropdown entities once for authorized user
  useEffect(() => {
    if (!user || !canViewReports) return;
    let active = true;

    apiRequest<PaginatedResponse<CustomerItem>>('/customers?per_page=100')
      .then((res) => {
        if (active) setCustomers(res.data);
      })
      .catch(() => {});

    apiRequest<PaginatedResponse<SupplierItem>>('/suppliers?per_page=100')
      .then((res) => {
        if (active) setSuppliers(res.data);
      })
      .catch(() => {});

    apiRequest<PaginatedResponse<LocationItem>>('/locations?per_page=100')
      .then((res) => {
        if (active) setLocations(res.data);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [canViewReports, user]);

  const buildFilterQuery = () => {
    const params = new URLSearchParams();
    if (dateFrom) params.set('date_from', dateFrom);
    if (dateTo) params.set('date_to', dateTo);
    if (customerId) params.set('customer_id', customerId);
    if (supplierId && activeKey === 'owned-vs-supplier') params.set('supplier_id', supplierId);
    if (locationId && activeKey === 'stock-status') params.set('location_id', locationId);
    if (urgency && activeKey === 'customer-returns') params.set('urgency', urgency);
    if (activeKey === 'rentals-revenue') params.set('group_by', groupBy);
    if (search.trim()) params.set('search', search.trim());
    return params.toString();
  };

  const queryStr = buildFilterQuery();
  const requestKey = `${activeKey}|${queryStr}|${canViewReports}`;
  const loading = Boolean(user && canViewReports && loadedKey !== requestKey);

  useEffect(() => {
    if (!user || !canViewReports) return;
    let cancelled = false;

    const url = `/reports/${activeKey}${queryStr ? `?${queryStr}` : ''}`;
    apiRequest<{ report: ManagementReportResponse }>(url)
      .then((res) => {
        if (cancelled) return;
        setReport(res.report);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof ApiError ? err.message : 'Unable to load report.');
      })
      .finally(() => {
        if (!cancelled) setLoadedKey(requestKey);
      });

    return () => {
      cancelled = true;
    };
  }, [activeKey, canViewReports, queryStr, requestKey, user]);

  const handleDownloadCsv = async () => {
    setExportingCsv(true);
    try {
      const token = getStoredToken();
      const qs = buildFilterQuery();
      const url = `${API_BASE_URL}/reports/${activeKey}/csv${qs ? `?${qs}` : ''}`;
      const res = await fetch(url, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        throw new Error(`CSV download failed (${res.status}).`);
      }
      const blob = await res.blob();
      const objUrl = window.URL.createObjectURL(blob);
      const anchor = window.document.createElement('a');
      anchor.href = objUrl;
      anchor.download = `nexus-${activeKey}.csv`;
      window.document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.URL.revokeObjectURL(objUrl);
      toast.success(`Exported nexus-${activeKey}.csv`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Unable to export CSV.');
    } finally {
      setExportingCsv(false);
    }
  };

  const resetFilters = () => {
    setDateFrom('');
    setDateTo('');
    setCustomerId('');
    setSupplierId('');
    setLocationId('');
    setUrgency('');
    setGroupBy('month');
    setSearch('');
  };

  const summary = report?.summary ?? {};
  const activeTabMeta = REPORT_TABS.find((t) => t.key === activeKey);

  const renderSummaryCards = () => {
    if (!report) return null;

    if (activeKey === 'rentals-revenue') {
      return (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
            <p className="font-mono text-[10px] uppercase text-[#557a90]">Total Orders</p>
            <p className="mt-1 font-mono text-xl font-bold text-[#082e49]">
              {asNum(summary, 'total_orders').toLocaleString()}
            </p>
          </div>
          <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
            <p className="font-mono text-[10px] uppercase text-[#557a90]">Contracted Value</p>
            <p className="mt-1 font-mono text-lg font-bold text-[#082e49]">
              {asNum(summary, 'total_contracted_value').toLocaleString()} {currency}
            </p>
          </div>
          <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
            <p className="font-mono text-[10px] uppercase text-[#557a90]">Billed Revenue (INV-)</p>
            <p className="mt-1 font-mono text-lg font-bold text-[#0a3654]">
              {asNum(summary, 'total_billed_revenue').toLocaleString()} {currency}
            </p>
          </div>
          <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
            <p className="font-mono text-[10px] uppercase text-[#557a90]">Collected (REC-)</p>
            <p className="mt-1 font-mono text-lg font-bold text-emerald-700">
              {asNum(summary, 'total_collected_revenue').toLocaleString()} {currency}{' '}
              <span className="text-xs font-normal text-[#557a90]">
                ({asNum(summary, 'collection_rate_pct')}%)
              </span>
            </p>
          </div>
        </div>
      );
    }

    if (activeKey === 'customer-balances') {
      return (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
            <p className="font-mono text-[10px] uppercase text-[#557a90]">Customers</p>
            <p className="mt-1 font-mono text-xl font-bold text-[#082e49]">
              {asNum(summary, 'customers_count').toLocaleString()}
            </p>
          </div>
          <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
            <p className="font-mono text-[10px] uppercase text-[#557a90]">Total Billed</p>
            <p className="mt-1 font-mono text-lg font-bold text-[#082e49]">
              {asNum(summary, 'total_billed').toLocaleString()} {currency}
            </p>
          </div>
          <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
            <p className="font-mono text-[10px] uppercase text-[#557a90]">Total Collected</p>
            <p className="mt-1 font-mono text-lg font-bold text-emerald-700">
              {asNum(summary, 'total_paid').toLocaleString()} {currency}
            </p>
          </div>
          <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
            <p className="font-mono text-[10px] uppercase text-[#557a90]">Balance Due</p>
            <p className="mt-1 font-mono text-lg font-bold text-rose-700">
              {asNum(summary, 'total_balance_due').toLocaleString()} {currency}
            </p>
          </div>
        </div>
      );
    }

    if (activeKey === 'customer-returns') {
      return (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
            <p className="font-mono text-[10px] uppercase text-[#557a90]">Orders With Gear Out</p>
            <p className="mt-1 font-mono text-xl font-bold text-[#082e49]">
              {asNum(summary, 'orders_count')}
            </p>
          </div>
          <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
            <p className="font-mono text-[10px] uppercase text-[#557a90]">Overdue Returns</p>
            <p className="mt-1 font-mono text-xl font-bold text-rose-700">
              {asNum(summary, 'overdue_count')}
            </p>
          </div>
          <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
            <p className="font-mono text-[10px] uppercase text-[#557a90]">Due Within 48h</p>
            <p className="mt-1 font-mono text-xl font-bold text-amber-800">
              {asNum(summary, 'due_soon_count')}
            </p>
          </div>
          <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
            <p className="font-mono text-[10px] uppercase text-[#557a90]">Remaining Out Units</p>
            <p className="mt-1 font-mono text-xl font-bold text-[#0a3654]">
              {asNum(summary, 'total_remaining_out_qty').toLocaleString()}
            </p>
          </div>
        </div>
      );
    }

    if (activeKey === 'stock-status') {
      return (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {[
            ['Available', asNum(summary, 'total_available'), 'text-[#082e49]'],
            ['Reserved', asNum(summary, 'total_reserved'), 'text-[#0a3654]'],
            ['Out on Site', asNum(summary, 'total_out'), 'text-[#0f766e]'],
            ['Damaged', asNum(summary, 'total_damaged'), 'text-amber-800'],
            ['Under Repair', asNum(summary, 'total_under_repair'), 'text-amber-700'],
            ['Lost', asNum(summary, 'total_lost'), 'text-rose-700'],
          ].map(([lbl, num, cls]) => (
            <div key={String(lbl)} className="rounded-xl border border-[#cbe2ee] bg-white p-3.5">
              <p className="font-mono text-[10px] uppercase text-[#557a90]">{lbl}</p>
              <p className={`mt-1 font-mono text-xl font-bold ${cls}`}>
                {Number(num).toLocaleString()}
              </p>
            </div>
          ))}
        </div>
      );
    }

    if (activeKey === 'owned-vs-supplier') {
      return (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
            <p className="font-mono text-[10px] uppercase text-[#557a90]">Owned Split</p>
            <p className="mt-1 font-mono text-lg font-bold text-[#0a3654]">
              {asNum(summary, 'total_owned_units').toLocaleString()} units (
              {asNum(summary, 'owned_share_pct')}%)
            </p>
          </div>
          <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
            <p className="font-mono text-[10px] uppercase text-[#557a90]">Supplier-Rented Split</p>
            <p className="mt-1 font-mono text-lg font-bold text-[#0f766e]">
              {asNum(summary, 'total_supplier_units').toLocaleString()} units (
              {asNum(summary, 'supplier_share_pct')}%)
            </p>
          </div>
          <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
            <p className="font-mono text-[10px] uppercase text-[#557a90]">Supplier Cost</p>
            <p className="mt-1 font-mono text-lg font-bold text-rose-700">
              {asNum(summary, 'total_supplier_cost').toLocaleString()} {currency}
            </p>
          </div>
          <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
            <p className="font-mono text-[10px] uppercase text-[#557a90]">Est. Net Margin</p>
            <p className="mt-1 font-mono text-lg font-bold text-emerald-700">
              {asNum(summary, 'net_estimated_margin').toLocaleString()} {currency}
            </p>
          </div>
        </div>
      );
    }

    if (activeKey === 'invoice-ageing') {
      const buckets = (summary.buckets as Record<string, number> | undefined) ?? {};
      return (
        <div className="space-y-3">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
              <p className="font-mono text-[10px] uppercase text-[#557a90]">Invoices Listed</p>
              <p className="mt-1 font-mono text-xl font-bold text-[#082e49]">
                {asNum(summary, 'invoices_count')}
              </p>
            </div>
            <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
              <p className="font-mono text-[10px] uppercase text-[#557a90]">Total Billed</p>
              <p className="mt-1 font-mono text-lg font-bold text-[#082e49]">
                {asNum(summary, 'total_billed').toLocaleString()} {currency}
              </p>
            </div>
            <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
              <p className="font-mono text-[10px] uppercase text-[#557a90]">Outstanding Due</p>
              <p className="mt-1 font-mono text-lg font-bold text-[#0a3654]">
                {asNum(summary, 'total_balance_due').toLocaleString()} {currency}
              </p>
            </div>
            <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
              <p className="font-mono text-[10px] uppercase text-[#557a90]">Total Overdue</p>
              <p className="mt-1 font-mono text-lg font-bold text-rose-700">
                {asNum(summary, 'total_overdue_balance').toLocaleString()} {currency}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {[
              ['Current', buckets.current ?? 0, 'bg-[#eef7fc] text-[#0a3654]'],
              ['1–30 Days', buckets.days_1_30 ?? 0, 'bg-amber-50 text-amber-800'],
              ['31–60 Days', buckets.days_31_60 ?? 0, 'bg-orange-50 text-orange-800'],
              ['61–90 Days', buckets.days_61_90 ?? 0, 'bg-rose-50 text-rose-700'],
              ['90+ Days', buckets.days_90_plus ?? 0, 'bg-rose-100 text-rose-900'],
            ].map(([lbl, val, tone]) => (
              <div key={String(lbl)} className={`rounded-xl border border-[#cbe2ee] p-3 ${tone}`}>
                <p className="font-mono text-[10px] uppercase">{lbl}</p>
                <p className="mt-0.5 font-mono text-sm font-bold">
                  {Number(val).toLocaleString()} {currency}
                </p>
              </div>
            ))}
          </div>
        </div>
      );
    }

    return (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
          <p className="font-mono text-[10px] uppercase text-[#557a90]">Damaged / Repair</p>
          <p className="mt-1 font-mono text-xl font-bold text-amber-800">
            {asNum(summary, 'total_damaged_qty')} / {asNum(summary, 'total_under_repair_qty')}
          </p>
        </div>
        <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
          <p className="font-mono text-[10px] uppercase text-[#557a90]">Lost / Unreturned</p>
          <p className="mt-1 font-mono text-xl font-bold text-rose-700">
            {asNum(summary, 'total_lost_qty')}
          </p>
        </div>
        <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
          <p className="font-mono text-[10px] uppercase text-[#557a90]">Repair + Repl. Charged</p>
          <p className="mt-1 font-mono text-lg font-bold text-[#082e49]">
            {asNum(summary, 'total_recovery_charged').toLocaleString()} {currency}
          </p>
        </div>
        <div className="rounded-xl border border-[#cbe2ee] bg-white p-4">
          <p className="font-mono text-[10px] uppercase text-[#557a90]">Est. Replacement Value</p>
          <p className="mt-1 font-mono text-lg font-bold text-rose-700">
            {asNum(summary, 'total_estimated_loss_value').toLocaleString()} {currency}
          </p>
        </div>
      </div>
    );
  };

  return (
    <AppShell
      title="Management Reports"
      subtitle="Live operational reports, filters & CSV export"
      actions={
        canViewReports && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-lg border border-[#cbe2ee] bg-white px-3 py-1.5 text-xs font-semibold text-[#0a3654] hover:border-[#0d9488] cursor-pointer"
            >
              Print
            </button>
            <button
              type="button"
              disabled={exportingCsv}
              onClick={() => void handleDownloadCsv()}
              className="rounded-lg bg-[#14b8a6] px-3 py-1.5 text-xs font-semibold text-[#04282b] hover:bg-[#2dd4bf] disabled:opacity-50 cursor-pointer"
            >
              {exportingCsv ? 'Exporting...' : 'Download CSV'}
            </button>
          </div>
        )
      }
    >
      {!canViewReports ? (
        <div className="rounded-xl border border-[#bcd8e7] bg-[#e1f0f8] p-6 text-sm text-[#082e49]">
          Your role does not have permission to view management reports.
        </div>
      ) : (
        <div className="space-y-5">
          {/* Print Letterhead Header (visible cleanly when printing) */}
          <div className="hidden print:block border-b-2 border-[#0a3654] pb-3 mb-4">
            <p className="text-lg font-bold text-[#082e49]">
              {companySettings?.company_name ?? 'NEXUS Frame Management'}
            </p>
            <p className="text-sm font-semibold text-[#0a3654]">{report?.title ?? activeTabMeta?.label}</p>
            {(dateFrom || dateTo) && (
              <p className="text-xs text-[#557a90]">
                Range: {dateFrom || 'Start'} → {dateTo || 'Present'}
              </p>
            )}
          </div>

          {/* 7 Report Tabs */}
          <div className="flex flex-wrap gap-1.5 border-b border-[#cbe2ee] pb-3 print:hidden">
            {REPORT_TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveKey(t.key)}
                className={`rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                  activeKey === t.key
                    ? 'bg-[#0a3654] text-white'
                    : 'border border-[#cbe2ee] bg-white text-[#3d637a] hover:border-[#0d9488]'
                }`}
              >
                <span className="hidden sm:inline">{t.label}</span>
                <span className="sm:hidden">{t.short}</span>
              </button>
            ))}
          </div>

          {/* Interactive Filters Toolbar */}
          <div className="rounded-xl border border-[#cbe2ee] bg-white p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-3 items-end print:hidden">
            {activeKey !== 'stock-status' && (
              <>
                <label className="flex flex-col gap-1.5 min-w-0">
                  <span className="text-[11px] font-medium text-[#557a90]">From Date</span>
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={(e) => setDateFrom(e.target.value)}
                    className="h-9 w-full min-w-0 rounded-lg border border-[#bcd8e7] bg-white px-2.5 text-xs text-[#082e49] focus:border-[#0d9488] focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1.5 min-w-0">
                  <span className="text-[11px] font-medium text-[#557a90]">To Date</span>
                  <input
                    type="date"
                    value={dateTo}
                    onChange={(e) => setDateTo(e.target.value)}
                    className="h-9 w-full min-w-0 rounded-lg border border-[#bcd8e7] bg-white px-2.5 text-xs text-[#082e49] focus:border-[#0d9488] focus:outline-none"
                  />
                </label>
              </>
            )}

            {activeKey !== 'stock-status' && (
              <label className="flex flex-col gap-1.5 min-w-0">
                <span className="text-[11px] font-medium text-[#557a90]">Customer</span>
                <select
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className="h-9 w-full min-w-0 rounded-lg border border-[#bcd8e7] bg-white px-2.5 text-xs text-[#082e49] focus:border-[#0d9488] focus:outline-none"
                >
                  <option value="">All Customers</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {activeKey === 'owned-vs-supplier' && (
              <label className="flex flex-col gap-1.5 min-w-0">
                <span className="text-[11px] font-medium text-[#557a90]">Supplier</span>
                <select
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                  className="h-9 w-full min-w-0 rounded-lg border border-[#bcd8e7] bg-white px-2.5 text-xs text-[#082e49] focus:border-[#0d9488] focus:outline-none"
                >
                  <option value="">All Suppliers</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {activeKey === 'stock-status' && (
              <label className="flex flex-col gap-1.5 min-w-0">
                <span className="text-[11px] font-medium text-[#557a90]">Yard / Location</span>
                <select
                  value={locationId}
                  onChange={(e) => setLocationId(e.target.value)}
                  className="h-9 w-full min-w-0 rounded-lg border border-[#bcd8e7] bg-white px-2.5 text-xs text-[#082e49] focus:border-[#0d9488] focus:outline-none"
                >
                  <option value="">All Locations</option>
                  {locations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name} ({loc.code})
                    </option>
                  ))}
                </select>
              </label>
            )}

            {activeKey === 'customer-returns' && (
              <label className="flex flex-col gap-1.5 min-w-0">
                <span className="text-[11px] font-medium text-[#557a90]">Urgency</span>
                <select
                  value={urgency}
                  onChange={(e) => setUrgency(e.target.value)}
                  className="h-9 w-full min-w-0 rounded-lg border border-[#bcd8e7] bg-white px-2.5 text-xs text-[#082e49] focus:border-[#0d9488] focus:outline-none"
                >
                  <option value="">All Due</option>
                  <option value="overdue">Overdue Only</option>
                  <option value="due_soon">Due Within 48h</option>
                  <option value="upcoming">Upcoming (&gt; 2d)</option>
                </select>
              </label>
            )}

            {activeKey === 'rentals-revenue' && (
              <label className="flex flex-col gap-1.5 min-w-0">
                <span className="text-[11px] font-medium text-[#557a90]">Group Period</span>
                <select
                  value={groupBy}
                  onChange={(e) => setGroupBy(e.target.value as 'month' | 'day')}
                  className="h-9 w-full min-w-0 rounded-lg border border-[#bcd8e7] bg-white px-2.5 text-xs text-[#082e49] focus:border-[#0d9488] focus:outline-none"
                >
                  <option value="month">Monthly</option>
                  <option value="day">Daily</option>
                </select>
              </label>
            )}

            {activeKey !== 'rentals-revenue' && (
              <label className="flex flex-col gap-1.5 min-w-0">
                <span className="text-[11px] font-medium text-[#557a90]">Quick Search</span>
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Order #, customer, code..."
                  className="h-9 w-full min-w-0 rounded-lg border border-[#bcd8e7] bg-white px-2.5 text-xs text-[#082e49] focus:border-[#0d9488] focus:outline-none"
                />
              </label>
            )}

            <div className="flex items-end">
              <button
                type="button"
                onClick={resetFilters}
                className="h-9 w-full rounded-lg border border-[#bcd8e7] bg-[#f4fafe] px-3 text-xs font-semibold text-[#0a3654] hover:border-[#0d9488] hover:bg-white cursor-pointer transition-colors"
              >
                Reset Filters
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {error}
            </div>
          )}

          {renderSummaryCards()}

          {/* Mobile Card View */}
          <div className="grid gap-3 md:hidden">
            {loading ? (
              <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
                Generating report...
              </div>
            ) : !report || report.rows.length === 0 ? (
              <div className="rounded-xl border border-[#cbe2ee] bg-white p-6 text-center text-sm text-[#557a90]">
                No records found for this report filter.
              </div>
            ) : (
              report.rows.map((row, rIdx) => (
                <div
                  key={rIdx}
                  className="rounded-xl border border-[#cbe2ee] bg-white p-4 space-y-1.5 text-xs"
                >
                  {report.columns.map((col) => (
                    <div key={col.key} className="flex justify-between gap-2">
                      <span className="text-[#557a90]">{col.label}</span>
                      <span className="font-mono font-medium text-[#082e49] text-right">
                        {formatCellValue(col.key, row[col.key], currency)}
                      </span>
                    </div>
                  ))}
                </div>
              ))
            )}
          </div>

          {/* Desktop & Print Report Table */}
          <div className="hidden md:block print:block rounded-xl border border-[#cbe2ee] bg-white overflow-x-auto print:border-0">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#e1f0f8] bg-[#f4fafe] font-mono uppercase text-[11px] text-[#557a90]">
                <tr>
                  {report?.columns.map((col) => (
                    <th key={col.key} className="px-3 py-2.5 whitespace-nowrap">
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e1f0f8]">
                {loading ? (
                  <tr>
                    <td
                      colSpan={Math.max(report?.columns.length ?? 4, 1)}
                      className="px-3 py-8 text-center text-sm text-[#557a90]"
                    >
                      Generating report...
                    </td>
                  </tr>
                ) : !report || report.rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={Math.max(report?.columns.length ?? 4, 1)}
                      className="px-3 py-8 text-center text-sm text-[#557a90]"
                    >
                      No records match the current filters.
                    </td>
                  </tr>
                ) : (
                  report.rows.map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-[#f4fafe]">
                      {report.columns.map((col, cIdx) => (
                        <td
                          key={col.key}
                          className={`px-3 py-2.5 ${
                            cIdx === 0 ? 'font-semibold text-[#082e49]' : 'text-[#3d637a]'
                          } ${typeof row[col.key] === 'number' ? 'font-mono' : ''}`}
                        >
                          {formatCellValue(col.key, row[col.key], currency)}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {activeKey === 'owned-vs-supplier' &&
            Array.isArray(summary.supplier_breakdown) &&
            summary.supplier_breakdown.length > 0 && (
              <div className="rounded-xl border border-[#cbe2ee] bg-white p-4 space-y-2.5">
                <h3 className="text-xs font-mono uppercase tracking-wider text-[#557a90]">
                  Supplier Payables &amp; Return Summary
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#e1f0f8] text-[#557a90] font-mono">
                      <tr>
                        <th className="py-1.5 pr-3">Supplier</th>
                        <th className="py-1.5 pr-3 text-right">Allocations</th>
                        <th className="py-1.5 pr-3 text-right">Units Rented</th>
                        <th className="py-1.5 pr-3 text-right">Returned to Supplier</th>
                        <th className="py-1.5 pr-3 text-right">Still Due</th>
                        <th className="py-1.5 text-right">Total Cost ({currency})</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#e1f0f8]">
                      {(
                        summary.supplier_breakdown as Array<{
                          supplier_id: number;
                          supplier_name: string;
                          allocations_count: number;
                          total_units: number;
                          returned_to_supplier: number;
                          remaining_to_return: number;
                          total_supplier_cost: number;
                        }>
                      ).map((sup) => (
                        <tr key={sup.supplier_id}>
                          <td className="py-1.5 pr-3 font-semibold text-[#082e49]">
                            {sup.supplier_name}
                          </td>
                          <td className="py-1.5 pr-3 text-right font-mono">
                            {sup.allocations_count}
                          </td>
                          <td className="py-1.5 pr-3 text-right font-mono">{sup.total_units}</td>
                          <td className="py-1.5 pr-3 text-right font-mono text-emerald-700">
                            {sup.returned_to_supplier}
                          </td>
                          <td className="py-1.5 pr-3 text-right font-mono text-amber-800">
                            {sup.remaining_to_return}
                          </td>
                          <td className="py-1.5 text-right font-mono font-bold text-[#082e49]">
                            {sup.total_supplier_cost.toLocaleString()} {currency}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
        </div>
      )}
    </AppShell>
  );
}
