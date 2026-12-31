<?php

namespace App\Services;

use App\Enums\AllocationSourceType;
use App\Enums\InvoiceStatus;
use App\Enums\NotificationCategory;
use App\Enums\NotificationSeverity;
use App\Enums\RentalOrderStatus;
use App\Enums\UserRole;
use App\Models\Invoice;
use App\Models\Material;
use App\Models\OrderAllocation;
use App\Models\RentalOrder;
use App\Models\ReturnInspection;
use App\Models\SystemNotification;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Support\Collection;

class NotificationService
{
    /**
     * Scan operational records and dispatch deduplicated in-app alerts to matching staff roles.
     *
     * @return array<string, int>
     */
    public function scanAndDispatch(): array
    {
        $today = today();
        $returnHorizon = $today->copy()->addDays(2);
        $invoiceHorizon = $today->copy()->addDays(3);

        $usersByRole = $this->activeUsersByRole();
        $created = [
            'total' => 0,
            'customer_return' => 0,
            'supplier_return' => 0,
            'invoice_due' => 0,
            'low_stock' => 0,
            'damage_loss' => 0,
            'supplier_payable' => 0,
        ];

        // 1. Upcoming & overdue customer returns (48h lookahead + past expected_return_date)
        $ordersDue = RentalOrder::query()
            ->with(['customer:id,name,phone', 'jobSite:id,site_name'])
            ->whereIn('status', [
                RentalOrderStatus::Dispatched->value,
                RentalOrderStatus::PartiallyReturned->value,
            ])
            ->whereDate('expected_return_date', '<=', $returnHorizon->format('Y-m-d'))
            ->get();

        foreach ($ordersDue as $order) {
            $due = Carbon::parse($order->expected_return_date)->startOfDay();
            $isOverdue = $due->isBefore($today);
            $daysDelta = (int) $today->diffInDays($due, false);
            $severity = $isOverdue ? NotificationSeverity::Critical : NotificationSeverity::Warning;
            $stateTag = $isOverdue ? 'overdue' : 'due_soon';

            $title = $isOverdue
                ? sprintf('Overdue Customer Return: %s', $order->order_number)
                : sprintf('Customer Return Due Soon: %s', $order->order_number);

            $whenText = $daysDelta < 0
                ? sprintf('%d day(s) overdue (due %s)', abs($daysDelta), $due->format('Y-m-d'))
                : ($daysDelta === 0
                    ? sprintf('due today (%s)', $due->format('Y-m-d'))
                    : sprintf('due in %d day(s) (%s)', $daysDelta, $due->format('Y-m-d')));

            $message = sprintf(
                '%s%s return is %s.',
                $order->customer?->name ?? 'Customer',
                $order->jobSite ? ' · '.$order->jobSite->site_name : '',
                $whenText,
            );

            $count = $this->fanOutToRoles(
                usersByRole: $usersByRole,
                roles: [UserRole::Admin, UserRole::Manager, UserRole::Store, UserRole::Sales],
                category: NotificationCategory::CustomerReturn,
                severity: $severity,
                title: $title,
                message: $message,
                entityType: 'rental_order',
                entityId: $order->id,
                actionHref: '/returns',
                dedupeKey: sprintf('customer_return:order:%d:%s', $order->id, $stateTag),
                metadata: [
                    'order_number' => $order->order_number,
                    'customer_name' => $order->customer?->name,
                    'due_date' => $due->format('Y-m-d'),
                    'days_delta' => $daysDelta,
                ],
            );

            $created['customer_return'] += $count;
            $created['total'] += $count;
        }

        // 2. Upcoming & overdue supplier return deadlines
        $supplierAllocs = OrderAllocation::query()
            ->with([
                'supplier:id,name,phone',
                'orderItem.material:id,code,name,unit',
                'orderItem.rentalOrder:id,order_number,status',
            ])
            ->where('source_type', AllocationSourceType::Supplier->value)
            ->where('supplier_status', '!=', 'closed')
            ->whereColumn('dispatched_qty', '>', 'supplier_returned_qty')
            ->whereNotNull('supplier_return_due_date')
            ->whereDate('supplier_return_due_date', '<=', $returnHorizon->format('Y-m-d'))
            ->get();

        foreach ($supplierAllocs as $alloc) {
            $order = $alloc->orderItem?->rentalOrder;
            if (! $order || $order->status === RentalOrderStatus::Cancelled) {
                continue;
            }

            $due = Carbon::parse($alloc->supplier_return_due_date)->startOfDay();
            $isOverdue = $due->isBefore($today);
            $daysDelta = (int) $today->diffInDays($due, false);
            $severity = $isOverdue ? NotificationSeverity::Critical : NotificationSeverity::Warning;
            $stateTag = $isOverdue ? 'overdue' : 'due_soon';

            $remaining = $alloc->remainingSupplierReturnQty();
            $mat = $alloc->orderItem?->material;

            $title = $isOverdue
                ? sprintf('Overdue Supplier Return: %s (%s)', $alloc->supplier?->name ?? 'Supplier', $order->order_number)
                : sprintf('Supplier Return Due Soon: %s (%s)', $alloc->supplier?->name ?? 'Supplier', $order->order_number);

            $message = sprintf(
                '%d %s of %s %s due back to %s (%s).',
                $remaining,
                $mat?->unit ?? 'units',
                $mat?->name ?? 'material',
                $daysDelta < 0 ? sprintf('%d day(s) overdue', abs($daysDelta)) : ($daysDelta === 0 ? 'today' : sprintf('in %d day(s)', $daysDelta)),
                $alloc->supplier?->name ?? 'supplier',
                $due->format('Y-m-d'),
            );

            $count = $this->fanOutToRoles(
                usersByRole: $usersByRole,
                roles: [UserRole::Admin, UserRole::Manager, UserRole::Store],
                category: NotificationCategory::SupplierReturn,
                severity: $severity,
                title: $title,
                message: $message,
                entityType: 'order_allocation',
                entityId: $alloc->id,
                actionHref: '/returns',
                dedupeKey: sprintf('supplier_return:alloc:%d:%s', $alloc->id, $stateTag),
                metadata: [
                    'order_number' => $order->order_number,
                    'supplier_name' => $alloc->supplier?->name,
                    'material_name' => $mat?->name,
                    'remaining_qty' => $remaining,
                    'due_date' => $due->format('Y-m-d'),
                ],
            );

            $created['supplier_return'] += $count;
            $created['total'] += $count;
        }

        // 3. Upcoming & overdue invoice payment due dates
        $dueInvoices = Invoice::query()
            ->with(['customer:id,name', 'rentalOrder:id,order_number'])
            ->where('balance_due', '>', 0)
            ->where('status', '!=', InvoiceStatus::Paid->value)
            ->whereNotNull('due_date')
            ->whereDate('due_date', '<=', $invoiceHorizon->format('Y-m-d'))
            ->get();

        foreach ($dueInvoices as $invoice) {
            $due = Carbon::parse($invoice->due_date)->startOfDay();
            $isOverdue = $due->isBefore($today) || $invoice->status === InvoiceStatus::Overdue;
            $daysDelta = (int) $today->diffInDays($due, false);
            $severity = $isOverdue ? NotificationSeverity::Critical : NotificationSeverity::Warning;
            $stateTag = $isOverdue ? 'overdue' : 'due_soon';

            $title = $isOverdue
                ? sprintf('Overdue Invoice %s (%s)', $invoice->invoice_number, $invoice->customer?->name ?? '')
                : sprintf('Invoice Payment Due Soon %s', $invoice->invoice_number);

            $message = sprintf(
                'Balance %s %s for %s (%s) — %s.',
                number_format((float) $invoice->balance_due),
                $invoice->currency,
                $invoice->customer?->name ?? 'Customer',
                $invoice->rentalOrder?->order_number ?? '',
                $daysDelta < 0
                    ? sprintf('%d day(s) overdue since %s', abs($daysDelta), $due->format('Y-m-d'))
                    : ($daysDelta === 0
                        ? 'due today'
                        : sprintf('due on %s', $due->format('Y-m-d'))),
            );

            $count = $this->fanOutToRoles(
                usersByRole: $usersByRole,
                roles: [UserRole::Admin, UserRole::Manager, UserRole::Finance],
                category: NotificationCategory::InvoiceDue,
                severity: $severity,
                title: $title,
                message: $message,
                entityType: 'invoice',
                entityId: $invoice->id,
                actionHref: '/invoices',
                dedupeKey: sprintf('invoice_due:inv:%d:%s', $invoice->id, $stateTag),
                metadata: [
                    'invoice_number' => $invoice->invoice_number,
                    'order_number' => $invoice->rentalOrder?->order_number,
                    'balance_due' => (float) $invoice->balance_due,
                    'due_date' => $due->format('Y-m-d'),
                ],
            );

            $created['invoice_due'] += $count;
            $created['total'] += $count;
        }

        // 4. Low owned stock alerts
        $materials = Material::query()
            ->where('is_active', true)
            ->withSum('stockBalances as available_total', 'available_qty')
            ->get();

        foreach ($materials as $material) {
            $avail = (int) ($material->available_total ?? 0);
            if ($avail > $material->low_stock_threshold) {
                continue;
            }

            $isOut = $avail <= 0;
            $severity = $isOut ? NotificationSeverity::Critical : NotificationSeverity::Warning;
            $stateTag = $isOut ? 'out' : 'low';

            $title = $isOut
                ? sprintf('Out of Stock: %s (%s)', $material->name, $material->code)
                : sprintf('Low Owned Stock: %s (%s)', $material->name, $material->code);

            $message = sprintf(
                'Available yard stock is %d %s (threshold: %d %s).',
                $avail,
                $material->unit,
                $material->low_stock_threshold,
                $material->unit,
            );

            $count = $this->fanOutToRoles(
                usersByRole: $usersByRole,
                roles: [UserRole::Admin, UserRole::Manager, UserRole::Store, UserRole::Sales],
                category: NotificationCategory::LowStock,
                severity: $severity,
                title: $title,
                message: $message,
                entityType: 'material',
                entityId: $material->id,
                actionHref: '/inventory',
                dedupeKey: sprintf('low_stock:mat:%d:%s', $material->id, $stateTag),
                metadata: [
                    'material_code' => $material->code,
                    'available_qty' => $avail,
                    'threshold' => $material->low_stock_threshold,
                ],
            );

            $created['low_stock'] += $count;
            $created['total'] += $count;
        }

        // 5. Missing / damaged / under-repair items flagged on recent return inspections
        $inspectionsWithExceptions = ReturnInspection::query()
            ->with(['rentalOrder.customer:id,name', 'items.material:id,code,name'])
            ->whereHas('items', function ($q) {
                $q->where('damaged_qty', '>', 0)
                    ->orWhere('under_repair_qty', '>', 0)
                    ->orWhere('lost_qty', '>', 0);
            })
            ->whereDate('return_date', '>=', $today->copy()->subDays(30)->format('Y-m-d'))
            ->get();

        foreach ($inspectionsWithExceptions as $inspection) {
            $count = $this->dispatchReturnExceptionForInspection($inspection, $usersByRole);
            $created['damage_loss'] += $count;
            $created['total'] += $count;
        }

        // 6. Unpaid supplier payables (rental allocations + stock purchases)
        $payablesData = app(SupplierPaymentService::class)->payables();
        foreach ($payablesData['suppliers'] as $supRow) {
            $balanceDue = (float) ($supRow['balance_due'] ?? 0);
            if ($balanceDue <= 0) {
                continue;
            }

            $count = $this->fanOutToRoles(
                usersByRole: $usersByRole,
                roles: [UserRole::Admin, UserRole::Manager, UserRole::Finance],
                category: NotificationCategory::SupplierPayable,
                severity: NotificationSeverity::Warning,
                title: sprintf('Unpaid Supplier Balance: %s', $supRow['supplier_name']),
                message: sprintf(
                    'Outstanding payable balance of %s %s across %d rental(s) and %d purchase(s).',
                    number_format($balanceDue),
                    $supRow['currency'],
                    (int) ($supRow['allocations_count'] ?? 0),
                    (int) ($supRow['purchases_count'] ?? 0),
                ),
                entityType: 'supplier',
                entityId: (int) $supRow['supplier_id'],
                actionHref: '/suppliers?tab=payables',
                dedupeKey: sprintf('supplier_payable:sup:%d:%s', (int) $supRow['supplier_id'], number_format($balanceDue, 2, '.', '')),
                metadata: [
                    'supplier_id' => (int) $supRow['supplier_id'],
                    'balance_due' => $balanceDue,
                    'currency' => $supRow['currency'],
                ],
            );

            $created['supplier_payable'] += $count;
            $created['total'] += $count;
        }

        return $created;
    }

