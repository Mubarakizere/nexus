<?php

namespace App\Services;

use App\Enums\AllocationSourceType;
use App\Enums\InvoiceStatus;
use App\Enums\RentalOrderStatus;
use App\Models\CompanySetting;
use App\Models\Customer;
use App\Models\Invoice;
use App\Models\OrderAllocation;
use App\Models\Payment;
use App\Models\RentalOrder;
use App\Models\ReturnInspectionItem;
use App\Models\StockBalance;
use App\Models\StockReservation;
use Carbon\Carbon;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

class ReportService
{
    public const VALID_REPORT_KEYS = [
        'rentals-revenue',
        'customer-balances',
        'customer-returns',
        'stock-status',
        'owned-vs-supplier',
        'invoice-ageing',
        'damage-loss',
    ];

    /**
     * Generate any of the 7 management reports using normalized filters.
     *
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function generate(string $key, array $filters = []): array
    {
        return match ($key) {
            'rentals-revenue' => $this->rentalsAndRevenue($filters),
            'customer-balances' => $this->customerBalances($filters),
            'customer-returns' => $this->customerReturns($filters),
            'stock-status' => $this->stockStatusBreakdown($filters),
            'owned-vs-supplier' => $this->ownedVsSupplier($filters),
            'invoice-ageing' => $this->invoiceAgeing($filters),
            'damage-loss' => $this->damageAndLoss($filters),
            default => throw new NotFoundHttpException("Unknown report key '{$key}'."),
        };
    }

    /**
     * Report 1: Rentals & Revenue by Period.
     *
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function rentalsAndRevenue(array $filters): array
    {
        $currency = CompanySetting::current()->currency ?: 'RWF';
        $groupBy = ($filters['group_by'] ?? 'month') === 'day' ? 'day' : 'month';
        $dateFrom = $filters['date_from'] ?? null;
        $dateTo = $filters['date_to'] ?? null;
        $customerId = ! empty($filters['customer_id']) ? (int) $filters['customer_id'] : null;

        $bucketKey = static fn (?string $dateStr): string => $dateStr
            ? ($groupBy === 'day' ? substr($dateStr, 0, 10) : substr($dateStr, 0, 7))
            : 'Unknown';

        $ordersQuery = RentalOrder::query()
            ->where('status', '!=', RentalOrderStatus::Cancelled->value);
        if ($dateFrom) {
            $ordersQuery->whereDate('start_date', '>=', $dateFrom);
        }
        if ($dateTo) {
            $ordersQuery->whereDate('start_date', '<=', $dateTo);
        }
        if ($customerId) {
            $ordersQuery->where('customer_id', $customerId);
        }
        $orders = $ordersQuery->get(['id', 'start_date', 'is_mixed_source', 'total_amount']);

        $invoicesQuery = Invoice::query();
        if ($dateFrom) {
            $invoicesQuery->whereDate('issue_date', '>=', $dateFrom);
        }
        if ($dateTo) {
            $invoicesQuery->whereDate('issue_date', '<=', $dateTo);
        }
        if ($customerId) {
            $invoicesQuery->where('customer_id', $customerId);
        }
        $invoices = $invoicesQuery->get(['id', 'issue_date', 'total_amount', 'balance_due']);

        $paymentsQuery = Payment::query();
        if ($dateFrom) {
            $paymentsQuery->whereDate('payment_date', '>=', $dateFrom);
        }
        if ($dateTo) {
            $paymentsQuery->whereDate('payment_date', '<=', $dateTo);
        }
        if ($customerId) {
            $paymentsQuery->where('customer_id', $customerId);
        }
        $payments = $paymentsQuery->get(['id', 'payment_date', 'amount']);

        $buckets = [];
        $ensureBucket = static function (string $period) use (&$buckets, $currency): void {
            if (! isset($buckets[$period])) {
                $buckets[$period] = [
                    'period' => $period,
                    'orders_count' => 0,
                    'mixed_orders_count' => 0,
                    'contracted_order_value' => 0.0,
                    'invoices_issued_count' => 0,
                    'billed_revenue' => 0.0,
                    'collected_revenue' => 0.0,
                    'uncollected_from_billed' => 0.0,
                    'currency' => $currency,
                ];
            }
        };

        foreach ($orders as $order) {
            $p = $bucketKey($order->start_date?->format('Y-m-d'));
            $ensureBucket($p);
            $buckets[$p]['orders_count']++;
            if ($order->is_mixed_source) {
                $buckets[$p]['mixed_orders_count']++;
            }
            $buckets[$p]['contracted_order_value'] += (float) $order->total_amount;
        }

        foreach ($invoices as $inv) {
            $p = $bucketKey($inv->issue_date?->format('Y-m-d'));
            $ensureBucket($p);
            $buckets[$p]['invoices_issued_count']++;
            $buckets[$p]['billed_revenue'] += (float) $inv->total_amount;
            $buckets[$p]['uncollected_from_billed'] += (float) $inv->balance_due;
        }

        foreach ($payments as $pay) {
            $p = $bucketKey($pay->payment_date?->format('Y-m-d'));
            $ensureBucket($p);
            $buckets[$p]['collected_revenue'] += (float) $pay->amount;
        }

        krsort($buckets);

        $rows = array_values(array_map(static function (array $row): array {
            $row['contracted_order_value'] = round($row['contracted_order_value'], 2);
            $row['billed_revenue'] = round($row['billed_revenue'], 2);
            $row['collected_revenue'] = round($row['collected_revenue'], 2);
            $row['uncollected_from_billed'] = round($row['uncollected_from_billed'], 2);

            return $row;
        }, $buckets));

        $totalBilled = round(array_sum(array_column($rows, 'billed_revenue')), 2);
        $totalCollected = round(array_sum(array_column($rows, 'collected_revenue')), 2);

        return [
            'report_key' => 'rentals-revenue',
            'title' => 'Rentals & Revenue by Period',
            'filters' => [
                'date_from' => $dateFrom,
                'date_to' => $dateTo,
                'customer_id' => $customerId,
                'group_by' => $groupBy,
            ],
            'summary' => [
                'currency' => $currency,
                'periods_count' => count($rows),
                'total_orders' => (int) array_sum(array_column($rows, 'orders_count')),
                'total_contracted_value' => round(array_sum(array_column($rows, 'contracted_order_value')), 2),
                'total_billed_revenue' => $totalBilled,
                'total_collected_revenue' => $totalCollected,
                'collection_rate_pct' => $totalBilled > 0 ? round(($totalCollected / $totalBilled) * 100, 1) : 0.0,
            ],
            'columns' => [
                ['key' => 'period', 'label' => 'Period'],
                ['key' => 'orders_count', 'label' => 'Orders'],
                ['key' => 'mixed_orders_count', 'label' => 'Mixed Orders'],
                ['key' => 'contracted_order_value', 'label' => 'Contracted Value'],
                ['key' => 'invoices_issued_count', 'label' => 'Invoices Issued'],
                ['key' => 'billed_revenue', 'label' => 'Billed Revenue'],
                ['key' => 'collected_revenue', 'label' => 'Collected Revenue'],
                ['key' => 'uncollected_from_billed', 'label' => 'Invoice Balance Due'],
            ],
            'rows' => $rows,
        ];
    }

    /**
     * Report 2: Customer Rental History & Balances.
     *
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function customerBalances(array $filters): array
    {
        $currency = CompanySetting::current()->currency ?: 'RWF';
        $customerId = ! empty($filters['customer_id']) ? (int) $filters['customer_id'] : null;
        $dateFrom = $filters['date_from'] ?? null;
        $dateTo = $filters['date_to'] ?? null;
        $search = mb_strtolower(trim((string) ($filters['search'] ?? '')));
        $onlyWithBalance = ! empty($filters['only_with_balance']);

        $customers = Customer::query()
            ->when($customerId, fn ($q) => $q->where('id', $customerId))
            ->when($search !== '', fn ($q) => $q->where(function ($sub) use ($search) {
                $sub->where('name', 'like', "%{$search}%")
                    ->orWhere('contact_person', 'like', "%{$search}%")
                    ->orWhere('phone', 'like', "%{$search}%");
            }))
            ->with([
                'rentalOrders' => function ($q) use ($dateFrom, $dateTo) {
                    $q->where('status', '!=', RentalOrderStatus::Cancelled->value);
                    if ($dateFrom) {
                        $q->whereDate('start_date', '>=', $dateFrom);
                    }
                    if ($dateTo) {
                        $q->whereDate('start_date', '<=', $dateTo);
                    }
                },
                'invoices' => function ($q) use ($dateFrom, $dateTo) {
                    if ($dateFrom) {
                        $q->whereDate('issue_date', '>=', $dateFrom);
                    }
                    if ($dateTo) {
                        $q->whereDate('issue_date', '<=', $dateTo);
                    }
                },
            ])
            ->orderBy('name')
            ->get();

        $rows = [];
        foreach ($customers as $customer) {
            $ordersCount = $customer->rentalOrders->count();
            $activeOrders = $customer->rentalOrders->whereIn('status', [
                RentalOrderStatus::Confirmed,
                RentalOrderStatus::Dispatched,
                RentalOrderStatus::PartiallyReturned,
            ])->count();
            $totalContracted = round((float) $customer->rentalOrders->sum('total_amount'), 2);
            $invoicesCount = $customer->invoices->count();
            $totalBilled = round((float) $customer->invoices->sum('total_amount'), 2);
            $totalPaid = round((float) $customer->invoices->sum('paid_amount'), 2);
            $balanceDue = round((float) $customer->invoices->sum('balance_due'), 2);
            $overdueBalance = round((float) $customer->invoices->filter->isEffectivelyOverdue()->sum('balance_due'), 2);

            if ($onlyWithBalance && $balanceDue <= 0) {
                continue;
            }
            if (($dateFrom || $dateTo) && $ordersCount === 0 && $invoicesCount === 0) {
                continue;
            }

            $rows[] = [
                'customer_id' => $customer->id,
                'customer_name' => $customer->name,
                'contact_person' => $customer->contact_person ?? '',
                'phone' => $customer->phone ?? '',
                'orders_count' => $ordersCount,
                'active_orders_count' => $activeOrders,
                'total_contracted' => $totalContracted,
                'invoices_count' => $invoicesCount,
                'total_billed' => $totalBilled,
                'total_paid' => $totalPaid,
                'balance_due' => $balanceDue,
                'overdue_balance' => $overdueBalance,
                'currency' => $currency,
                'last_order_date' => $customer->rentalOrders->max('start_date')?->format('Y-m-d') ?? '',
            ];
        }

        usort($rows, fn (array $a, array $b) => [$b['balance_due'], $b['total_billed'], $a['customer_name']] <=> [$a['balance_due'], $a['total_billed'], $b['customer_name']]);

        return [
            'report_key' => 'customer-balances',
            'title' => 'Customer Rental History & Balances',
            'filters' => [
                'customer_id' => $customerId,
                'date_from' => $dateFrom,
                'date_to' => $dateTo,
                'search' => $search,
            ],
            'summary' => [
                'currency' => $currency,
                'customers_count' => count($rows),
                'total_orders' => (int) array_sum(array_column($rows, 'orders_count')),
                'total_billed' => round(array_sum(array_column($rows, 'total_billed')), 2),
                'total_paid' => round(array_sum(array_column($rows, 'total_paid')), 2),
                'total_balance_due' => round(array_sum(array_column($rows, 'balance_due')), 2),
                'total_overdue_balance' => round(array_sum(array_column($rows, 'overdue_balance')), 2),
            ],
            'columns' => [
                ['key' => 'customer_name', 'label' => 'Customer'],
                ['key' => 'contact_person', 'label' => 'Contact Person'],
                ['key' => 'phone', 'label' => 'Phone'],
                ['key' => 'orders_count', 'label' => 'Orders'],
                ['key' => 'active_orders_count', 'label' => 'Active'],
                ['key' => 'total_contracted', 'label' => 'Contracted Value'],
                ['key' => 'total_billed', 'label' => 'Total Billed'],
                ['key' => 'total_paid', 'label' => 'Total Paid'],
                ['key' => 'balance_due', 'label' => 'Balance Due'],
                ['key' => 'overdue_balance', 'label' => 'Overdue Balance'],
            ],
            'rows' => $rows,
        ];
    }

    /**
     * Report 3: Upcoming & Overdue Customer Returns.
     *
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function customerReturns(array $filters): array
    {
        $today = today();
        $customerId = ! empty($filters['customer_id']) ? (int) $filters['customer_id'] : null;
        $dateFrom = $filters['date_from'] ?? null;
        $dateTo = $filters['date_to'] ?? null;
        $urgencyFilter = trim((string) ($filters['urgency'] ?? ''));
        $search = mb_strtolower(trim((string) ($filters['search'] ?? '')));

        $orders = RentalOrder::query()
            ->with(['customer:id,name,contact_person,phone', 'jobSite:id,site_name', 'items.allocations'])
            ->whereIn('status', [
                RentalOrderStatus::Dispatched->value,
                RentalOrderStatus::PartiallyReturned->value,
            ])
            ->when($customerId, fn ($q) => $q->where('customer_id', $customerId))
            ->when($dateFrom, fn ($q) => $q->whereDate('expected_return_date', '>=', $dateFrom))
            ->when($dateTo, fn ($q) => $q->whereDate('expected_return_date', '<=', $dateTo))
            ->orderBy('expected_return_date')
            ->get();

        $rows = [];
        $overdueCount = 0;
        $dueSoonCount = 0;

        foreach ($orders as $order) {
            $dispQty = (int) $order->items->sum(fn ($i) => $i->allocations->sum('dispatched_qty'));
            $retQty = (int) $order->items->sum(fn ($i) => $i->allocations->sum('returned_qty'));
            $remQty = max(0, $dispQty - $retQty);

            if ($remQty <= 0) {
                continue;
            }

            $due = Carbon::parse($order->expected_return_date)->startOfDay();
            $daysDelta = (int) $today->diffInDays($due, false);
            $urgency = $daysDelta < 0 ? 'overdue' : ($daysDelta <= 2 ? 'due_soon' : 'upcoming');
            $urgencyLabel = $daysDelta < 0
                ? sprintf('%d day(s) overdue', abs($daysDelta))
                : ($daysDelta === 0 ? 'Due today' : sprintf('%d day(s) left', $daysDelta));

            if ($urgencyFilter !== '' && $urgency !== $urgencyFilter) {
                continue;
            }

            if ($search !== '') {
                $hay = mb_strtolower(implode(' ', array_filter([
                    $order->order_number,
                    $order->customer?->name,
                    $order->customer?->phone,
                    $order->jobSite?->site_name,
                ])));
                if (! str_contains($hay, $search)) {
                    continue;
                }
            }

            if ($urgency === 'overdue') {
                $overdueCount++;
            } elseif ($urgency === 'due_soon') {
                $dueSoonCount++;
            }

            $rows[] = [
                'order_id' => $order->id,
                'order_number' => $order->order_number,
                'customer_name' => $order->customer?->name ?? 'Customer',
                'contact_person' => $order->customer?->contact_person ?? '',
                'customer_phone' => $order->customer?->phone ?? '',
                'job_site_name' => $order->jobSite?->site_name ?? '',
                'start_date' => $order->start_date?->format('Y-m-d') ?? '',
                'expected_return_date' => $due->format('Y-m-d'),
                'days_delta' => $daysDelta,
                'urgency' => $urgency,
                'urgency_label' => $urgencyLabel,
                'dispatched_qty' => $dispQty,
                'returned_qty' => $retQty,
                'remaining_out_qty' => $remQty,
            ];
        }

        return [
            'report_key' => 'customer-returns',
            'title' => 'Upcoming & Overdue Customer Returns',
            'filters' => [
                'customer_id' => $customerId,
                'date_from' => $dateFrom,
                'date_to' => $dateTo,
                'urgency' => $urgencyFilter,
                'search' => $search,
            ],
            'summary' => [
                'orders_count' => count($rows),
                'overdue_count' => $overdueCount,
                'due_soon_count' => $dueSoonCount,
                'total_remaining_out_qty' => (int) array_sum(array_column($rows, 'remaining_out_qty')),
            ],
            'columns' => [
                ['key' => 'order_number', 'label' => 'Order #'],
                ['key' => 'customer_name', 'label' => 'Customer'],
                ['key' => 'customer_phone', 'label' => 'Phone'],
                ['key' => 'job_site_name', 'label' => 'Job Site'],
                ['key' => 'expected_return_date', 'label' => 'Expected Return'],
                ['key' => 'urgency_label', 'label' => 'Schedule Status'],
                ['key' => 'dispatched_qty', 'label' => 'Dispatched'],
                ['key' => 'returned_qty', 'label' => 'Returned'],
                ['key' => 'remaining_out_qty', 'label' => 'Remaining Out'],
            ],
            'rows' => $rows,
        ];
    }

    /**
     * Report 4: Stock Status Breakdown (available, reserved, out, damaged, under-repair, lost per material/location).
     *
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function stockStatusBreakdown(array $filters): array
    {
        $materialId = ! empty($filters['material_id']) ? (int) $filters['material_id'] : null;
        $locationId = ! empty($filters['location_id']) ? (int) $filters['location_id'] : null;
        $search = mb_strtolower(trim((string) ($filters['search'] ?? '')));

        $activeStatuses = StockReservation::ACTIVE_STATUSES;
        if (CompanySetting::current()->reservation_trigger === 'proforma') {
            $activeStatuses[] = 'proforma';
        }

        $todayStr = today()->format('Y-m-d');
        $reservations = StockReservation::query()
            ->whereIn('status', $activeStatuses)
            ->whereDate('end_date', '>=', $todayStr)
            ->when($materialId, fn ($q) => $q->where('material_id', $materialId))
            ->when($locationId, fn ($q) => $q->where('location_id', $locationId))
            ->get(['material_id', 'location_id', 'allocated_qty', 'returned_qty']);

        $reservedMap = [];
        foreach ($reservations as $res) {
            $key = sprintf('%d:%d', (int) $res->material_id, (int) ($res->location_id ?? 0));
            $reservedMap[$key] = ($reservedMap[$key] ?? 0) + max(0, (int) $res->allocated_qty - (int) $res->returned_qty);
        }

        $balances = StockBalance::query()
            ->with(['material:id,code,name,category,unit,low_stock_threshold', 'location:id,code,name'])
            ->when($materialId, fn ($q) => $q->where('material_id', $materialId))
            ->when($locationId, fn ($q) => $q->where('location_id', $locationId))
            ->get();

        $rows = [];
        $lowStockCount = 0;

        foreach ($balances as $bal) {
            $mat = $bal->material;
            $loc = $bal->location;
            if (! $mat || ! $loc) {
                continue;
            }

            if ($search !== '') {
                $hay = mb_strtolower(implode(' ', array_filter([
                    $mat->code,
                    $mat->name,
                    $mat->category,
                    $loc->code,
                    $loc->name,
                ])));
                if (! str_contains($hay, $search)) {
                    continue;
                }
            }

            $key = sprintf('%d:%d', $mat->id, $loc->id);
            $reserved = (int) ($reservedMap[$key] ?? 0);
            $avail = (int) $bal->available_qty;
            $out = (int) $bal->out_qty;
            $damaged = (int) $bal->damaged_qty;
            $repair = (int) $bal->under_repair_qty;
            $lost = (int) $bal->lost_qty;
            $isLow = $avail <= (int) $mat->low_stock_threshold;

            if ($isLow) {
                $lowStockCount++;
            }

            $rows[] = [
                'material_id' => $mat->id,
                'location_id' => $loc->id,
                'material_code' => $mat->code,
                'material_name' => $mat->name,
                'category' => $mat->category ?? '',
                'unit' => $mat->unit,
                'location_name' => sprintf('%s (%s)', $loc->name, $loc->code),
                'available_qty' => $avail,
                'reserved_qty' => $reserved,
                'out_qty' => $out,
                'damaged_qty' => $damaged,
                'under_repair_qty' => $repair,
                'lost_qty' => $lost,
                'total_tracked_qty' => $avail + $out + $damaged + $repair + $lost,
                'low_stock_threshold' => (int) $mat->low_stock_threshold,
                'is_low_stock' => $isLow,
            ];
        }

        usort($rows, fn (array $a, array $b) => [$a['material_name'], $a['location_name']] <=> [$b['material_name'], $b['location_name']]);

        return [
            'report_key' => 'stock-status',
            'title' => 'Stock Status Breakdown',
            'filters' => [
                'material_id' => $materialId,
                'location_id' => $locationId,
                'search' => $search,
            ],
            'summary' => [
                'rows_count' => count($rows),
                'low_stock_rows_count' => $lowStockCount,
                'total_available' => (int) array_sum(array_column($rows, 'available_qty')),
                'total_reserved' => (int) array_sum(array_column($rows, 'reserved_qty')),
                'total_out' => (int) array_sum(array_column($rows, 'out_qty')),
                'total_damaged' => (int) array_sum(array_column($rows, 'damaged_qty')),
                'total_under_repair' => (int) array_sum(array_column($rows, 'under_repair_qty')),
                'total_lost' => (int) array_sum(array_column($rows, 'lost_qty')),
            ],
            'columns' => [
                ['key' => 'material_code', 'label' => 'Code'],
                ['key' => 'material_name', 'label' => 'Material'],
                ['key' => 'location_name', 'label' => 'Yard / Location'],
                ['key' => 'available_qty', 'label' => 'Available'],
                ['key' => 'reserved_qty', 'label' => 'Reserved'],
                ['key' => 'out_qty', 'label' => 'Out on Site'],
                ['key' => 'damaged_qty', 'label' => 'Damaged'],
                ['key' => 'under_repair_qty', 'label' => 'Under Repair'],
                ['key' => 'lost_qty', 'label' => 'Lost'],
            ],
            'rows' => $rows,
        ];
    }

    /**
     * Report 5: Owned vs. Supplier-Rented & Supplier Costs.
     *
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function ownedVsSupplier(array $filters): array
    {
        $currency = CompanySetting::current()->currency ?: 'RWF';
        $dateFrom = $filters['date_from'] ?? null;
        $dateTo = $filters['date_to'] ?? null;
        $supplierId = ! empty($filters['supplier_id']) ? (int) $filters['supplier_id'] : null;
        $customerId = ! empty($filters['customer_id']) ? (int) $filters['customer_id'] : null;
        $search = mb_strtolower(trim((string) ($filters['search'] ?? '')));

        $orders = RentalOrder::query()
            ->with([
                'customer:id,name',
                'items.allocations.supplier:id,name',
                'items.allocations.location:id,code,name',
                'items.material:id,code,name',
            ])
            ->where('status', '!=', RentalOrderStatus::Cancelled->value)
            ->when($dateFrom, fn ($q) => $q->whereDate('start_date', '>=', $dateFrom))
            ->when($dateTo, fn ($q) => $q->whereDate('start_date', '<=', $dateTo))
            ->when($customerId, fn ($q) => $q->where('customer_id', $customerId))
            ->when($supplierId, fn ($q) => $q->whereHas('items.allocations', fn ($aq) => $aq->where('supplier_id', $supplierId)))
            ->latest('start_date')
            ->latest('id')
            ->get();

        $rows = [];
        $supplierBreakdown = [];

        foreach ($orders as $order) {
            $ownedQty = 0;
            $supplierQty = 0;
            $supplierCost = 0.0;
            $unreturnedSupplierQty = 0;
            $supplierNames = [];

            foreach ($order->items as $item) {
                foreach ($item->allocations as $alloc) {
                    if ($supplierId && $alloc->source_type === AllocationSourceType::Supplier && (int) $alloc->supplier_id !== $supplierId) {
                        continue;
                    }

                    if ($alloc->source_type === AllocationSourceType::Owned) {
                        if ($supplierId) {
                            continue;
                        }
                        $ownedQty += (int) $alloc->allocated_qty;
                    } else {
                        $qty = (int) $alloc->allocated_qty;
                        $cost = (float) ($alloc->supplier_total_cost ?? 0);
                        $remSup = $alloc->remainingSupplierReturnQty();
                        $supplierQty += $qty;
                        $supplierCost += $cost;
                        $unreturnedSupplierQty += $remSup;
                        if ($alloc->supplier?->name) {
                            $supplierNames[$alloc->supplier->name] = true;
                            $sKey = (int) $alloc->supplier_id;
                            if (! isset($supplierBreakdown[$sKey])) {
                                $supplierBreakdown[$sKey] = [
                                    'supplier_id' => $sKey,
                                    'supplier_name' => $alloc->supplier->name,
                                    'allocations_count' => 0,
                                    'total_units' => 0,
                                    'dispatched_units' => 0,
                                    'returned_to_supplier' => 0,
                                    'remaining_to_return' => 0,
                                    'total_supplier_cost' => 0.0,
                                ];
                            }
                            $supplierBreakdown[$sKey]['allocations_count']++;
                            $supplierBreakdown[$sKey]['total_units'] += $qty;
                            $supplierBreakdown[$sKey]['dispatched_units'] += (int) $alloc->dispatched_qty;
                            $supplierBreakdown[$sKey]['returned_to_supplier'] += (int) $alloc->supplier_returned_qty;
                            $supplierBreakdown[$sKey]['remaining_to_return'] += $remSup;
                            $supplierBreakdown[$sKey]['total_supplier_cost'] += $cost;
                        }
                    }
                }
            }

            if ($search !== '') {
                $hay = mb_strtolower(implode(' ', array_filter([
                    $order->order_number,
                    $order->customer?->name,
                    implode(' ', array_keys($supplierNames)),
                ])));
                if (! str_contains($hay, $search)) {
                    continue;
                }
            }

            $customerRev = round((float) $order->subtotal, 2);
            $supplierCostRounded = round($supplierCost, 2);
            $margin = round($customerRev - $supplierCostRounded, 2);

            $rows[] = [
                'order_id' => $order->id,
                'order_number' => $order->order_number,
                'start_date' => $order->start_date?->format('Y-m-d') ?? '',
                'customer_name' => $order->customer?->name ?? 'Customer',
                'status_label' => $order->status->label(),
                'sourcing_type' => $ownedQty > 0 && $supplierQty > 0
                    ? 'Mixed'
                    : ($supplierQty > 0 ? 'Supplier Only' : 'Owned Only'),
                'owned_qty' => $ownedQty,
                'supplier_qty' => $supplierQty,
                'supplier_names' => implode(', ', array_keys($supplierNames)) ?: '—',
                'unreturned_supplier_qty' => $unreturnedSupplierQty,
                'customer_rental_revenue' => $customerRev,
                'supplier_cost' => $supplierCostRounded,
                'estimated_margin' => $margin,
                'currency' => $order->currency ?: $currency,
            ];
        }

        $totalOwned = (int) array_sum(array_column($rows, 'owned_qty'));
        $totalSupplier = (int) array_sum(array_column($rows, 'supplier_qty'));
        $totalUnits = $totalOwned + $totalSupplier;
        $totalRev = round(array_sum(array_column($rows, 'customer_rental_revenue')), 2);
        $totalCost = round(array_sum(array_column($rows, 'supplier_cost')), 2);

        return [
            'report_key' => 'owned-vs-supplier',
            'title' => 'Owned vs. Supplier-Rented & Supplier Costs',
            'filters' => [
                'date_from' => $dateFrom,
                'date_to' => $dateTo,
                'supplier_id' => $supplierId,
                'customer_id' => $customerId,
                'search' => $search,
            ],
            'summary' => [
                'currency' => $currency,
                'orders_count' => count($rows),
                'total_owned_units' => $totalOwned,
                'total_supplier_units' => $totalSupplier,
                'owned_share_pct' => $totalUnits > 0 ? round(($totalOwned / $totalUnits) * 100, 1) : 0.0,
                'supplier_share_pct' => $totalUnits > 0 ? round(($totalSupplier / $totalUnits) * 100, 1) : 0.0,
                'total_customer_revenue' => $totalRev,
                'total_supplier_cost' => $totalCost,
                'net_estimated_margin' => round($totalRev - $totalCost, 2),
                'supplier_breakdown' => array_values(array_map(static function (array $s): array {
                    $s['total_supplier_cost'] = round($s['total_supplier_cost'], 2);

                    return $s;
                }, $supplierBreakdown)),
            ],
            'columns' => [
                ['key' => 'order_number', 'label' => 'Order #'],
                ['key' => 'customer_name', 'label' => 'Customer'],
                ['key' => 'start_date', 'label' => 'Start Date'],
                ['key' => 'sourcing_type', 'label' => 'Sourcing'],
                ['key' => 'owned_qty', 'label' => 'Owned Units'],
                ['key' => 'supplier_qty', 'label' => 'Supplier Units'],
                ['key' => 'supplier_names', 'label' => 'Suppliers'],
                ['key' => 'customer_rental_revenue', 'label' => 'Rental Revenue'],
                ['key' => 'supplier_cost', 'label' => 'Supplier Cost'],
                ['key' => 'estimated_margin', 'label' => 'Estimated Margin'],
            ],
            'rows' => $rows,
        ];
    }

    /**
     * Report 6: Payment Status & Invoice Ageing (current, 1-30, 31-60, 61-90, 90+ days overdue).
     *
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function invoiceAgeing(array $filters): array
    {
        $currency = CompanySetting::current()->currency ?: 'RWF';
        $today = today();
        $customerId = ! empty($filters['customer_id']) ? (int) $filters['customer_id'] : null;
        $statusFilter = trim((string) ($filters['status'] ?? ''));
        $dateFrom = $filters['date_from'] ?? null;
        $dateTo = $filters['date_to'] ?? null;
        $search = mb_strtolower(trim((string) ($filters['search'] ?? '')));

        $invoices = Invoice::query()
            ->with(['customer:id,name,phone', 'rentalOrder:id,order_number'])
            ->when($customerId, fn ($q) => $q->where('customer_id', $customerId))
            ->when($dateFrom, fn ($q) => $q->whereDate('issue_date', '>=', $dateFrom))
            ->when($dateTo, fn ($q) => $q->whereDate('issue_date', '<=', $dateTo))
            ->orderBy('due_date')
            ->get();

        $buckets = [
            'current' => 0.0,
            'days_1_30' => 0.0,
            'days_31_60' => 0.0,
            'days_61_90' => 0.0,
            'days_90_plus' => 0.0,
        ];

        $rows = [];
        foreach ($invoices as $inv) {
            $isOverdue = $inv->isEffectivelyOverdue();
            $effStatus = $isOverdue ? InvoiceStatus::Overdue->value : $inv->status->value;
            $effLabel = $isOverdue ? 'Overdue' : $inv->status->label();

            if ($statusFilter !== '' && $effStatus !== $statusFilter) {
                continue;
            }

            if ($search !== '') {
                $hay = mb_strtolower(implode(' ', array_filter([
                    $inv->invoice_number,
                    $inv->rentalOrder?->order_number,
                    $inv->customer?->name,
                ])));
                if (! str_contains($hay, $search)) {
                    continue;
                }
            }

            $balance = (float) $inv->balance_due;
            $daysOverdue = 0;
            $bucket = 'settled';
            $bucketLabel = 'Settled';

            if ($balance > 0) {
                $due = $inv->due_date ? Carbon::parse($inv->due_date)->startOfDay() : $today->copy();
                if ($due->isBefore($today)) {
                    $daysOverdue = (int) $due->diffInDays($today);
                    if ($daysOverdue <= 30) {
                        $bucket = '1_30';
                        $bucketLabel = '1–30 Days Overdue';
                        $buckets['days_1_30'] += $balance;
                    } elseif ($daysOverdue <= 60) {
                        $bucket = '31_60';
                        $bucketLabel = '31–60 Days Overdue';
                        $buckets['days_31_60'] += $balance;
                    } elseif ($daysOverdue <= 90) {
                        $bucket = '61_90';
                        $bucketLabel = '61–90 Days Overdue';
                        $buckets['days_61_90'] += $balance;
                    } else {
                        $bucket = '90_plus';
                        $bucketLabel = '90+ Days Overdue';
                        $buckets['days_90_plus'] += $balance;
                    }
                } else {
                    $bucket = 'current';
                    $bucketLabel = 'Current (Not Due)';
                    $buckets['current'] += $balance;
                }
            }

            $rows[] = [
                'invoice_id' => $inv->id,
                'invoice_number' => $inv->invoice_number,
                'order_number' => $inv->rentalOrder?->order_number ?? '',
                'customer_name' => $inv->customer?->name ?? 'Customer',
                'issue_date' => $inv->issue_date?->format('Y-m-d') ?? '',
                'due_date' => $inv->due_date?->format('Y-m-d') ?? '',
                'status' => $effStatus,
                'status_label' => $effLabel,
                'days_overdue' => $daysOverdue,
                'ageing_bucket' => $bucket,
                'ageing_bucket_label' => $bucketLabel,
                'total_amount' => (float) $inv->total_amount,
                'paid_amount' => (float) $inv->paid_amount,
                'balance_due' => $balance,
                'currency' => $inv->currency ?: $currency,
            ];
        }

        foreach ($buckets as $k => $v) {
            $buckets[$k] = round($v, 2);
        }

        return [
            'report_key' => 'invoice-ageing',
            'title' => 'Payment Status & Invoice Ageing',
            'filters' => [
                'customer_id' => $customerId,
                'status' => $statusFilter,
                'date_from' => $dateFrom,
                'date_to' => $dateTo,
                'search' => $search,
            ],
            'summary' => [
                'currency' => $currency,
                'invoices_count' => count($rows),
                'total_billed' => round(array_sum(array_column($rows, 'total_amount')), 2),
                'total_paid' => round(array_sum(array_column($rows, 'paid_amount')), 2),
                'total_balance_due' => round(array_sum(array_column($rows, 'balance_due')), 2),
                'total_overdue_balance' => round($buckets['days_1_30'] + $buckets['days_31_60'] + $buckets['days_61_90'] + $buckets['days_90_plus'], 2),
                'buckets' => $buckets,
            ],
            'columns' => [
                ['key' => 'invoice_number', 'label' => 'Invoice #'],
                ['key' => 'order_number', 'label' => 'Order #'],
                ['key' => 'customer_name', 'label' => 'Customer'],
                ['key' => 'issue_date', 'label' => 'Issue Date'],
                ['key' => 'due_date', 'label' => 'Due Date'],
                ['key' => 'status_label', 'label' => 'Status'],
                ['key' => 'days_overdue', 'label' => 'Days Overdue'],
                ['key' => 'ageing_bucket_label', 'label' => 'Ageing Bucket'],
                ['key' => 'total_amount', 'label' => 'Total'],
                ['key' => 'paid_amount', 'label' => 'Paid'],
                ['key' => 'balance_due', 'label' => 'Balance Due'],
            ],
            'rows' => $rows,
        ];
    }

    /**
     * Report 7: Lost or Damaged Materials by Period & Job.
     *
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function damageAndLoss(array $filters): array
    {
        $currency = CompanySetting::current()->currency ?: 'RWF';
        $dateFrom = $filters['date_from'] ?? null;
        $dateTo = $filters['date_to'] ?? null;
        $customerId = ! empty($filters['customer_id']) ? (int) $filters['customer_id'] : null;
        $materialId = ! empty($filters['material_id']) ? (int) $filters['material_id'] : null;
        $search = mb_strtolower(trim((string) ($filters['search'] ?? '')));

        $items = ReturnInspectionItem::query()
            ->with([
                'inspection:id,rental_order_id,return_number,return_date',
                'inspection.rentalOrder:id,order_number,customer_id,job_site_id,currency',
                'inspection.rentalOrder.customer:id,name',
                'inspection.rentalOrder.jobSite:id,site_name',
                'material:id,code,name,unit,replacement_value',
            ])
            ->where(function ($q) {
                $q->where('damaged_qty', '>', 0)
                    ->orWhere('under_repair_qty', '>', 0)
                    ->orWhere('lost_qty', '>', 0);
            })
            ->when($materialId, fn ($q) => $q->where('material_id', $materialId))
            ->when($customerId, fn ($q) => $q->whereHas('inspection.rentalOrder', fn ($ro) => $ro->where('customer_id', $customerId)))
            ->when($dateFrom, fn ($q) => $q->whereHas('inspection', fn ($ri) => $ri->whereDate('return_date', '>=', $dateFrom)))
            ->when($dateTo, fn ($q) => $q->whereHas('inspection', fn ($ri) => $ri->whereDate('return_date', '<=', $dateTo)))
            ->latest('id')
            ->get();

        $rows = [];
        foreach ($items as $item) {
            $ri = $item->inspection;
            $order = $ri?->rentalOrder;
            $mat = $item->material;

            if (! $ri || ! $order || ! $mat) {
                continue;
            }

            if ($search !== '') {
                $hay = mb_strtolower(implode(' ', array_filter([
                    $ri->return_number,
                    $order->order_number,
                    $order->customer?->name,
                    $order->jobSite?->site_name,
                    $mat->code,
                    $mat->name,
                ])));
                if (! str_contains($hay, $search)) {
                    continue;
                }
            }

            $lostVal = round((int) $item->lost_qty * (float) ($mat->replacement_value ?? 0), 2);
            $repairFee = (float) $item->repair_fee;
            $replacementFee = (float) $item->replacement_fee;

            $rows[] = [
                'id' => $item->id,
                'return_number' => $ri->return_number,
                'return_date' => $ri->return_date?->format('Y-m-d') ?? '',
                'order_number' => $order->order_number,
                'customer_name' => $order->customer?->name ?? 'Customer',
                'job_site_name' => $order->jobSite?->site_name ?? '—',
                'material_code' => $mat->code,
                'material_name' => $mat->name,
                'unit' => $mat->unit,
                'source_type' => $item->source_type->label(),
                'damaged_qty' => (int) $item->damaged_qty,
                'under_repair_qty' => (int) $item->under_repair_qty,
                'lost_qty' => (int) $item->lost_qty,
                'estimated_loss_value' => $lostVal,
                'repair_fee' => $repairFee,
                'replacement_fee' => $replacementFee,
                'total_recovery_charged' => round($repairFee + $replacementFee, 2),
                'currency' => $order->currency ?: $currency,
            ];
        }

        return [
            'report_key' => 'damage-loss',
            'title' => 'Lost or Damaged Materials by Period & Job',
            'filters' => [
                'date_from' => $dateFrom,
                'date_to' => $dateTo,
                'customer_id' => $customerId,
                'material_id' => $materialId,
                'search' => $search,
            ],
            'summary' => [
                'currency' => $currency,
                'incidents_count' => count($rows),
                'total_damaged_qty' => (int) array_sum(array_column($rows, 'damaged_qty')),
                'total_under_repair_qty' => (int) array_sum(array_column($rows, 'under_repair_qty')),
                'total_lost_qty' => (int) array_sum(array_column($rows, 'lost_qty')),
                'total_estimated_loss_value' => round(array_sum(array_column($rows, 'estimated_loss_value')), 2),
                'total_repair_fee' => round(array_sum(array_column($rows, 'repair_fee')), 2),
                'total_replacement_fee' => round(array_sum(array_column($rows, 'replacement_fee')), 2),
                'total_recovery_charged' => round(array_sum(array_column($rows, 'total_recovery_charged')), 2),
            ],
            'columns' => [
                ['key' => 'return_date', 'label' => 'Return Date'],
                ['key' => 'return_number', 'label' => 'Return #'],
                ['key' => 'order_number', 'label' => 'Order #'],
                ['key' => 'customer_name', 'label' => 'Customer'],
                ['key' => 'job_site_name', 'label' => 'Job Site'],
                ['key' => 'material_code', 'label' => 'Code'],
                ['key' => 'material_name', 'label' => 'Material'],
                ['key' => 'damaged_qty', 'label' => 'Damaged'],
                ['key' => 'under_repair_qty', 'label' => 'Under Repair'],
                ['key' => 'lost_qty', 'label' => 'Lost'],
                ['key' => 'repair_fee', 'label' => 'Repair Fee'],
                ['key' => 'replacement_fee', 'label' => 'Replacement Fee'],
                ['key' => 'total_recovery_charged', 'label' => 'Total Recovery'],
            ],
            'rows' => $rows,
        ];
    }

    /**
     * Format report rows into UTF-8 CSV stream contents (Excel-compatible BOM).
     *
     * @param  array<string, mixed>  $report
     */
    public function toCsv(array $report): string
    {
        $handle = fopen('php://temp', 'r+');
        fwrite($handle, "\xEF\xBB\xBF");

        $columns = $report['columns'] ?? [];
        fputcsv($handle, array_column($columns, 'label'));

        foreach ($report['rows'] ?? [] as $row) {
            $line = [];
            foreach ($columns as $col) {
                $val = $row[$col['key']] ?? '';
                if (is_bool($val)) {
                    $val = $val ? 'Yes' : 'No';
                }
                $line[] = $val;
            }
            fputcsv($handle, $line);
        }

        rewind($handle);
        $csv = stream_get_contents($handle) ?: '';
        fclose($handle);

        return $csv;
    }
}
