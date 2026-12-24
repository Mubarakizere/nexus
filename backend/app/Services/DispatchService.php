<?php

namespace App\Services;

use App\Enums\AllocationSourceType;
use App\Enums\RentalOrderStatus;
use App\Enums\StockMovementType;
use App\Models\CompanySetting;
use App\Models\Dispatch;
use App\Models\OrderAllocation;
use App\Models\RentalOrder;
use App\Models\StockBalance;
use App\Models\StockMovement;
use App\Models\StockReservation;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class DispatchService
{
    public function __construct(private readonly AuditLogger $auditLogger)
    {
    }

    /**
     * Dispatch allocated materials (full or partial) for a confirmed or partially dispatched order.
     *
     * @param  array<string, mixed>  $data
     */
    public function createDispatch(
        RentalOrder $order,
        array $data,
        User $actor,
        ?Request $request = null,
    ): Dispatch {
        if (! in_array($order->status, [RentalOrderStatus::Confirmed, RentalOrderStatus::Dispatched], true)) {
            throw ValidationException::withMessages([
                'status' => sprintf(
                    'Only confirmed or active dispatched orders can be dispatched (current status: %s).',
                    $order->status->label(),
                ),
            ]);
        }

        return DB::transaction(function () use ($order, $data, $actor, $request): Dispatch {
            $settings = CompanySetting::current();

            $order->refresh();
            $order->load([
                'customer:id,name,billing_address,phone',
                'jobSite:id,site_name,address,site_contact,phone',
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

            $destination = trim((string) ($data['destination'] ?? ''));
            if ($destination === '') {
                $destination = collect([
                    $order->jobSite?->site_name,
                    $order->jobSite?->address ?: $order->customer?->billing_address,
                ])->filter()->implode(' — ') ?: $order->customer->name;
            }

            $dispatchNumber = $this->nextSequenceNumber(
                column: 'dispatch_number',
                prefix: 'DSP-',
            );
            $deliveryNoteNumber = $this->nextSequenceNumber(
                column: 'delivery_note_number',
                prefix: $settings->delivery_note_prefix ?: 'DN-',
            );

            $projectPlotNo = trim((string) ($data['project_plot_no'] ?? ''));
            if ($projectPlotNo === '') {
                $projectPlotNo = $order->jobSite?->site_name;
            }

            $dispatch = Dispatch::query()->create([
                'rental_order_id' => $order->id,
                'dispatch_number' => $dispatchNumber,
                'delivery_note_number' => $deliveryNoteNumber,
                'dispatch_date' => $data['dispatch_date'],
                'destination' => $destination,
                'project_plot_no' => $projectPlotNo ?: null,
                'driver_name' => trim($data['driver_name']),
                'driver_phone' => ! empty($data['driver_phone']) ? trim($data['driver_phone']) : null,
                'vehicle_plate' => ! empty($data['vehicle_plate']) ? strtoupper(trim($data['vehicle_plate'])) : null,
                'receiver_name' => ! empty($data['receiver_name']) ? trim($data['receiver_name']) : null,
                'notes' => $data['notes'] ?? null,
                'dispatched_by' => $actor->id,
            ]);

            $totalQtyDispatched = 0;

            foreach ($data['items'] as $index => $lineInput) {
                $allocId = (int) $lineInput['order_allocation_id'];
                $qty = (int) $lineInput['quantity'];

                if (! isset($allocationsById[$allocId])) {
                    throw ValidationException::withMessages([
                        "items.{$index}.order_allocation_id" => 'Selected allocation does not belong to this rental order.',
                    ]);
                }

                [$orderItem, $allocation] = $allocationsById[$allocId];
                /** @var OrderAllocation $allocation */
                $allocation->refresh();
                $remaining = $allocation->remainingToDispatchQty();

                if ($qty > $remaining) {
                    throw ValidationException::withMessages([
                        "items.{$index}.quantity" => sprintf(
                            'Cannot dispatch %d %s of %s (%d remaining to dispatch).',
                            $qty,
                            $orderItem->material->unit,
                            $orderItem->material->name,
                            $remaining,
                        ),
                    ]);
                }

                if ($allocation->source_type === AllocationSourceType::Owned) {
                    $balance = StockBalance::query()
                        ->where('material_id', $orderItem->material_id)
                        ->where('location_id', $allocation->location_id)
                        ->lockForUpdate()
                        ->first();

                    $yardAvailable = $balance ? (int) $balance->available_qty : 0;

                    if (! $balance || $qty > $yardAvailable) {
                        throw ValidationException::withMessages([
                            "items.{$index}.quantity" => sprintf(
                                'Insufficient physical stock in %s for %s (%d in yard, attempted %d).',
                                $allocation->location?->name ?? 'yard',
                                $orderItem->material->name,
                                $yardAvailable,
                                $qty,
                            ),
                        ]);
                    }

                    $balance->decrement('available_qty', $qty);
                    $balance->increment('out_qty', $qty);

                    StockMovement::query()->create([
                        'material_id' => $orderItem->material_id,
                        'location_id' => $allocation->location_id,
                        'source_type' => 'owned',
                        'movement_type' => StockMovementType::RentalDispatchOut,
                        'quantity' => $qty,
                        'from_condition' => null,
                        'to_condition' => null,
                        'reference_type' => 'Dispatch',
                        'reference_id' => $dispatch->id,
                        'reason' => sprintf(
                            'Dispatched %s (%s · %s)',
                            $order->order_number,
                            $deliveryNoteNumber,
                            $allocation->location?->code ?? 'YARD',
                        ),
                        'moved_at' => now(),
                        'created_by' => $actor->id,
                        'created_at' => now(),
                    ]);

                    StockReservation::query()
                        ->where('rental_order_id', $order->id)
                        ->where('material_id', $orderItem->material_id)
                        ->where('location_id', $allocation->location_id)
                        ->whereIn('status', StockReservation::ACTIVE_STATUSES)
                        ->update(['status' => 'dispatched']);
                } else {
                    StockMovement::query()->create([
                        'material_id' => $orderItem->material_id,
                        'location_id' => null,
                        'source_type' => 'supplier',
                        'movement_type' => StockMovementType::RentalDispatchOut,
                        'quantity' => $qty,
                        'from_condition' => null,
                        'to_condition' => null,
                        'reference_type' => 'Dispatch',
                        'reference_id' => $dispatch->id,
                        'reason' => sprintf(
                            'Supplier dispatch via %s (%s · %s)',
                            $allocation->supplier?->name ?? 'Supplier',
                            $allocation->delivery_mode?->label() ?? 'Direct',
                            $deliveryNoteNumber,
                        ),
                        'moved_at' => now(),
                        'created_by' => $actor->id,
                        'created_at' => now(),
                    ]);

                    $allocation->update(['supplier_status' => 'active']);
                }

                $allocation->increment('dispatched_qty', $qty);

                $dispatch->items()->create([
                    'rental_order_item_id' => $orderItem->id,
                    'order_allocation_id' => $allocation->id,
                    'material_id' => $orderItem->material_id,
                    'source_type' => $allocation->source_type,
                    'location_id' => $allocation->location_id,
                    'supplier_id' => $allocation->supplier_id,
                    'quantity' => $qty,
                    'notes' => $lineInput['notes'] ?? null,
                ]);

                $totalQtyDispatched += $qty;
            }

            if ($order->status !== RentalOrderStatus::Dispatched) {
                $order->update(['status' => RentalOrderStatus::Dispatched]);
            }

            $dispatch->load([
                'rentalOrder.customer:id,name,phone',
                'rentalOrder.jobSite:id,site_name,address',
                'dispatcher:id,name,email',
                'items.material:id,code,name,unit,specifications',
                'items.location:id,code,name',
                'items.supplier:id,name',
            ]);

            $this->auditLogger->log(
                action: 'dispatch.created',
                summary: sprintf(
                    'Dispatched %d units for %s (%s · Driver: %s).',
                    $totalQtyDispatched,
                    $order->order_number,
                    $dispatch->delivery_note_number,
                    $dispatch->driver_name,
                ),
                auditable: $dispatch,
                newValues: [
                    'rental_order_id' => $order->id,
                    'dispatch_number' => $dispatch->dispatch_number,
                    'delivery_note_number' => $dispatch->delivery_note_number,
                    'total_qty' => $totalQtyDispatched,
                    'driver_name' => $dispatch->driver_name,
                    'vehicle_plate' => $dispatch->vehicle_plate,
                ],
                actor: $actor,
                request: $request,
            );

            return $dispatch;
        });
    }

    private function nextSequenceNumber(string $column, string $prefix): string
    {
        $existing = Dispatch::query()
            ->where($column, 'like', $prefix.'%')
            ->pluck($column);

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
