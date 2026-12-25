<?php

namespace App\Http\Controllers\Api\V1;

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
use App\Models\RatePlan;
use App\Models\RentalOrder;
use App\Models\ReturnInspection;
use App\Models\StockBalance;
use App\Models\Supplier;
use App\Models\SystemNotification;
use App\Models\User;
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
            'company_settings' => CompanySetting::current(),
            'recent_activity' => $recentActivity,
        ]);
    }
}
