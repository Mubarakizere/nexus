<?php

namespace App\Services;

use App\Enums\AllocationSourceType;
use App\Enums\RatePeriodType;
use App\Enums\RentalOrderStatus;
use App\Enums\SupplierDeliveryMode;
use App\Models\CompanySetting;
use App\Models\JobSite;
use App\Models\Location;
use App\Models\Material;
use App\Models\OrderAllocation;
use App\Models\RatePlan;
use App\Models\RentalOrder;
use App\Models\RentalOrderItem;
use App\Models\StockBalance;
use App\Models\StockReservation;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class RentalOrderService
{
    public function __construct(
        private readonly AvailabilityService $availabilityService,
        private readonly AuditLogger $auditLogger,
    ) {
    }

    /**
     * Create a rental order (draft or immediately confirmed) with snapshotted rates and allocations.
     *
     * @param  array<string, mixed>  $data
     */
    public function createOrder(
        array $data,
        User $actor,
        ?Request $request = null,
        bool $confirmImmediately = false,
    ): RentalOrder {
        return DB::transaction(function () use ($data, $actor, $request, $confirmImmediately): RentalOrder {
            $settings = CompanySetting::current();
            $this->assertJobSiteBelongsToCustomer(
                (int) $data['customer_id'],
                isset($data['job_site_id']) ? (int) $data['job_site_id'] : null,
            );

            $orderNumber = trim((string) ($data['order_number'] ?? ''));
            if ($orderNumber === '') {
                $orderNumber = $this->nextOrderNumber($settings->order_prefix ?: 'ORD-');
            }

            $currency = strtoupper(trim((string) ($data['currency'] ?? $settings->currency)));
            $taxRate = array_key_exists('tax_rate', $data) && $data['tax_rate'] !== null
                ? round((float) $data['tax_rate'], 2)
                : (float) $settings->tax_rate;

            $returnDueDate = ! empty($data['return_due_date'])
                ? $data['return_due_date']
                : Carbon::parse($data['expected_return_date'])->addDay()->format('Y-m-d');

            $order = RentalOrder::query()->create([
                'order_number' => $orderNumber,
                'customer_id' => (int) $data['customer_id'],
                'job_site_id' => $data['job_site_id'] ?? null,
                'start_date' => $data['start_date'],
                'expected_return_date' => $data['expected_return_date'],
                'return_due_date' => $returnDueDate,
                'status' => RentalOrderStatus::Draft,
                'is_extension' => (bool) ($data['is_extension'] ?? false),
                'parent_order_id' => $data['parent_order_id'] ?? null,
                'rate_period_type' => $data['rate_period_type'],
                'custom_days' => $data['rate_period_type'] === RatePeriodType::Custom->value
                    ? ($data['custom_days'] ?? null)
                    : null,
                'fixed_rate_override' => array_key_exists('fixed_rate_override', $data) && $data['fixed_rate_override'] !== null
                    ? round((float) $data['fixed_rate_override'], 2)
                    : null,
                'currency' => $currency,
                'delivery_charge' => round((float) ($data['delivery_charge'] ?? 0), 2),
                'deposit_amount' => round((float) ($data['deposit_amount'] ?? 0), 2),
                'discount_amount' => round((float) ($data['discount_amount'] ?? 0), 2),
                'tax_rate' => $taxRate,
                'notes' => $data['notes'] ?? null,
                'created_by' => $actor->id,
            ]);

            $this->syncItemsAndAllocations($order, $data['items'], $settings);

            $order->load(['customer', 'jobSite', 'items.material', 'items.allocations.location', 'items.allocations.supplier']);

            $this->auditLogger->log(
                action: 'rental_order.created',
                summary: sprintf(
                    'Created rental order %s for %s (%s %s).',
                    $order->order_number,
                    $order->customer->name,
                    number_format($order->total_amount),
                    $order->currency,
                ),
                auditable: $order,
                newValues: [
                    'order_number' => $order->order_number,
                    'customer_id' => $order->customer_id,
                    'start_date' => $order->start_date?->format('Y-m-d'),
                    'expected_return_date' => $order->expected_return_date?->format('Y-m-d'),
                    'total_amount' => $order->total_amount,
                    'is_mixed_source' => $order->is_mixed_source,
                ],
                request: $request,
            );

            if ($confirmImmediately) {
                return $this->confirmOrder($order, $actor, $request);
            }

            return $order->load([
                'customer:id,name,contact_person,phone',
                'jobSite:id,site_name,address,site_contact,phone',
                'items.material:id,code,name,unit,category',
                'items.allocations.location:id,code,name',
                'items.allocations.supplier:id,name,phone',
                'creator:id,name,email',
                'confirmer:id,name,email',
            ]);
        });
    }

    /**
     * Update an editable (draft or confirmed) rental order and resync reservations if confirmed.
     *
     * @param  array<string, mixed>  $data
     */
    public function updateOrder(
        RentalOrder $order,
        array $data,
        User $actor,
        ?Request $request = null,
    ): RentalOrder {
        if (! $order->status->isEditable()) {
            throw ValidationException::withMessages([
                'status' => sprintf('Orders with status "%s" cannot be edited.', $order->status->label()),
            ]);
        }

        return DB::transaction(function () use ($order, $data, $actor, $request): RentalOrder {
            $settings = CompanySetting::current();
            $this->assertJobSiteBelongsToCustomer(
                (int) $data['customer_id'],
                isset($data['job_site_id']) ? (int) $data['job_site_id'] : null,
            );

            $oldValues = [
                'customer_id' => $order->customer_id,
                'start_date' => $order->start_date?->format('Y-m-d'),
                'expected_return_date' => $order->expected_return_date?->format('Y-m-d'),
                'total_amount' => $order->total_amount,
                'is_mixed_source' => $order->is_mixed_source,
            ];

            $returnDueDate = ! empty($data['return_due_date'])
                ? $data['return_due_date']
                : Carbon::parse($data['expected_return_date'])->addDay()->format('Y-m-d');

            $order->update([
                'customer_id' => (int) $data['customer_id'],
                'job_site_id' => $data['job_site_id'] ?? null,
                'start_date' => $data['start_date'],
                'expected_return_date' => $data['expected_return_date'],
                'return_due_date' => $returnDueDate,
                'is_extension' => (bool) ($data['is_extension'] ?? false),
                'parent_order_id' => $data['parent_order_id'] ?? null,
                'rate_period_type' => $data['rate_period_type'],
                'custom_days' => $data['rate_period_type'] === RatePeriodType::Custom->value
                    ? ($data['custom_days'] ?? null)
                    : null,
                'fixed_rate_override' => array_key_exists('fixed_rate_override', $data) && $data['fixed_rate_override'] !== null
                    ? round((float) $data['fixed_rate_override'], 2)
                    : null,
                'currency' => strtoupper(trim((string) ($data['currency'] ?? $order->currency))),
                'delivery_charge' => round((float) ($data['delivery_charge'] ?? 0), 2),
                'deposit_amount' => round((float) ($data['deposit_amount'] ?? 0), 2),
                'discount_amount' => round((float) ($data['discount_amount'] ?? 0), 2),
                'tax_rate' => array_key_exists('tax_rate', $data) && $data['tax_rate'] !== null
                    ? round((float) $data['tax_rate'], 2)
                    : $order->tax_rate,
                'notes' => $data['notes'] ?? null,
            ]);

            $this->syncItemsAndAllocations($order, $data['items'], $settings);

            if ($order->status === RentalOrderStatus::Confirmed) {
                $this->assertAllocationCompleteness($order);
                $this->assertAndSyncStockReservations($order, $actor);
            }

            $order->refresh();

            $this->auditLogger->log(
                action: 'rental_order.updated',
                summary: sprintf('Updated rental order %s (%s %s).', $order->order_number, number_format($order->total_amount), $order->currency),
                auditable: $order,
                oldValues: $oldValues,
                newValues: [
                    'customer_id' => $order->customer_id,
                    'start_date' => $order->start_date?->format('Y-m-d'),
                    'expected_return_date' => $order->expected_return_date?->format('Y-m-d'),
                    'total_amount' => $order->total_amount,
                    'is_mixed_source' => $order->is_mixed_source,
                ],
                request: $request,
            );

            return $order->load([
                'customer:id,name,contact_person,phone',
                'jobSite:id,site_name,address,site_contact,phone',
                'items.material:id,code,name,unit,category',
                'items.allocations.location:id,code,name',
                'items.allocations.supplier:id,name,phone',
                'creator:id,name,email',
                'confirmer:id,name,email',
            ]);
        });
    }

    /**
     * Confirm a draft order inside a transaction after validating date-based stock availability.
     */
    public function confirmOrder(RentalOrder $order, User $actor, ?Request $request = null): RentalOrder
    {
        if ($order->status !== RentalOrderStatus::Draft) {
            throw ValidationException::withMessages([
                'status' => sprintf('Only draft orders can be confirmed (current status: %s).', $order->status->label()),
            ]);
        }

        return DB::transaction(function () use ($order, $actor, $request): RentalOrder {
            $order->refresh();
            $order->load(['items.material', 'items.allocations.location', 'items.allocations.supplier']);

            $this->assertAllocationCompleteness($order);
            $this->assertAndSyncStockReservations($order, $actor);

            $order->update([
                'status' => RentalOrderStatus::Confirmed,
                'confirmed_by' => $actor->id,
                'confirmed_at' => now(),
            ]);

            $order->refresh();

            $this->auditLogger->log(
                action: 'rental_order.confirmed',
                summary: sprintf('Confirmed rental order %s and reserved owned stock.', $order->order_number),
                auditable: $order,
                oldValues: ['status' => RentalOrderStatus::Draft->value],
                newValues: ['status' => RentalOrderStatus::Confirmed->value, 'is_mixed_source' => $order->is_mixed_source],
                request: $request,
            );

            return $order->load([
                'customer:id,name,contact_person,phone',
                'jobSite:id,site_name,address,site_contact,phone',
                'items.material:id,code,name,unit,category',
                'items.allocations.location:id,code,name',
                'items.allocations.supplier:id,name,phone',
                'creator:id,name,email',
                'confirmer:id,name,email',
            ]);
        });
    }

    /**
     * Cancel a draft or confirmed rental order and release any owned stock holds.
     */
    public function cancelOrder(
        RentalOrder $order,
        User $actor,
        ?Request $request = null,
        ?string $reason = null,
    ): RentalOrder {
        if (! in_array($order->status, [RentalOrderStatus::Draft, RentalOrderStatus::Confirmed], true)) {
            throw ValidationException::withMessages([
                'status' => sprintf('Orders with status "%s" cannot be cancelled.', $order->status->label()),
            ]);
        }

        return DB::transaction(function () use ($order, $actor, $request, $reason): RentalOrder {
            $previousStatus = $order->status->value;

            StockReservation::query()
                ->where('rental_order_id', $order->id)
                ->where('status', '!=', 'cancelled')
                ->update(['status' => 'cancelled']);

            $notes = $order->notes;
            if ($reason !== null && trim($reason) !== '') {
                $notes = trim(($notes ? $notes."\n" : '').'Cancelled: '.trim($reason));
            }

            $order->update([
                'status' => RentalOrderStatus::Cancelled,
                'cancelled_by' => $actor->id,
                'cancelled_at' => now(),
                'notes' => $notes,
            ]);

            $this->auditLogger->log(
                action: 'rental_order.cancelled',
                summary: sprintf('Cancelled rental order %s and released reservations.', $order->order_number),
                auditable: $order,
                oldValues: ['status' => $previousStatus],
                newValues: ['status' => RentalOrderStatus::Cancelled->value],
                request: $request,
            );

            return $order->fresh()->load([
                'customer:id,name,contact_person,phone',
                'jobSite:id,site_name,address,site_contact,phone',
                'items.material:id,code,name,unit,category',
                'items.allocations.location:id,code,name',
                'items.allocations.supplier:id,name,phone',
                'creator:id,name,email',
                'confirmer:id,name,email',
            ]);
        });
    }

    /**
     * Permanently delete a draft rental order.
     */
    public function deleteDraftOrder(RentalOrder $order, ?Request $request = null): void
    {
        if ($order->status !== RentalOrderStatus::Draft) {
            throw ValidationException::withMessages([
                'status' => 'Only draft orders can be deleted. Cancel a confirmed order instead.',
            ]);
        }

        DB::transaction(function () use ($order, $request): void {
            $snapshot = $order->only(['order_number', 'customer_id', 'total_amount']);

            StockReservation::query()->where('rental_order_id', $order->id)->delete();
            $order->delete();

            $this->auditLogger->log(
                action: 'rental_order.deleted',
                summary: sprintf('Deleted draft rental order %s.', $snapshot['order_number']),
                auditable: $order,
                oldValues: $snapshot,
                request: $request,
            );
        });
    }

    /**
     * @param  list<array<string, mixed>>  $itemsData
     */
    private function syncItemsAndAllocations(
        RentalOrder $order,
        array $itemsData,
        CompanySetting $settings,
    ): void {
        $order->items()->delete();

        $startDate = $order->start_date->format('Y-m-d');
        $endDate = $order->expected_return_date->format('Y-m-d');
        $durationDays = max(1, Carbon::parse($startDate)->diffInDays(Carbon::parse($endDate)) + 1);

        $orderSubtotal = 0.0;
        $hasOwned = false;
        $hasSupplier = false;

        foreach ($itemsData as $index => $itemData) {
            /** @var Material $material */
            $material = Material::query()->findOrFail((int) $itemData['material_id']);
            $requestedQty = (int) $itemData['requested_qty'];

            $periodValue = $itemData['rate_period_type'] ?? $order->rate_period_type->value;
            $periodType = RatePeriodType::from($periodValue);

            $ratePlan = null;
            if (! empty($itemData['rate_plan_id'])) {
                $ratePlan = RatePlan::query()
                    ->where('material_id', $material->id)
                    ->find($itemData['rate_plan_id']);
            } else {
                $ratePlan = RatePlan::query()
                    ->where('material_id', $material->id)
                    ->where('period_type', $periodType->value)
                    ->effectiveOn($startDate)
                    ->orderBy('id')
                    ->first();
            }

            $unitRate = array_key_exists('unit_rate', $itemData) && $itemData['unit_rate'] !== null && $itemData['unit_rate'] !== ''
                ? round((float) $itemData['unit_rate'], 2)
                : ($ratePlan ? round((float) $ratePlan->rate_amount, 2) : 0.0);

            $customDays = $order->custom_days ?? $ratePlan?->custom_days;
            [$billingUnits, $periodDescription] = $this->computeBillingUnits(
                $periodType,
                $durationDays,
                $customDays,
                $settings->custom_rate_mode,
            );

            $lineSubtotal = round($requestedQty * $unitRate * $billingUnits, 2);
            $orderSubtotal += $lineSubtotal;

            $summary = sprintf(
                '%d %s × %s %s × %s',
                $requestedQty,
                $material->unit,
                number_format($unitRate),
                $order->currency,
                $periodDescription,
            );

            /** @var RentalOrderItem $orderItem */
            $orderItem = $order->items()->create([
                'material_id' => $material->id,
                'requested_qty' => $requestedQty,
                'rate_plan_id' => $ratePlan?->id,
                'rate_period_type' => $periodType->value,
                'unit_rate' => $unitRate,
                'duration_days' => $durationDays,
                'billing_units' => $billingUnits,
                'calculation_summary' => $summary,
                'line_subtotal' => $lineSubtotal,
                'notes' => $itemData['notes'] ?? null,
            ]);

            $allocations = $itemData['allocations'] ?? [];
            $allocatedSum = 0;

            foreach ($allocations as $allocIndex => $allocData) {
                $sourceType = AllocationSourceType::from($allocData['source_type']);
                $allocQty = (int) $allocData['allocated_qty'];
                $allocatedSum += $allocQty;

                if ($sourceType === AllocationSourceType::Owned) {
                    if (empty($allocData['location_id'])) {
                        throw ValidationException::withMessages([
                            "items.{$index}.allocations.{$allocIndex}.location_id" => 'Yard location is required for owned stock allocations.',
                        ]);
                    }
                    $hasOwned = true;

                    OrderAllocation::query()->create([
                        'rental_order_item_id' => $orderItem->id,
                        'source_type' => AllocationSourceType::Owned,
                        'location_id' => (int) $allocData['location_id'],
                        'supplier_id' => null,
                        'allocated_qty' => $allocQty,
                        'supplier_status' => 'not_applicable',
                        'notes' => $allocData['notes'] ?? null,
                    ]);
                } else {
                    if (empty($allocData['supplier_id'])) {
                        throw ValidationException::withMessages([
                            "items.{$index}.allocations.{$allocIndex}.supplier_id" => 'Supplier is required for supplier-rented allocations.',
                        ]);
                    }

                    $deliveryMode = ! empty($allocData['delivery_mode'])
                        ? SupplierDeliveryMode::from($allocData['delivery_mode'])
                        : SupplierDeliveryMode::ViaNexus;

                    if (
                        $deliveryMode === SupplierDeliveryMode::DirectToSite
                        && ! $settings->allow_direct_supplier_delivery
                    ) {
                        throw ValidationException::withMessages([
                            "items.{$index}.allocations.{$allocIndex}.delivery_mode" => 'Direct supplier-to-site delivery is disabled in company settings.',
                        ]);
                    }

                    $hasSupplier = true;
                    $supplierUnitCost = isset($allocData['supplier_unit_cost']) && $allocData['supplier_unit_cost'] !== ''
                        ? round((float) $allocData['supplier_unit_cost'], 2)
                        : 0.0;
                    $supplierTotalCost = isset($allocData['supplier_total_cost']) && $allocData['supplier_total_cost'] !== ''
                        ? round((float) $allocData['supplier_total_cost'], 2)
                        : round($allocQty * $supplierUnitCost * $billingUnits, 2);

                    OrderAllocation::query()->create([
                        'rental_order_item_id' => $orderItem->id,
                        'source_type' => AllocationSourceType::Supplier,
                        'location_id' => null,
                        'supplier_id' => (int) $allocData['supplier_id'],
                        'allocated_qty' => $allocQty,
                        'supplier_unit_cost' => $supplierUnitCost,
                        'supplier_total_cost' => $supplierTotalCost,
                        'supplier_return_due_date' => $allocData['supplier_return_due_date'] ?? $endDate,
                        'delivery_mode' => $deliveryMode,
                        'supplier_status' => 'pending',
                        'notes' => $allocData['notes'] ?? null,
                    ]);
                }
            }

            if ($allocatedSum > $requestedQty) {
                throw ValidationException::withMessages([
                    "items.{$index}.allocations" => sprintf(
                        'Allocated quantity (%d) exceeds requested quantity (%d) for %s.',
                        $allocatedSum,
                        $requestedQty,
                        $material->name,
                    ),
                ]);
            }
        }

        $effectiveSubtotal = $order->fixed_rate_override !== null
            && in_array($settings->custom_rate_mode, ['fixed_override', 'both'], true)
            ? round((float) $order->fixed_rate_override, 2)
            : round($orderSubtotal, 2);

        $taxableBase = max(0.0, $effectiveSubtotal - (float) $order->discount_amount + (float) $order->delivery_charge);
        $taxAmount = round($taxableBase * ((float) $order->tax_rate / 100), 2);
        $totalAmount = round($taxableBase + $taxAmount, 2);

        $order->update([
            'subtotal' => $effectiveSubtotal,
            'tax_amount' => $taxAmount,
            'total_amount' => $totalAmount,
            'is_mixed_source' => $hasOwned && $hasSupplier,
        ]);
    }

    private function assertAllocationCompleteness(RentalOrder $order): void
    {
        $order->load(['items.material', 'items.allocations']);

        foreach ($order->items as $index => $item) {
            $sum = (int) $item->allocations->sum('allocated_qty');
            if ($sum !== (int) $item->requested_qty) {
                throw ValidationException::withMessages([
                    "items.{$index}.allocations" => sprintf(
                        '%s requires %d allocated units before confirmation (currently %d).',
                        $item->material->name,
                        $item->requested_qty,
                        $sum,
                    ),
                ]);
            }
        }
    }

    private function assertAndSyncStockReservations(RentalOrder $order, User $actor): void
    {
        $order->load(['items.material', 'items.allocations.location']);

        $startDate = $order->start_date->format('Y-m-d');
        $endDate = $order->expected_return_date->format('Y-m-d');

        $materialIds = [];
        $ownedTotalsByMaterial = [];
        $ownedByMaterialAndLocation = [];
        $ownedAllocations = [];

        foreach ($order->items as $item) {
            foreach ($item->allocations as $alloc) {
                if ($alloc->source_type !== AllocationSourceType::Owned) {
                    continue;
                }

                $matId = (int) $item->material_id;
                $locId = (int) $alloc->location_id;
                $qty = (int) $alloc->allocated_qty;

                $materialIds[$matId] = $matId;
                $ownedTotalsByMaterial[$matId] = ($ownedTotalsByMaterial[$matId] ?? 0) + $qty;
                $locKey = "{$matId}:{$locId}";
                $ownedByMaterialAndLocation[$locKey] = [
                    'material' => $item->material,
                    'location' => $alloc->location,
                    'material_id' => $matId,
                    'location_id' => $locId,
                    'qty' => ($ownedByMaterialAndLocation[$locKey]['qty'] ?? 0) + $qty,
                ];
                $ownedAllocations[] = [
                    'material_id' => $matId,
                    'location_id' => $locId,
                    'qty' => $qty,
                ];
            }
        }

        StockReservation::query()->where('rental_order_id', $order->id)->delete();

        if ($materialIds === []) {
            return;
        }

        $materials = Material::query()
            ->whereIn('id', array_values($materialIds))
            ->lockForUpdate()
            ->get()
            ->keyBy('id');

        foreach ($ownedTotalsByMaterial as $matId => $requestedOwned) {
            /** @var Material $material */
            $material = $materials->get($matId);
            $availability = $this->availabilityService->checkMaterial(
                $material,
                $startDate,
                $endDate,
                excludeOrderId: $order->id,
            );

            if ($requestedOwned > (int) $availability['available_for_dates']) {
                throw ValidationException::withMessages([
                    'items' => sprintf(
                        '%s only has %d owned units available for %s to %s (requested %d owned). Allocate shortfall to a supplier.',
                        $material->name,
                        $availability['available_for_dates'],
                        $startDate,
                        $endDate,
                        $requestedOwned,
                    ),
                ]);
            }
        }

        foreach ($ownedByMaterialAndLocation as $entry) {
            /** @var Material $material */
            $material = $entry['material'];
            /** @var Location $location */
            $location = $entry['location'];
            $requestedAtYard = (int) $entry['qty'];

            $balanceRow = StockBalance::query()
                ->where('material_id', $entry['material_id'])
                ->where('location_id', $entry['location_id'])
                ->first();
            $balanceQty = $balanceRow ? ((int) $balanceRow->available_qty + (int) $balanceRow->out_qty) : 0;

            $yardReserved = (int) StockReservation::query()
                ->where('material_id', $entry['material_id'])
                ->where('location_id', $entry['location_id'])
                ->whereIn('status', StockReservation::ACTIVE_STATUSES)
                ->whereDate('start_date', '<=', $endDate)
                ->whereDate('end_date', '>=', $startDate)
                ->where(fn ($q) => $q->whereNull('rental_order_id')->orWhere('rental_order_id', '!=', $order->id))
                ->get()
                ->sum(fn (StockReservation $r) => $r->unreturnedQty());

            $yardFree = max(0, $balanceQty - $yardReserved);

            if ($requestedAtYard > $yardFree) {
                throw ValidationException::withMessages([
                    'items' => sprintf(
                        '%s at %s only has %d units free for %s to %s (requested %d).',
                        $material->name,
                        $location->name,
                        $yardFree,
                        $startDate,
                        $endDate,
                        $requestedAtYard,
                    ),
                ]);
            }
        }

        foreach ($ownedAllocations as $alloc) {
            StockReservation::query()->create([
                'material_id' => $alloc['material_id'],
                'location_id' => $alloc['location_id'],
                'customer_id' => $order->customer_id,
                'job_site_id' => $order->job_site_id,
                'rental_order_id' => $order->id,
                'reference_code' => $order->order_number,
                'start_date' => $startDate,
                'end_date' => $endDate,
                'allocated_qty' => $alloc['qty'],
                'returned_qty' => 0,
                'status' => 'confirmed',
                'created_by' => $actor->id,
            ]);
        }
    }

    /**
     * @return array{0: float, 1: string}
     */
    private function computeBillingUnits(
        RatePeriodType $periodType,
        int $durationDays,
        ?int $customDays,
        string $customRateMode,
    ): array {
        return match ($periodType) {
            RatePeriodType::Daily => [(float) $durationDays, sprintf('%d day(s)', $durationDays)],
            RatePeriodType::Weekly => [round($durationDays / 7, 4), sprintf('%.2f wk (%d d)', $durationDays / 7, $durationDays)],
            RatePeriodType::Monthly => [round($durationDays / 30, 4), sprintf('%.2f mo (%d d)', $durationDays / 30, $durationDays)],
            RatePeriodType::Custom => $customDays !== null && $customDays > 0 && $customRateMode !== 'fixed_override'
                ? [round($durationDays / $customDays, 4), sprintf('%.2f × %dd period', $durationDays / $customDays, $customDays)]
                : [1.0, sprintf('fixed custom (%d d)', $durationDays)],
        };
    }

    private function assertJobSiteBelongsToCustomer(int $customerId, ?int $jobSiteId): void
    {
        if ($jobSiteId === null) {
            return;
        }

        $exists = JobSite::query()
            ->where('id', $jobSiteId)
            ->where('customer_id', $customerId)
            ->exists();

        if (! $exists) {
            throw ValidationException::withMessages([
                'job_site_id' => 'Selected job site does not belong to this customer.',
            ]);
        }
    }

    private function nextOrderNumber(string $prefix): string
    {
        $existing = RentalOrder::query()
            ->where('order_number', 'like', $prefix.'%')
            ->pluck('order_number');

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
