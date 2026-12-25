<?php

namespace App\Services;

use App\Enums\AllocationSourceType;
use App\Enums\RentalOrderStatus;
use App\Enums\StockCondition;
use App\Enums\StockMovementType;
use App\Models\CompanySetting;
use App\Models\OrderAllocation;
use App\Models\RentalOrder;
use App\Models\ReturnInspection;
use App\Models\StockBalance;
use App\Models\StockMovement;
use App\Models\StockReservation;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ReturnInspectionService
{
    public function __construct(private readonly AuditLogger $auditLogger)
    {
    }

    /**
     * Record full or partial return inspection for a dispatched/partially returned order and close stock loop.
     *
     * @param  array{
     *   return_date: string,
     *   notes?: ?string,
     *   items: list<array{
     *     order_allocation_id: int,
     *     returned_good_qty: int,
     *     damaged_qty?: int,
     *     under_repair_qty?: int,
     *     lost_qty?: int,
     *     repair_fee?: float|int|string|null,
     *     replacement_fee?: float|int|string|null,
     *     notes?: ?string
     *   }>
     * }  $data
     */
    public function recordInspection(
        RentalOrder $order,
        array $data,
        User $actor,
        ?Request $request = null,
    ): ReturnInspection {
        if (! in_array($order->status, [RentalOrderStatus::Dispatched, RentalOrderStatus::PartiallyReturned], true)) {
            throw ValidationException::withMessages([
                'status' => sprintf(
                    'Only dispatched or partially returned orders can record returns (current status: %s).',
                    $order->status->label(),
                ),
            ]);
        }

        return DB::transaction(function () use ($order, $data, $actor, $request): ReturnInspection {
            $settings = CompanySetting::current();

            $order->refresh();
            $order->load([
                'customer:id,name,phone',
                'jobSite:id,site_name,address',
                'items.material',
                'items.allocations.location',
                'items.allocations.supplier',
            ]);

            $allocationsById = [];
            foreach ($order->items as $item) {
                foreach ($item->allocations as $alloc) {
                    $allocationsById[$alloc->id] = [$item, $alloc];
                }
            }

            $requestedTotalByAlloc = [];
            foreach ($data['items'] as $index => $lineInput) {
                $allocId = (int) $lineInput['order_allocation_id'];
                if (! isset($allocationsById[$allocId])) {
                    throw ValidationException::withMessages([
                        "items.{$index}.order_allocation_id" => 'Selected allocation does not belong to this rental order.',
                    ]);
                }

                $lineSum = (int) ($lineInput['returned_good_qty'] ?? 0)
                    + (int) ($lineInput['damaged_qty'] ?? 0)
                    + (int) ($lineInput['under_repair_qty'] ?? 0)
                    + (int) ($lineInput['lost_qty'] ?? 0);

                if ($lineSum <= 0) {
                    throw ValidationException::withMessages([
                        "items.{$index}.returned_good_qty" => 'Enter at least 1 returned, damaged, under-repair, or lost unit.',
                    ]);
                }

                $requestedTotalByAlloc[$allocId] = ($requestedTotalByAlloc[$allocId] ?? 0) + $lineSum;
            }

            foreach ($requestedTotalByAlloc as $allocId => $sumRequested) {
                [$orderItem, $allocation] = $allocationsById[$allocId];
                $allocation->refresh();
                $remainingOut = $allocation->remainingToReturnQty();
                if ($sumRequested > $remainingOut) {
                    throw ValidationException::withMessages([
                        'items' => sprintf(
                            'Cannot account for %d %s of %s (%d remaining out on site).',
                            $sumRequested,
                            $orderItem->material->unit,
                            $orderItem->material->name,
                            $remainingOut,
                        ),
                    ]);
                }
            }

            $returnNumber = $this->nextReturnNumber($settings->return_prefix ?: 'RET-');

            $inspection = ReturnInspection::query()->create([
                'rental_order_id' => $order->id,
                'return_number' => $returnNumber,
                'return_date' => $data['return_date'],
                'total_repair_fee' => 0,
                'total_replacement_fee' => 0,
                'notes' => $data['notes'] ?? null,
                'inspected_by' => $actor->id,
            ]);

            $totalRepairFee = 0.0;
            $totalReplacementFee = 0.0;
            $totalUnitsReturned = 0;

            foreach ($data['items'] as $lineInput) {
                [$orderItem, $allocation] = $allocationsById[(int) $lineInput['order_allocation_id']];
                /** @var OrderAllocation $allocation */

                $goodQty = (int) ($lineInput['returned_good_qty'] ?? 0);
                $damagedQty = (int) ($lineInput['damaged_qty'] ?? 0);
                $underRepairQty = (int) ($lineInput['under_repair_qty'] ?? 0);
                $lostQty = (int) ($lineInput['lost_qty'] ?? 0);
                $lineTotal = $goodQty + $damagedQty + $underRepairQty + $lostQty;

                $repairFee = round((float) ($lineInput['repair_fee'] ?? 0), 2);
                $replacementFee = array_key_exists('replacement_fee', $lineInput) && $lineInput['replacement_fee'] !== null
                    ? round((float) $lineInput['replacement_fee'], 2)
                    : round($lostQty * (float) ($orderItem->material->replacement_value ?? 0), 2);

                $inspection->items()->create([
                    'rental_order_item_id' => $orderItem->id,
                    'order_allocation_id' => $allocation->id,
                    'material_id' => $orderItem->material_id,
                    'source_type' => $allocation->source_type,
                    'location_id' => $allocation->location_id,
                    'supplier_id' => $allocation->supplier_id,
                    'returned_good_qty' => $goodQty,
                    'damaged_qty' => $damagedQty,
                    'under_repair_qty' => $underRepairQty,
                    'lost_qty' => $lostQty,
                    'repair_fee' => $repairFee,
                    'replacement_fee' => $replacementFee,
                    'notes' => $lineInput['notes'] ?? null,
                ]);

                $allocation->increment('returned_qty', $lineTotal);
                $allocation->refresh();

                if ($allocation->source_type === AllocationSourceType::Owned) {
                    $this->applyOwnedReturnMovements(
                        order: $order,
                        inspection: $inspection,
                        materialId: $orderItem->material_id,
                        locationId: $allocation->location_id,
                        goodQty: $goodQty,
                        damagedQty: $damagedQty,
                        underRepairQty: $underRepairQty,
                        lostQty: $lostQty,
                        actor: $actor,
                    );
                } else {
                    $supplierStatus = $allocation->remainingToReturnQty() === 0
                        ? ($allocation->remainingSupplierReturnQty() === 0 ? 'closed' : 'returned_by_customer')
                        : 'partial_customer_return';
                    $allocation->update(['supplier_status' => $supplierStatus]);
                }

                $totalRepairFee += $repairFee;
                $totalReplacementFee += $replacementFee;
                $totalUnitsReturned += $lineTotal;
            }

            $inspection->update([
                'total_repair_fee' => round($totalRepairFee, 2),
                'total_replacement_fee' => round($totalReplacementFee, 2),
            ]);

            $this->syncOrderAndReservationStatuses($order);

            $inspection->load([
                'rentalOrder.customer:id,name,phone',
                'rentalOrder.jobSite:id,site_name,address',
                'inspector:id,name,email',
                'items.material:id,code,name,unit,specifications,replacement_value',
                'items.location:id,code,name',
                'items.supplier:id,name',
            ]);

            $this->auditLogger->log(
                action: 'return_inspection.recorded',
                summary: sprintf(
                    'Recorded return inspection %s (%d units) for %s.',
                    $inspection->return_number,
                    $totalUnitsReturned,
                    $order->order_number,
                ),
                auditable: $inspection,
                newValues: [
                    'rental_order_id' => $order->id,
                    'return_number' => $inspection->return_number,
                    'return_date' => $inspection->return_date?->format('Y-m-d'),
                    'total_units' => $totalUnitsReturned,
                    'total_repair_fee' => $inspection->total_repair_fee,
                    'total_replacement_fee' => $inspection->total_replacement_fee,
                ],
                actor: $actor,
                request: $request,
            );

            app(NotificationService::class)->recordReturnDamageLossAlert($inspection);

            return $inspection;
        });
    }

    /**
     * Record supplier-rented quantities physically returned back to an external supplier.
     *
     * @param  array{quantity: int, returned_at?: ?string, notes?: ?string}  $data
     */
    public function recordSupplierReturn(
        OrderAllocation $allocation,
        array $data,
        User $actor,
        ?Request $request = null,
    ): OrderAllocation {
        if ($allocation->source_type !== AllocationSourceType::Supplier) {
            throw ValidationException::withMessages([
                'allocation' => 'Only supplier-sourced allocations can record a supplier return.',
            ]);
        }

        return DB::transaction(function () use ($allocation, $data, $actor, $request): OrderAllocation {
            $allocation->refresh();
            $allocation->load(['orderItem.rentalOrder', 'orderItem.material', 'supplier']);

            $qty = (int) $data['quantity'];
            $remaining = $allocation->remainingSupplierReturnQty();

            if ($qty > $remaining) {
                throw ValidationException::withMessages([
                    'quantity' => sprintf(
                        'Cannot return %d %s to supplier (%d remaining with supplier obligation).',
                        $qty,
                        $allocation->orderItem->material->unit,
                        $remaining,
                    ),
                ]);
            }

            $allocation->increment('supplier_returned_qty', $qty);
            $allocation->refresh();

            $stillRemaining = $allocation->remainingSupplierReturnQty();
            $returnedAt = ! empty($data['returned_at']) ? $data['returned_at'] : now();

            $allocation->update([
                'supplier_status' => $stillRemaining === 0 ? 'closed' : 'partial_supplier_return',
                'supplier_returned_at' => $stillRemaining === 0 ? $returnedAt : $allocation->supplier_returned_at,
                'supplier_return_notes' => $data['notes'] ?? $allocation->supplier_return_notes,
            ]);

            $order = $allocation->orderItem->rentalOrder;

            StockMovement::query()->create([
                'material_id' => $allocation->orderItem->material_id,
                'location_id' => null,
                'source_type' => 'supplier',
                'movement_type' => StockMovementType::SupplierReturn,
                'quantity' => $qty,
                'from_condition' => null,
                'to_condition' => null,
                'reference_type' => 'OrderAllocation',
                'reference_id' => $allocation->id,
                'reason' => sprintf(
                    'Returned %d to supplier %s (%s)',
                    $qty,
                    $allocation->supplier?->name ?? 'Supplier',
                    $order->order_number,
                ),
                'moved_at' => now(),
                'created_by' => $actor->id,
                'created_at' => now(),
            ]);

            $this->auditLogger->log(
                action: 'supplier_return.recorded',
                summary: sprintf(
                    'Returned %d %s to supplier %s for %s.',
                    $qty,
                    $allocation->orderItem->material->unit,
                    $allocation->supplier?->name ?? 'Supplier',
                    $order->order_number,
                ),
                auditable: $allocation,
                newValues: [
                    'order_number' => $order->order_number,
                    'supplier_id' => $allocation->supplier_id,
                    'quantity' => $qty,
                    'supplier_returned_qty' => $allocation->supplier_returned_qty,
                    'supplier_status' => $allocation->supplier_status,
                ],
                actor: $actor,
                request: $request,
            );

            return $allocation->fresh(['orderItem.rentalOrder.customer', 'orderItem.material', 'supplier']);
        });
    }

    private function applyOwnedReturnMovements(
        RentalOrder $order,
        ReturnInspection $inspection,
        int $materialId,
        ?int $locationId,
        int $goodQty,
        int $damagedQty,
        int $underRepairQty,
        int $lostQty,
        User $actor,
    ): void {
        if ($locationId === null) {
            return;
        }

        $total = $goodQty + $damagedQty + $underRepairQty + $lostQty;

        $balance = StockBalance::query()
            ->where('material_id', $materialId)
            ->where('location_id', $locationId)
            ->lockForUpdate()
            ->first();

        if (! $balance) {
            $balance = StockBalance::query()->create([
                'material_id' => $materialId,
                'location_id' => $locationId,
            ]);
        }

        $decrementOut = min((int) $balance->out_qty, $total);
        if ($decrementOut > 0) {
            $balance->decrement('out_qty', $decrementOut);
        }

        $buckets = [
            ['qty' => $goodQty, 'col' => 'available_qty', 'type' => StockMovementType::RentalReturnGood, 'cond' => StockCondition::Available],
            ['qty' => $damagedQty, 'col' => 'damaged_qty', 'type' => StockMovementType::RentalReturnDamaged, 'cond' => StockCondition::Damaged],
            ['qty' => $underRepairQty, 'col' => 'under_repair_qty', 'type' => StockMovementType::RentalReturnUnderRepair, 'cond' => StockCondition::UnderRepair],
            ['qty' => $lostQty, 'col' => 'lost_qty', 'type' => StockMovementType::RentalReturnLost, 'cond' => StockCondition::Lost],
        ];

        foreach ($buckets as $bucket) {
            if ($bucket['qty'] <= 0) {
                continue;
            }

            $balance->increment($bucket['col'], $bucket['qty']);

            StockMovement::query()->create([
                'material_id' => $materialId,
                'location_id' => $locationId,
                'source_type' => 'owned',
                'movement_type' => $bucket['type'],
                'quantity' => $bucket['qty'],
                'from_condition' => null,
                'to_condition' => $bucket['cond'],
                'reference_type' => 'ReturnInspection',
                'reference_id' => $inspection->id,
                'reason' => sprintf(
                    'Return %s · %s (%s)',
                    $inspection->return_number,
                    $bucket['type']->label(),
                    $order->order_number,
                ),
                'moved_at' => now(),
                'created_by' => $actor->id,
                'created_at' => now(),
            ]);
        }

        $reservations = StockReservation::query()
            ->where('rental_order_id', $order->id)
            ->where('material_id', $materialId)
            ->where('location_id', $locationId)
            ->whereIn('status', array_merge(StockReservation::ACTIVE_STATUSES, ['proforma']))
            ->lockForUpdate()
            ->get();

        $remainingToCredit = $total;
        foreach ($reservations as $res) {
            if ($remainingToCredit <= 0) {
                break;
            }
            $room = max(0, (int) $res->allocated_qty - (int) $res->returned_qty);
            $apply = min($room, $remainingToCredit);
            if ($apply <= 0) {
                continue;
            }
            $res->increment('returned_qty', $apply);
            $res->refresh();
            $remainingToCredit -= $apply;

            $res->update([
                'status' => $res->returned_qty >= $res->allocated_qty ? 'returned' : 'partially_returned',
            ]);
        }
    }

    private function syncOrderAndReservationStatuses(RentalOrder $order): void
    {
        $order->load('items.allocations');

        $totalAllocated = 0;
        $totalDispatched = 0;
        $totalReturned = 0;

        foreach ($order->items as $item) {
            foreach ($item->allocations as $alloc) {
                $totalAllocated += (int) $alloc->allocated_qty;
                $totalDispatched += (int) $alloc->dispatched_qty;
                $totalReturned += (int) $alloc->returned_qty;
            }
        }

        if ($totalReturned <= 0) {
            return;
        }

        if ($totalReturned >= $totalDispatched && $totalDispatched >= $totalAllocated) {
            $order->update(['status' => RentalOrderStatus::Returned]);
            StockReservation::query()
                ->where('rental_order_id', $order->id)
                ->whereIn('status', array_merge(StockReservation::ACTIVE_STATUSES, ['proforma']))
                ->update(['status' => 'returned']);
        } else {
            $order->update(['status' => RentalOrderStatus::PartiallyReturned]);
        }
    }

    private function nextReturnNumber(string $prefix): string
    {
        $existing = ReturnInspection::query()
            ->where('return_number', 'like', $prefix.'%')
            ->pluck('return_number');

        $max = 0;
        $prefixLen = strlen($prefix);

        foreach ($existing as $num) {
            $tail = substr((string) $num, $prefixLen);
            if ($tail !== '' && ctype_digit($tail)) {
                $max = max($max, (int) $tail);
            }
        }

        return sprintf('%s%04d', $prefix, $max + 1);
    }
}