    /**
     * Immediately emit alert when Store logs damaged/repair/lost items on a return inspection.
     */
    public function recordReturnDamageLossAlert(ReturnInspection $inspection): int
    {
        $inspection->loadMissing(['rentalOrder.customer:id,name', 'items.material:id,code,name']);

        return $this->dispatchReturnExceptionForInspection($inspection, $this->activeUsersByRole());
    }

    /**
     * @param  array<string, Collection<int, User>>  $usersByRole
     */
    private function dispatchReturnExceptionForInspection(
        ReturnInspection $inspection,
        array $usersByRole,
    ): int {
        $damaged = (int) $inspection->items->sum('damaged_qty');
        $repair = (int) $inspection->items->sum('under_repair_qty');
        $lost = (int) $inspection->items->sum('lost_qty');

        if (($damaged + $repair + $lost) <= 0) {
            return 0;
        }

        $severity = $lost > 0 ? NotificationSeverity::Critical : NotificationSeverity::Warning;
        $orderNo = $inspection->rentalOrder?->order_number ?? 'Order';
        $customerName = $inspection->rentalOrder?->customer?->name ?? 'Customer';

        $parts = [];
        if ($lost > 0) {
            $parts[] = "{$lost} lost";
        }
        if ($damaged > 0) {
            $parts[] = "{$damaged} damaged";
        }
        if ($repair > 0) {
            $parts[] = "{$repair} under repair";
        }

        $title = sprintf(
            'Return Exception (%s): %s',
            $inspection->return_number,
            $orderNo,
        );
        $message = sprintf(
            '%s (%s) reported %s during return inspection on %s.',
            $orderNo,
            $customerName,
            implode(', ', $parts),
            $inspection->return_date?->format('Y-m-d') ?? today()->format('Y-m-d'),
        );

        return $this->fanOutToRoles(
            usersByRole: $usersByRole,
            roles: [UserRole::Admin, UserRole::Manager, UserRole::Store, UserRole::Finance],
            category: NotificationCategory::DamageLoss,
            severity: $severity,
            title: $title,
            message: $message,
            entityType: 'return_inspection',
            entityId: $inspection->id,
            actionHref: '/returns',
            dedupeKey: sprintf('damage_loss:inspection:%d', $inspection->id),
            metadata: [
                'return_number' => $inspection->return_number,
                'order_number' => $orderNo,
                'damaged_qty' => $damaged,
                'under_repair_qty' => $repair,
                'lost_qty' => $lost,
            ],
        );
    }

