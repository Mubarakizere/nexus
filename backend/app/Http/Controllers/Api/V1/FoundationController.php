<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\AllocationSourceType;
use App\Enums\InvoiceStatus;
use App\Enums\RentalOrderStatus;
use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Http\Resources\AuditLogResource;
use App\Models\AuditLog;
use App\Models\CompanySetting;
use App\Models\Customer;
use App\Models\Dispatch;
use App\Models\Invoice;
use App\Models\JobSite;
use App\Models\Location;
use App\Models\Material;
use App\Models\OrderAllocation;
use App\Models\Payment;
use App\Models\RatePlan;
use App\Models\RentalOrder;
use App\Models\RentalOrderItem;
use App\Models\ReturnInspection;
use App\Models\StockBalance;
use App\Models\Supplier;
use App\Models\SystemNotification;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class FoundationController extends Controller
{
    public function health(): JsonResponse
    {
        return response()->json([
            'status' => 'ok',
            'service' => 'nexus-api',
            'version' => 'v1',
            'timestamp' => now()->toISOString(),
        ]);
    }

    public function roles(): JsonResponse
    {
        return response()->json([
            'roles' => UserRole::options(),
        ]);
    }

    public function overview(Request $request): JsonResponse
    {
        $roleCounts = User::query()
            ->selectRaw('role, COUNT(*) as total')
            ->groupBy('role')
            ->pluck('total', 'role');

        $recentActivity = $request->user()->hasPermission('view_audit_logs')
            ? AuditLogResource::collection(
                AuditLog::query()->with('user:id,name,email,role')->latest('id')->limit(6)->get()
            )->resolve($request)
            : [];

        $lowStockMaterialsCount = Material::query()
            ->where('is_active', true)
            ->withSum('stockBalances as available_total', 'available_qty')
            ->get()
            ->filter(fn (Material $m) => (int) ($m->available_total ?? 0) <= $m->low_stock_threshold)
            ->count();

        return response()->json([
            'stats' => [
                'total_users' => User::query()->count(),
                'active_users' => User::query()->where('is_active', true)->count(),
                'audit_events_count' => AuditLog::query()->count(),
                'role_breakdown' => $roleCounts,
                'materials_count' => Material::query()->count(),
                'active_materials_count' => Material::query()->where('is_active', true)->count(),
                'total_available_units' => (int) StockBalance::query()->sum('available_qty'),
                'total_out_units' => (int) StockBalance::query()->sum('out_qty'),
                'total_damaged_units' => (int) StockBalance::query()->sum('damaged_qty')
                    + (int) StockBalance::query()->sum('under_repair_qty'),
                'total_lost_units' => (int) StockBalance::query()->sum('lost_qty'),
                'low_stock_materials_count' => $lowStockMaterialsCount,
                'suppliers_count' => Supplier::query()->where('is_active', true)->count(),
                'locations_count' => Location::query()->where('is_active', true)->count(),
                'customers_count' => Customer::query()->where('is_active', true)->count(),
                'job_sites_count' => JobSite::query()->where('is_active', true)->count(),
                'rate_plans_count' => RatePlan::query()->where('is_active', true)->count(),
                'rental_orders_count' => RentalOrder::query()->count(),
                'active_orders_count' => RentalOrder::query()
                    ->whereIn('status', [
                        RentalOrderStatus::Confirmed->value,
                        RentalOrderStatus::Dispatched->value,
                        RentalOrderStatus::PartiallyReturned->value,
                    ])
                    ->count(),
                'mixed_orders_count' => RentalOrder::query()
                    ->where('is_mixed_source', true)
                    ->whereNotIn('status', [RentalOrderStatus::Cancelled->value, RentalOrderStatus::Closed->value])
                    ->count(),
                'dispatches_count' => Dispatch::query()->count(),
                'return_inspections_count' => ReturnInspection::query()->count(),
                'pending_returns_count' => RentalOrder::query()
                    ->whereIn('status', [
                        RentalOrderStatus::Dispatched->value,
                        RentalOrderStatus::PartiallyReturned->value,
                    ])
                    ->count(),
                'overdue_returns_count' => RentalOrder::query()
                    ->whereIn('status', [
                        RentalOrderStatus::Dispatched->value,
                        RentalOrderStatus::PartiallyReturned->value,
                    ])
                    ->whereDate('expected_return_date', '<', today()->format('Y-m-d'))
                    ->count(),
                'invoices_count' => Invoice::query()->count(),
                'unpaid_invoices_count' => Invoice::query()
                    ->where('balance_due', '>', 0)
                    ->where('status', '!=', InvoiceStatus::Paid->value)
                    ->count(),
                'overdue_invoices_count' => Invoice::query()
                    ->where('balance_due', '>', 0)
                    ->where(function ($q) {
                        $todayStr = today()->format('Y-m-d');
                        $q->where('status', InvoiceStatus::Overdue->value)
                            ->orWhereDate('due_date', '<', $todayStr);
                    })
                    ->count(),
                'unread_notifications_count' => SystemNotification::query()
                    ->where('user_id', $request->user()->id)
                    ->whereNull('read_at')
                    ->count(),
                'outstanding_balance' => round((float) Invoice::query()->sum('balance_due'), 2),
                'collected_revenue' => round((float) Invoice::query()->sum('paid_amount'), 2),
            ],
            'analytics' => $this->buildAnalytics($request),
            'company_settings' => CompanySetting::current(),
            'recent_activity' => $recentActivity,
        ]);
    }

    /**
     * @return array<string, mixed>
     */
    private function buildAnalytics(Request $request): array
    {
        $user = $request->user();
        $canSeeFinance = $user->hasPermission('manage_invoices');
        $today = today();

        // 1. 6-month trend (revenue/collections for finance+admin/manager, orders/dispatch/returns for all)
        $startMonth = $today->copy()->startOfMonth()->subMonths(5);
        $startStr = $startMonth->format('Y-m-d');
        $months = [];

        for ($i = 0; $i < 6; $i++) {
            $m = $startMonth->copy()->addMonths($i);
            $key = $m->format('Y-m');
            $months[$key] = [
                'month' => $key,
                'label' => $m->format('M Y'),
                'short_label' => $m->format('M'),
                'orders_count' => 0,
                'dispatches_count' => 0,
                'returns_count' => 0,
                'billed' => $canSeeFinance ? 0.0 : null,
                'collected' => $canSeeFinance ? 0.0 : null,
            ];
        }

        $recentOrders = RentalOrder::query()
            ->where('status', '!=', RentalOrderStatus::Cancelled->value)
            ->whereDate('start_date', '>=', $startStr)
            ->get(['id', 'start_date']);

        foreach ($recentOrders as $order) {
            $key = $order->start_date?->format('Y-m');
            if ($key && isset($months[$key])) {
                $months[$key]['orders_count']++;
            }
        }

        $recentDispatches = Dispatch::query()
            ->whereDate('dispatch_date', '>=', $startStr)
            ->get(['id', 'dispatch_date']);

        foreach ($recentDispatches as $disp) {
            $key = $disp->dispatch_date?->format('Y-m');
            if ($key && isset($months[$key])) {
                $months[$key]['dispatches_count']++;
            }
        }

        $recentReturns = ReturnInspection::query()
            ->whereDate('return_date', '>=', $startStr)
            ->get(['id', 'return_date']);

        foreach ($recentReturns as $ret) {
            $key = $ret->return_date?->format('Y-m');
            if ($key && isset($months[$key])) {
                $months[$key]['returns_count']++;
            }
        }

        if ($canSeeFinance) {
            $recentInvoices = Invoice::query()
                ->whereDate('issue_date', '>=', $startStr)
                ->get(['id', 'issue_date', 'total_amount']);

            foreach ($recentInvoices as $inv) {
                $key = $inv->issue_date?->format('Y-m');
                if ($key && isset($months[$key])) {
                    $months[$key]['billed'] = round(((float) $months[$key]['billed']) + (float) $inv->total_amount, 2);
                }
            }

            $recentPayments = Payment::query()
                ->whereDate('payment_date', '>=', $startStr)
                ->get(['id', 'payment_date', 'amount']);

            foreach ($recentPayments as $pay) {
                $key = $pay->payment_date?->format('Y-m');
                if ($key && isset($months[$key])) {
                    $months[$key]['collected'] = round(((float) $months[$key]['collected']) + (float) $pay->amount, 2);
                }
            }
        }

        // 2. Yard stock health breakdown
        $availUnits = (int) StockBalance::query()->sum('available_qty');
        $outUnits = (int) StockBalance::query()->sum('out_qty');
        $dmgRepairUnits = (int) StockBalance::query()->sum('damaged_qty')
            + (int) StockBalance::query()->sum('under_repair_qty');
        $lostUnits = (int) StockBalance::query()->sum('lost_qty');

        // 3. Active sourcing mix (owned vs supplier)
        $activeAllocations = OrderAllocation::query()
            ->whereHas('orderItem.rentalOrder', fn ($q) => $q->whereNotIn('status', [
                RentalOrderStatus::Cancelled->value,
                RentalOrderStatus::Closed->value,
            ]))
            ->get(['source_type', 'allocated_qty']);

        $ownedUnits = (int) $activeAllocations->where('source_type', AllocationSourceType::Owned)->sum('allocated_qty');
        $supplierUnits = (int) $activeAllocations->where('source_type', AllocationSourceType::Supplier)->sum('allocated_qty');
        $sourcingTotal = $ownedUnits + $supplierUnits;

        // 4. Invoice ageing summary (only for manage_invoices roles)
        $ageing = null;
        if ($canSeeFinance) {
            $openInvoices = Invoice::query()
                ->where('balance_due', '>', 0)
                ->where('status', '!=', InvoiceStatus::Paid->value)
                ->get(['due_date', 'balance_due']);

            $buckets = [
                'current' => 0.0,
                'days_1_30' => 0.0,
                'days_31_60' => 0.0,
                'days_61_plus' => 0.0,
            ];

            foreach ($openInvoices as $inv) {
                $bal = (float) $inv->balance_due;
                $due = $inv->due_date ? Carbon::parse($inv->due_date)->startOfDay() : $today->copy();
                if (! $due->isBefore($today)) {
                    $buckets['current'] += $bal;
                } else {
                    $days = (int) $due->diffInDays($today);
                    if ($days <= 30) {
                        $buckets['days_1_30'] += $bal;
                    } elseif ($days <= 60) {
                        $buckets['days_31_60'] += $bal;
                    } else {
                        $buckets['days_61_plus'] += $bal;
                    }
                }
            }

            $ageing = [
                'current' => round($buckets['current'], 2),
                'days_1_30' => round($buckets['days_1_30'], 2),
                'days_31_60' => round($buckets['days_31_60'], 2),
                'days_61_plus' => round($buckets['days_61_plus'], 2),
                'total_due' => round(array_sum($buckets), 2),
            ];
        }

        // 5. Order pipeline counts by status
        $pipelineRaw = RentalOrder::query()
            ->selectRaw('status, COUNT(*) as total')
            ->groupBy('status')
            ->pluck('total', 'status');

        $pipeline = [];
        foreach (RentalOrderStatus::cases() as $st) {
            if ($st === RentalOrderStatus::Cancelled) {
                continue;
            }
            $pipeline[] = [
                'status' => $st->value,
                'label' => $st->label(),
                'count' => (int) ($pipelineRaw[$st->value] ?? 0),
            ];
        }

        // 6. Top 5 demanded materials across active/completed orders
        $topItems = RentalOrderItem::query()
            ->with('material:id,code,name,unit')
            ->whereHas('rentalOrder', fn ($q) => $q->where('status', '!=', RentalOrderStatus::Cancelled->value))
            ->get(['material_id', 'requested_qty', 'rental_order_id']);

        $byMaterial = [];
        foreach ($topItems as $item) {
            $mat = $item->material;
            if (! $mat) {
                continue;
            }
            $mId = $mat->id;
            if (! isset($byMaterial[$mId])) {
                $byMaterial[$mId] = [
                    'material_id' => $mId,
                    'code' => $mat->code,
                    'name' => $mat->name,
                    'unit' => $mat->unit,
                    'total_qty' => 0,
                    'order_ids' => [],
                ];
            }
            $byMaterial[$mId]['total_qty'] += (int) $item->requested_qty;
            $byMaterial[$mId]['order_ids'][$item->rental_order_id] = true;
        }

        usort($byMaterial, fn (array $a, array $b) => $b['total_qty'] <=> $a['total_qty']);
        $topMaterials = array_map(static fn (array $m) => [
            'material_id' => $m['material_id'],
            'code' => $m['code'],
            'name' => $m['name'],
            'unit' => $m['unit'],
            'total_qty' => $m['total_qty'],
            'orders_count' => count($m['order_ids']),
        ], array_slice($byMaterial, 0, 5));

        // 7. Due/overdue customer returns preview
        $dueReturnsPreview = RentalOrder::query()
            ->with('customer:id,name')
            ->whereIn('status', [
                RentalOrderStatus::Dispatched->value,
                RentalOrderStatus::PartiallyReturned->value,
            ])
            ->orderBy('expected_return_date')
            ->limit(5)
            ->get(['id', 'order_number', 'customer_id', 'expected_return_date'])
            ->map(function (RentalOrder $order) use ($today) {
                $due = Carbon::parse($order->expected_return_date)->startOfDay();
                $delta = (int) $today->diffInDays($due, false);

                return [
                    'id' => $order->id,
                    'order_number' => $order->order_number,
                    'customer_name' => $order->customer?->name ?? 'Customer',
                    'expected_return_date' => $due->format('Y-m-d'),
                    'days_delta' => $delta,
                    'is_overdue' => $delta < 0,
                ];
            })
            ->values()
            ->all();

        // 8. Alerts preview for signed-in user
        $alertsPreview = SystemNotification::query()
            ->where('user_id', $user->id)
            ->orderByRaw('CASE WHEN read_at IS NULL THEN 0 ELSE 1 END')
            ->latest('id')
            ->limit(5)
            ->get()
            ->map(fn (SystemNotification $n) => [
                'id' => $n->id,
                'category_label' => $n->category->label(),
                'severity' => $n->severity->value,
                'title' => $n->title,
                'action_href' => $n->action_href,
                'is_read' => $n->read_at !== null,
            ])
            ->values()
            ->all();

        return [
            'can_see_finance' => $canSeeFinance,
            'revenue_trend' => array_values($months),
            'stock_health' => [
                'available' => $availUnits,
                'out' => $outUnits,
                'damaged_repair' => $dmgRepairUnits,
                'lost' => $lostUnits,
                'total' => $availUnits + $outUnits + $dmgRepairUnits + $lostUnits,
            ],
            'sourcing_mix' => [
                'owned_units' => $ownedUnits,
                'supplier_units' => $supplierUnits,
                'total_units' => $sourcingTotal,
                'owned_pct' => $sourcingTotal > 0 ? round(($ownedUnits / $sourcingTotal) * 100, 1) : 0.0,
                'supplier_pct' => $sourcingTotal > 0 ? round(($supplierUnits / $sourcingTotal) * 100, 1) : 0.0,
            ],
            'invoice_ageing' => $ageing,
            'order_pipeline' => $pipeline,
            'top_materials' => $topMaterials,
            'due_returns_preview' => $dueReturnsPreview,
            'alerts_preview' => $alertsPreview,
        ];
    }
}
