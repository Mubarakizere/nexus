<?php

namespace App\Services;

use App\Enums\StockCondition;
use App\Enums\StockMovementType;
use App\Models\CompanySetting;
use App\Models\Location;
use App\Models\Material;
use App\Models\Purchase;
use App\Models\StockBalance;
use App\Models\StockMovement;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class StockService
{
    public function __construct(private readonly AuditLogger $auditLogger)
    {
    }

    /**
     * Receive purchased stock into NEXUS-owned available inventory.
     *
     * @param  array{
     *   reference_no?: string|null,
     *   supplier_id: int,
     *   location_id: int,
     *   purchase_date: string,
     *   currency?: string|null,
     *   notes?: string|null,
     *   items: list<array{material_id: int, quantity: int, unit_cost: float|int|string}>
     * }  $data
     */
    public function receivePurchase(array $data, User $actor, ?Request $request = null): Purchase
    {
        return DB::transaction(function () use ($data, $actor, $request): Purchase {
            $currency = strtoupper(trim((string) ($data['currency'] ?? CompanySetting::current()->currency)));
            $referenceNo = trim((string) ($data['reference_no'] ?? ''));

            if ($referenceNo === '') {
                $referenceNo = sprintf(
                    'PUR-%s-%s',
                    now()->format('Ymd'),
                    strtoupper(Str::random(4)),
                );
            }

            $purchase = Purchase::query()->create([
                'reference_no' => $referenceNo,
                'supplier_id' => $data['supplier_id'],
                'location_id' => $data['location_id'],
                'purchase_date' => $data['purchase_date'],
                'currency' => $currency,
                'total_cost' => 0,
                'notes' => $data['notes'] ?? null,
                'received_by' => $actor->id,
            ]);

            $totalCost = 0.0;

            foreach ($data['items'] as $item) {
                $quantity = (int) $item['quantity'];
                $unitCost = round((float) $item['unit_cost'], 2);
                $lineTotal = round($quantity * $unitCost, 2);
                $totalCost += $lineTotal;

                $purchase->items()->create([
                    'material_id' => $item['material_id'],
                    'quantity' => $quantity,
                    'unit_cost' => $unitCost,
                    'line_total' => $lineTotal,
                ]);

                $balance = $this->lockBalance((int) $item['material_id'], (int) $data['location_id']);
                $balance->increment('available_qty', $quantity);

                StockMovement::query()->create([
                    'material_id' => $item['material_id'],
                    'location_id' => $data['location_id'],
                    'source_type' => 'owned',
                    'movement_type' => StockMovementType::PurchaseIn,
                    'quantity' => $quantity,
                    'from_condition' => null,
                    'to_condition' => StockCondition::Available,
                    'reference_type' => 'Purchase',
                    'reference_id' => $purchase->id,
                    'reason' => sprintf('Purchase %s received', $purchase->reference_no),
                    'moved_at' => now(),
                    'created_by' => $actor->id,
                    'created_at' => now(),
                ]);
            }

            $purchase->update(['total_cost' => round($totalCost, 2)]);

            $this->auditLogger->log(
                action: 'purchase.received',
                summary: sprintf(
                    'Received purchase %s (%s %s).',
                    $purchase->reference_no,
                    number_format($purchase->total_cost, 2),
                    $purchase->currency,
                ),
                auditable: $purchase,
                newValues: [
                    'reference_no' => $purchase->reference_no,
                    'supplier_id' => $purchase->supplier_id,
                    'location_id' => $purchase->location_id,
                    'total_cost' => $purchase->total_cost,
                    'currency' => $purchase->currency,
                    'items_count' => count($data['items']),
                ],
                actor: $actor,
                request: $request,
            );

            return $purchase->load(['supplier', 'location', 'receiver:id,name,email', 'items.material']);
        });
    }

    /**
     * Record initial/opening owned stock at a yard location.
     */
    public function recordOpeningStock(
        Material $material,
        Location $location,
        StockCondition $condition,
        int $quantity,
        string $reason,
        User $actor,
        ?Request $request = null,
    ): StockBalance {
        if ($quantity <= 0) {
            throw ValidationException::withMessages([
                'quantity' => ['Quantity must be greater than zero.'],
            ]);
        }

        return DB::transaction(function () use ($material, $location, $condition, $quantity, $reason, $actor, $request): StockBalance {
            $balance = $this->lockBalance($material->id, $location->id);
            $column = $condition->column();
            $oldQty = (int) $balance->{$column};

            $balance->increment($column, $quantity);
            $balance->refresh();

            StockMovement::query()->create([
                'material_id' => $material->id,
                'location_id' => $location->id,
                'source_type' => 'owned',
                'movement_type' => StockMovementType::OpeningStock,
                'quantity' => $quantity,
                'from_condition' => null,
                'to_condition' => $condition,
                'reference_type' => 'Material',
                'reference_id' => $material->id,
                'reason' => $reason,
                'moved_at' => now(),
                'created_by' => $actor->id,
                'created_at' => now(),
            ]);

            $this->auditLogger->log(
                action: 'stock.opening_recorded',
                summary: sprintf(
                    'Added %d %s of %s (%s) at %s.',
                    $quantity,
                    $material->unit,
                    $material->name,
                    $condition->label(),
                    $location->name,
                ),
                auditable: $balance,
                oldValues: [$column => $oldQty],
                newValues: [$column => (int) $balance->{$column}, 'reason' => $reason],
                actor: $actor,
                request: $request,
            );

            return $balance->load(['material', 'location']);
        });
    }

    /**
     * Move owned stock between condition buckets within one location.
     */
    public function adjustCondition(
        Material $material,
        Location $location,
        StockCondition $from,
        StockCondition $to,
        int $quantity,
        string $reason,
        User $actor,
        ?Request $request = null,
    ): StockBalance {
        if ($from === $to) {
            throw ValidationException::withMessages([
                'to_condition' => ['Source and target conditions must be different.'],
            ]);
        }

        if ($quantity <= 0) {
            throw ValidationException::withMessages([
                'quantity' => ['Quantity must be greater than zero.'],
            ]);
        }

        return DB::transaction(function () use ($material, $location, $from, $to, $quantity, $reason, $actor, $request): StockBalance {
            $balance = $this->lockBalance($material->id, $location->id);
            $fromCol = $from->column();
            $toCol = $to->column();
            $currentFromQty = (int) $balance->{$fromCol};

            if ($currentFromQty < $quantity) {
                throw ValidationException::withMessages([
                    'quantity' => [
                        sprintf(
                            'Only %d %s units exist at %s.',
                            $currentFromQty,
                            strtolower($from->label()),
                            $location->name,
                        ),
                    ],
                ]);
            }

            $oldSnapshot = $balance->only(['available_qty', 'damaged_qty', 'under_repair_qty', 'lost_qty']);

            $balance->decrement($fromCol, $quantity);
            $balance->increment($toCol, $quantity);
            $balance->refresh();

            StockMovement::query()->create([
                'material_id' => $material->id,
                'location_id' => $location->id,
                'source_type' => 'owned',
                'movement_type' => StockMovementType::ConditionAdjustment,
                'quantity' => $quantity,
                'from_condition' => $from,
                'to_condition' => $to,
                'reference_type' => 'Material',
                'reference_id' => $material->id,
                'reason' => $reason,
                'moved_at' => now(),
                'created_by' => $actor->id,
                'created_at' => now(),
            ]);

            $this->auditLogger->log(
                action: 'stock.condition_adjusted',
                summary: sprintf(
                    'Moved %d %s of %s from %s to %s at %s.',
                    $quantity,
                    $material->unit,
                    $material->name,
                    $from->label(),
                    $to->label(),
                    $location->name,
                ),
                auditable: $balance,
                oldValues: $oldSnapshot,
                newValues: array_merge(
                    $balance->only(['available_qty', 'damaged_qty', 'under_repair_qty', 'lost_qty']),
                    ['reason' => $reason],
                ),
                actor: $actor,
                request: $request,
            );

            return $balance->load(['material', 'location']);
        });
    }

    /**
     * Transfer available owned stock from one yard location to another.
     *
     * @return array{from_balance: StockBalance, to_balance: StockBalance}
     */
    public function transferBetweenLocations(
        Material $material,
        Location $fromLocation,
        Location $toLocation,
        int $quantity,
        string $reason,
        User $actor,
        ?Request $request = null,
    ): array {
        if ($fromLocation->id === $toLocation->id) {
            throw ValidationException::withMessages([
                'to_location_id' => ['Destination location must differ from source location.'],
            ]);
        }

        if ($quantity <= 0) {
            throw ValidationException::withMessages([
                'quantity' => ['Quantity must be greater than zero.'],
            ]);
        }

        return DB::transaction(function () use ($material, $fromLocation, $toLocation, $quantity, $reason, $actor, $request): array {
            $orderedLocationIds = $fromLocation->id < $toLocation->id
                ? [$fromLocation->id, $toLocation->id]
                : [$toLocation->id, $fromLocation->id];

            $locked = [];
            foreach ($orderedLocationIds as $locId) {
                $locked[$locId] = $this->lockBalance($material->id, $locId);
            }

            $fromBalance = $locked[$fromLocation->id];
            $toBalance = $locked[$toLocation->id];

            if ((int) $fromBalance->available_qty < $quantity) {
                throw ValidationException::withMessages([
                    'quantity' => [
                        sprintf(
                            'Only %d available units at %s.',
                            (int) $fromBalance->available_qty,
                            $fromLocation->name,
                        ),
                    ],
                ]);
            }

            $fromBalance->decrement('available_qty', $quantity);
            $toBalance->increment('available_qty', $quantity);
            $fromBalance->refresh();
            $toBalance->refresh();

            $now = now();

            StockMovement::query()->create([
                'material_id' => $material->id,
                'location_id' => $fromLocation->id,
                'source_type' => 'owned',
                'movement_type' => StockMovementType::TransferOut,
                'quantity' => $quantity,
                'from_condition' => StockCondition::Available,
                'to_condition' => null,
                'reference_type' => 'Location',
                'reference_id' => $toLocation->id,
                'reason' => sprintf('Transferred to %s: %s', $toLocation->name, $reason),
                'moved_at' => $now,
                'created_by' => $actor->id,
                'created_at' => $now,
            ]);

            StockMovement::query()->create([
                'material_id' => $material->id,
                'location_id' => $toLocation->id,
                'source_type' => 'owned',
                'movement_type' => StockMovementType::TransferIn,
                'quantity' => $quantity,
                'from_condition' => null,
                'to_condition' => StockCondition::Available,
                'reference_type' => 'Location',
                'reference_id' => $fromLocation->id,
                'reason' => sprintf('Transferred from %s: %s', $fromLocation->name, $reason),
                'moved_at' => $now,
                'created_by' => $actor->id,
                'created_at' => $now,
            ]);

            $this->auditLogger->log(
                action: 'stock.transferred',
                summary: sprintf(
                    'Transferred %d %s of %s from %s to %s.',
                    $quantity,
                    $material->unit,
                    $material->name,
                    $fromLocation->name,
                    $toLocation->name,
                ),
                auditable: $material,
                newValues: [
                    'from_location_id' => $fromLocation->id,
                    'to_location_id' => $toLocation->id,
                    'quantity' => $quantity,
                    'reason' => $reason,
                ],
                actor: $actor,
                request: $request,
            );

            return [
                'from_balance' => $fromBalance->load(['material', 'location']),
                'to_balance' => $toBalance->load(['material', 'location']),
            ];
        });
    }

    private function lockBalance(int $materialId, int $locationId): StockBalance
    {
        $balance = StockBalance::query()->firstOrCreate(
            [
                'material_id' => $materialId,
                'location_id' => $locationId,
            ],
            [
                'available_qty' => 0,
                'damaged_qty' => 0,
                'under_repair_qty' => 0,
                'lost_qty' => 0,
            ],
        );

        return StockBalance::query()->whereKey($balance->id)->lockForUpdate()->firstOrFail();
    }
}