    /**
     * @return array<string, Collection<int, User>>
     */
    private function activeUsersByRole(): array
    {
        /** @var Collection<int, User> $users */
        $users = User::query()
            ->where('is_active', true)
            ->get(['id', 'name', 'role']);

        $grouped = [];
        foreach (UserRole::cases() as $role) {
            $grouped[$role->value] = collect();
        }

        foreach ($users as $user) {
            $grouped[$user->role->value]->push($user);
        }

        return $grouped;
    }

    /**
     * @param  array<string, Collection<int, User>>  $usersByRole
     * @param  list<UserRole>  $roles
     * @param  array<string, mixed>  $metadata
     */
    private function fanOutToRoles(
        array $usersByRole,
        array $roles,
        NotificationCategory $category,
        NotificationSeverity $severity,
        string $title,
        string $message,
        string $entityType,
        int $entityId,
        string $actionHref,
        string $dedupeKey,
        array $metadata = [],
    ): int {
        $createdCount = 0;

        foreach ($roles as $role) {
            $targets = $usersByRole[$role->value] ?? collect();
            foreach ($targets as $user) {
                $record = SystemNotification::query()->firstOrCreate(
                    [
                        'user_id' => $user->id,
                        'dedupe_key' => $dedupeKey,
                    ],
                    [
                        'target_role' => $role->value,
                        'category' => $category,
                        'severity' => $severity,
                        'title' => $title,
                        'message' => $message,
                        'entity_type' => $entityType,
                        'entity_id' => $entityId,
                        'action_href' => $actionHref,
                        'metadata' => $metadata,
                    ],
                );

                if ($record->wasRecentlyCreated) {
                    $createdCount++;
                }
            }
        }

        return $createdCount;
    }
}
