<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\AllocationSourceType;
use App\Enums\InvoiceStatus;
use App\Enums\RentalOrderStatus;
use App\Http\Controllers\Controller;
use App\Models\Invoice;
use App\Models\Material;
use App\Models\OrderAllocation;
use App\Models\RentalOrder;
use App\Models\ReturnInspection;
use App\Models\StockBalance;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ControlCenterController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $today = today();
        $windowDays = min(max((int) $request->integer('window_days', 7), 1), 60);
        $horizon = $today->copy()->addDays($windowDays);
        $search = mb_strtolower(trim((string) $request->string('search')));

        $matches = static function (?string ...$fields) use ($search): bool {
            if ($search === '') {
                return true;
            }
            foreach ($fields as $field) {
                if ($field !== null && str_contains(mb_strtolower($field), $search)) {
                    return true;
                }
            }

            return false;
        };

        // 1. Active & Draft Orders (pending proformas, packlists, dispatches, returns)
        $openOrders = RentalOrder::query()
            ->with([
                'customer:id,name,phone',
                'jobSite:id,site_name',
                'items.allocations',
                'invoices:id,rental_order_id,invoice_number,status,balance_due',
            ])
            ->whereNotIn('status', [RentalOrderStatus::Cancelled->value, RentalOrderStatus::Closed->value])
            ->latest('id')
            ->get();

        $pendingDocsAndDrafts = [];
        $customerReturnDeadlines = [];
        $ordersNeedingFinalInvoice = [];

        $pendingProformasCount = 0;
        $pendingPacklistsCount = 0;
        $draftOrdersCount = 0;
        $pendingDispatchCount = 0;
        $activeOrdersCount = 0;
        $mixedOrdersCount = 0;
        $overdueCustomerReturnsCount = 0;
        $dueSoonCustomerReturnsCount = 0;

        foreach ($openOrders as $order) {
            $allocQty = (int) $order->items->sum(fn ($item) => $item->allocations->sum('allocated_qty'));
            $dispQty = (int) $order->items->sum(fn ($item) => $item->allocations->sum('dispatched_qty'));
            $retQty = (int) $order->items->sum(fn ($item) => $item->allocations->sum('returned_qty'));
            $remainingDispatch = max(0, $allocQty - $dispQty);
            $remainingReturn = max(0, $dispQty - $retQty);

            if ($order->status === RentalOrderStatus::Draft) {
                $draftOrdersCount++;
            } else {
                $activeOrdersCount++;
            }

            if ($order->is_mixed_source) {
                $mixedOrdersCount++;
            }
            if (! $order->proforma_number) {
                $pendingProformasCount++;
            }
            if ($order->status !== RentalOrderStatus::Draft && ! $order->packlist_number) {
                $pendingPacklistsCount++;
            }
            if (in_array($order->status, [RentalOrderStatus::Confirmed, RentalOrderStatus::Dispatched], true) && $remainingDispatch > 0) {
                $pendingDispatchCount++;
            }

            $flags = [];
            if ($order->status === RentalOrderStatus::Draft) {
                $flags[] = 'Draft Confirmation Needed';
            }
            if (! $order->proforma_number) {
                $flags[] = 'Pending Proforma (PF-)';
            }
            if ($order->status !== RentalOrderStatus::Draft && ! $order->packlist_number) {
                $flags[] = 'Pending Packlist (PK-)';
            }
            if ($remainingDispatch > 0 && $order->status !== RentalOrderStatus::Draft) {
                $flags[] = sprintf('%d Units Left to Dispatch', $remainingDispatch);
            }

            if ($flags !== [] && $matches($order->order_number, $order->proforma_number, $order->packlist_number, $order->customer?->name, $order->jobSite?->site_name)) {
                $pendingDocsAndDrafts[] = [
                    'id' => $order->id,
                    'order_number' => $order->order_number,
                    'customer_name' => $order->customer?->name ?? 'Customer',
                    'customer_phone' => $order->customer?->phone,
                    'job_site_name' => $order->jobSite?->site_name,
                    'status' => $order->status->value,
                    'status_label' => $order->status->label(),
                    'start_date' => $order->start_date?->format('Y-m-d'),
                    'expected_return_date' => $order->expected_return_date?->format('Y-m-d'),
                    'proforma_number' => $order->proforma_number,
                    'packlist_number' => $order->packlist_number,
                    'remaining_to_dispatch_qty' => $remainingDispatch,
                    'total_amount' => (float) $order->total_amount,
                    'currency' => $order->currency,
                    'is_mixed_source' => (bool) $order->is_mixed_source,
                    'flags' => $flags,
                ];
            }

            if (in_array($order->status, [RentalOrderStatus::Dispatched, RentalOrderStatus::PartiallyReturned], true)) {
                $due = Carbon::parse($order->expected_return_date)->startOfDay();
                $daysDelta = (int) $today->diffInDays($due, false);
                $isOverdue = $daysDelta < 0;
                $isDueSoon = ! $isOverdue && $daysDelta <= 2;

                if ($isOverdue) {
                    $overdueCustomerReturnsCount++;
                } elseif ($isDueSoon) {
                    $dueSoonCustomerReturnsCount++;
                }

                if ($due->lessThanOrEqualTo($horizon) && $matches($order->order_number, $order->customer?->name, $order->jobSite?->site_name)) {
                    $customerReturnDeadlines[] = [
                        'id' => $order->id,
                        'order_number' => $order->order_number,
                        'customer_name' => $order->customer?->name ?? 'Customer',
                        'customer_phone' => $order->customer?->phone,
                        'job_site_name' => $order->jobSite?->site_name,
                        'status_label' => $order->status->label(),
                        'expected_return_date' => $due->format('Y-m-d'),
                        'days_delta' => $daysDelta,
                        'urgency' => $isOverdue ? 'overdue' : ($isDueSoon ? 'due_soon' : 'upcoming'),
                        'remaining_to_return_qty' => $remainingReturn,
                        'dispatched_total_qty' => $dispQty,
                    ];
                }
            }

            if ($order->invoices->isEmpty() && in_array($order->status, [RentalOrderStatus::Dispatched, RentalOrderStatus::PartiallyReturned, RentalOrderStatus::Returned], true)) {
                if ($matches($order->order_number, $order->customer?->name)) {
                    $ordersNeedingFinalInvoice[] = [
                        'id' => $order->id,
                        'order_number' => $order->order_number,
                        'customer_name' => $order->customer?->name ?? 'Customer',
                        'status' => $order->status->value,
                        'status_label' => $order->status->label(),
                        'expected_return_date' => $order->expected_return_date?->format('Y-m-d'),
                        'total_amount' => (float) $order->total_amount,
                        'currency' => $order->currency,
                    ];
                }
            }
        }

        usort($customerReturnDeadlines, fn (array $a, array $b) => $a['days_delta'] <=> $b['days_delta']);

        // 2. Supplier Return Deadlines
        $supplierAllocs = OrderAllocation::query()
            ->with([
                'supplier:id,name,phone',
                'orderItem.material:id,code,name,unit',
                'orderItem.rentalOrder.customer:id,name',
            ])
            ->where('source_type', AllocationSourceType::Supplier->value)
            ->where('supplier_status', '!=', 'closed')
            ->whereColumn('dispatched_qty', '>', 'supplier_returned_qty')
            ->get();

        $supplierReturnDeadlines = [];
        $overdueSupplierReturnsCount = 0;
        $dueSoonSupplierReturnsCount = 0;

        foreach ($supplierAllocs as $alloc) {
            $order = $alloc->orderItem?->rentalOrder;
            if (! $order || $order->status === RentalOrderStatus::Cancelled) {
                continue;
            }

            $remaining = $alloc->remainingSupplierReturnQty();
            if ($remaining <= 0) {
                continue;
            }

            $dueStr = $alloc->supplier_return_due_date?->format('Y-m-d');
            $daysDelta = $dueStr ? (int) $today->diffInDays(Carbon::parse($dueStr)->startOfDay(), false) : 999;
            $isOverdue = $dueStr !== null && $daysDelta < 0;
            $isDueSoon = $dueStr !== null && ! $isOverdue && $daysDelta <= 2;

            if ($isOverdue) {
                $overdueSupplierReturnsCount++;
            } elseif ($isDueSoon) {
                $dueSoonSupplierReturnsCount++;
            }

            $mat = $alloc->orderItem?->material;

            if (($dueStr === null || Carbon::parse($dueStr)->lessThanOrEqualTo($horizon)) && $matches($order->order_number, $alloc->supplier?->name, $mat?->name, $mat?->code)) {
                $supplierReturnDeadlines[] = [
                    'allocation_id' => $alloc->id,
                    'order_id' => $order->id,
                    'order_number' => $order->order_number,
                    'customer_name' => $order->customer?->name ?? 'Customer',
                    'supplier_name' => $alloc->supplier?->name ?? 'Supplier',
                    'supplier_phone' => $alloc->supplier?->phone,
                    'material_name' => $mat?->name ?? 'Material',
                    'material_code' => $mat?->code ?? '',
                    'unit' => $mat?->unit ?? 'Unit',
                    'remaining_supplier_return_qty' => $remaining,
                    'delivery_mode_label' => $alloc->delivery_mode?->label() ?? 'Via NEXUS',
                    'supplier_return_due_date' => $dueStr,
                    'days_delta' => $daysDelta,
                    'urgency' => $isOverdue ? 'overdue' : ($isDueSoon ? 'due_soon' : 'upcoming'),
                    'supplier_total_cost' => (float) ($alloc->supplier_total_cost ?? 0),
                ];
            }
        }

        usort($supplierReturnDeadlines, fn (array $a, array $b) => $a['days_delta'] <=> $b['days_delta']);

        // 3. Outstanding & Overdue Invoices
        $unpaidInvoices = Invoice::query()
            ->with(['customer:id,name,phone', 'rentalOrder:id,order_number'])
            ->where('balance_due', '>', 0)
            ->where('status', '!=', InvoiceStatus::Paid->value)
            ->orderBy('due_date')
            ->get();

        $receivablesList = [];
        $overdueInvoicesCount = 0;
        $overdueBalance = 0.0;
        $outstandingBalance = 0.0;

        foreach ($unpaidInvoices as $inv) {
            $isOverdue = $inv->isEffectivelyOverdue();
            $bal = (float) $inv->balance_due;
            $outstandingBalance += $bal;
            if ($isOverdue) {
                $overdueInvoicesCount++;
                $overdueBalance += $bal;
            }

            if ($matches($inv->invoice_number, $inv->rentalOrder?->order_number, $inv->customer?->name)) {
                $receivablesList[] = [
                    'id' => $inv->id,
                    'rental_order_id' => $inv->rental_order_id,
                    'invoice_number' => $inv->invoice_number,
                    'order_number' => $inv->rentalOrder?->order_number ?? '',
                    'customer_name' => $inv->customer?->name ?? 'Customer',
                    'customer_phone' => $inv->customer?->phone,
                    'due_date' => $inv->due_date?->format('Y-m-d'),
                    'status' => $isOverdue ? 'overdue' : $inv->status->value,
                    'status_label' => $isOverdue ? 'Overdue' : $inv->status->label(),
                    'total_amount' => (float) $inv->total_amount,
                    'paid_amount' => (float) $inv->paid_amount,
                    'balance_due' => $bal,
                    'currency' => $inv->currency,
                ];
            }
        }

        // 4. Low Stock & Damage/Loss Exceptions
        $lowStockMaterials = [];
        $allMaterials = Material::query()
            ->where('is_active', true)
            ->withSum('stockBalances as available_total', 'available_qty')
            ->withSum('stockBalances as damaged_total', 'damaged_qty')
            ->withSum('stockBalances as repair_total', 'under_repair_qty')
            ->withSum('stockBalances as lost_total', 'lost_qty')
            ->get();

        $lowStockCount = 0;
        foreach ($allMaterials as $mat) {
            $avail = (int) ($mat->available_total ?? 0);
            $dmg = (int) ($mat->damaged_total ?? 0);
            $rep = (int) ($mat->repair_total ?? 0);
            $lost = (int) ($mat->lost_total ?? 0);

            if ($avail <= $mat->low_stock_threshold) {
                $lowStockCount++;
            }

            if (($avail <= $mat->low_stock_threshold || $dmg > 0 || $rep > 0 || $lost > 0) && $matches($mat->code, $mat->name, $mat->category)) {
                $lowStockMaterials[] = [
                    'material_id' => $mat->id,
                    'code' => $mat->code,
                    'name' => $mat->name,
                    'unit' => $mat->unit,
                    'available_qty' => $avail,
                    'low_stock_threshold' => (int) $mat->low_stock_threshold,
                    'damaged_qty' => $dmg,
                    'under_repair_qty' => $rep,
                    'lost_qty' => $lost,
                    'is_low_stock' => $avail <= $mat->low_stock_threshold,
                ];
            }
        }

        $recentDamageInspections = ReturnInspection::query()
            ->with(['rentalOrder.customer:id,name', 'items.material:id,code,name'])
            ->whereHas('items', function ($q) {
                $q->where('damaged_qty', '>', 0)
                    ->orWhere('under_repair_qty', '>', 0)
                    ->orWhere('lost_qty', '>', 0);
            })
            ->latest('id')
            ->limit(20)
            ->get()
            ->filter(fn (ReturnInspection $ri) => $matches($ri->return_number, $ri->rentalOrder?->order_number, $ri->rentalOrder?->customer?->name))
            ->map(fn (ReturnInspection $ri) => [
                'id' => $ri->id,
                'rental_order_id' => $ri->rental_order_id,
                'return_number' => $ri->return_number,
                'return_date' => $ri->return_date?->format('Y-m-d'),
                'order_number' => $ri->rentalOrder?->order_number ?? '',
                'customer_name' => $ri->rentalOrder?->customer?->name ?? '',
                'damaged_qty' => (int) $ri->items->sum('damaged_qty'),
                'under_repair_qty' => (int) $ri->items->sum('under_repair_qty'),
                'lost_qty' => (int) $ri->items->sum('lost_qty'),
                'total_repair_fee' => (float) $ri->total_repair_fee,
                'total_replacement_fee' => (float) $ri->total_replacement_fee,
            ])
            ->values()
            ->all();

        return response()->json([
            'window_days' => $windowDays,
            'generated_at' => now()->toISOString(),
            'summary' => [
                'available_units' => (int) StockBalance::query()->sum('available_qty'),
                'out_units' => (int) StockBalance::query()->sum('out_qty'),
                'low_stock_count' => $lowStockCount,
                'damaged_repair_units' => (int) StockBalance::query()->sum('damaged_qty')
                    + (int) StockBalance::query()->sum('under_repair_qty'),
                'lost_units' => (int) StockBalance::query()->sum('lost_qty'),
                'active_orders_count' => $activeOrdersCount,
                'mixed_orders_count' => $mixedOrdersCount,
                'draft_orders_count' => $draftOrdersCount,
                'pending_proformas_count' => $pendingProformasCount,
                'pending_packlists_count' => $pendingPacklistsCount,
                'pending_dispatch_count' => $pendingDispatchCount,
                'overdue_customer_returns_count' => $overdueCustomerReturnsCount,
                'due_soon_customer_returns_count' => $dueSoonCustomerReturnsCount,
                'overdue_supplier_returns_count' => $overdueSupplierReturnsCount,
                'due_soon_supplier_returns_count' => $dueSoonSupplierReturnsCount,
                'unpaid_or_partial_invoices_count' => $unpaidInvoices->count(),
                'overdue_invoices_count' => $overdueInvoicesCount,
                'outstanding_balance' => round($outstandingBalance, 2),
                'overdue_balance' => round($overdueBalance, 2),
                'orders_needing_final_invoice_count' => count($ordersNeedingFinalInvoice),
                'damage_loss_inspections_count' => count($recentDamageInspections),
            ],
            'worklists' => [
                'pending_documents_and_drafts' => $pendingDocsAndDrafts,
                'customer_return_deadlines' => $customerReturnDeadlines,
                'supplier_return_deadlines' => $supplierReturnDeadlines,
                'receivables_and_invoices' => $receivablesList,
                'orders_needing_final_invoice' => $ordersNeedingFinalInvoice,
                'stock_and_damage_exceptions' => $lowStockMaterials,
                'damage_loss_inspections' => $recentDamageInspections,
            ],
        ]);
    }
}
