<?php

namespace App\Services;

use App\Models\CompanySetting;
use App\Models\Material;
use App\Models\RatePlan;
use App\Models\StockBalance;
use App\Models\StockReservation;
use Illuminate\Support\Collection;

class AvailabilityService
{
    /**
     * Compute date-range availability for a single material.
     *
     * @return array<string, mixed>
     */
    public function checkMaterial(
        Material $material,
        string $startDate,
        string $endDate,
        ?int $excludeOrderId = null,
        ?int $excludeReservationId = null,
    ): array {
        $rows = $this->checkMany(
            collect([$material]),
            $startDate,
            $endDate,
            $excludeOrderId,
            $excludeReservationId,
        );

        return $rows[0];
    }

    /**
     * Compute date-range availability across a collection of materials.
     *
     * @param  Collection<int, Material>|array<int, Material>  $materials
     * @return list<array<string, mixed>>
     */
    public function checkMany(
        Collection|array $materials,
        string $startDate,
        string $endDate,
        ?int $excludeOrderId = null,
        ?int $excludeReservationId = null,
    ): array {
        $collection = $materials instanceof Collection ? $materials->values() : collect($materials)->values();

        if ($collection->isEmpty()) {
            return [];
        }

        $materialIds = $collection->pluck('id')->all();

        $balances = StockBalance::query()
            ->with('location:id,code,name')
            ->whereIn('material_id', $materialIds)
            ->get()
            ->groupBy('material_id');

        $activeStatuses = StockReservation::ACTIVE_STATUSES;
        if (CompanySetting::current()->reservation_trigger === 'proforma') {
            $activeStatuses[] = 'proforma';
        }

        // Overlapping date ranges use inclusive bounds so items due back on end_date stay protected until returned.
        $reservationsQuery = StockReservation::query()
            ->with(['customer:id,name', 'jobSite:id,site_name', 'location:id,code,name'])
            ->whereIn('material_id', $materialIds)
            ->whereIn('status', $activeStatuses)
            ->whereDate('start_date', '<=', $endDate)
            ->whereDate('end_date', '>=', $startDate)
            ->orderBy('start_date');

        if ($excludeOrderId !== null) {
            $reservationsQuery->where(function ($q) use ($excludeOrderId) {
                $q->whereNull('rental_order_id')
                    ->orWhere('rental_order_id', '!=', $excludeOrderId);
            });
        }

        if ($excludeReservationId !== null) {
            $reservationsQuery->where('id', '!=', $excludeReservationId);
        }

        $reservationsByMaterial = $reservationsQuery->get()->groupBy('material_id');

        $ratePlansByMaterial = RatePlan::query()
            ->whereIn('material_id', $materialIds)
            ->effectiveOn($startDate)
            ->orderBy('period_type')
            ->orderBy('rate_amount')
            ->get()
            ->groupBy('material_id');

        return $collection->map(function (Material $material) use (
            $balances,
            $reservationsByMaterial,
            $ratePlansByMaterial,
            $startDate,
            $endDate,
        ): array {
            /** @var Collection<int, StockBalance> $materialBalances */
            $materialBalances = $balances->get($material->id, collect());

            $ownedRentable = (int) $materialBalances->sum('available_qty') + (int) $materialBalances->sum('out_qty');
            $damagedQty = (int) $materialBalances->sum('damaged_qty');
            $underRepairQty = (int) $materialBalances->sum('under_repair_qty');
            $lostQty = (int) $materialBalances->sum('lost_qty');

            /** @var Collection<int, StockReservation> $materialReservations */
            $materialReservations = $reservationsByMaterial->get($material->id, collect());

            $reservedOrOut = 0;
            $overlapRows = [];

            foreach ($materialReservations as $res) {
                $remaining = $res->unreturnedQty();
                if ($remaining <= 0) {
                    continue;
                }

                $reservedOrOut += $remaining;
                $overlapRows[] = [
                    'id' => $res->id,
                    'rental_order_id' => $res->rental_order_id,
                    'reference_code' => $res->reference_code ?: sprintf('RES-%d', $res->id),
                    'customer_name' => $res->customer?->name,
                    'job_site_name' => $res->jobSite?->site_name,
                    'location_code' => $res->location?->code,
                    'start_date' => $res->start_date?->format('Y-m-d'),
                    'end_date' => $res->end_date?->format('Y-m-d'),
                    'allocated_qty' => (int) $res->allocated_qty,
                    'returned_qty' => (int) $res->returned_qty,
                    'unreturned_qty' => $remaining,
                    'status' => $res->status,
                ];
            }

            $locationRows = $materialBalances
                ->filter(fn (StockBalance $b) => $b->location !== null)
                ->sortBy(fn (StockBalance $b) => $b->location->name)
                ->values()
                ->map(fn (StockBalance $b) => [
                    'location_id' => $b->location_id,
                    'location_code' => $b->location->code,
                    'location_name' => $b->location->name,
                    'available_qty' => (int) $b->available_qty + (int) $b->out_qty,
                    'in_yard_qty' => (int) $b->available_qty,
                    'out_qty' => (int) $b->out_qty,
                ])
                ->all();

            /** @var Collection<int, RatePlan> $materialRates */
            $materialRates = $ratePlansByMaterial->get($material->id, collect());

            $rateRows = $materialRates->map(fn (RatePlan $rp) => [
                'id' => $rp->id,
                'name' => $rp->name,
                'period_type' => $rp->period_type->value,
                'period_label' => $rp->period_type->label(),
                'custom_days' => $rp->custom_days,
                'rate_amount' => (float) $rp->rate_amount,
                'currency' => $rp->currency,
                'applicable_unit' => $rp->applicable_unit ?: $material->unit,
            ])->values()->all();

            return [
                'material' => [
                    'id' => $material->id,
                    'code' => $material->code,
                    'name' => $material->name,
                    'category' => $material->category,
                    'unit' => $material->unit,
                    'is_active' => $material->is_active,
                    'low_stock_threshold' => (int) $material->low_stock_threshold,
                ],
                'start_date' => $startDate,
                'end_date' => $endDate,
                'owned_total_rentable' => $ownedRentable,
                'reserved_or_out' => $reservedOrOut,
                'available_for_dates' => max(0, $ownedRentable - $reservedOrOut),
                'unavailable_breakdown' => [
                    'damaged_qty' => $damagedQty,
                    'under_repair_qty' => $underRepairQty,
                    'lost_qty' => $lostQty,
                ],
                'locations' => $locationRows,
                'overlapping_reservations' => $overlapRows,
                'rate_plans' => $rateRows,
            ];
        })->all();
    }
}
