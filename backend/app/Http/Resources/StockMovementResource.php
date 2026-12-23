<?php

namespace App\Http\Resources;

use App\Enums\StockCondition;
use App\Enums\StockMovementType;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin \App\Models\StockMovement
 */
class StockMovementResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $movementType = $this->movement_type instanceof StockMovementType
            ? $this->movement_type
            : StockMovementType::tryFrom((string) $this->movement_type);

        $fromCondition = $this->from_condition instanceof StockCondition
            ? $this->from_condition
            : ($this->from_condition ? StockCondition::tryFrom((string) $this->from_condition) : null);

        $toCondition = $this->to_condition instanceof StockCondition
            ? $this->to_condition
            : ($this->to_condition ? StockCondition::tryFrom((string) $this->to_condition) : null);

        return [
            'id' => $this->id,
            'material' => $this->whenLoaded('material', fn () => [
                'id' => $this->material->id,
                'code' => $this->material->code,
                'name' => $this->material->name,
                'unit' => $this->material->unit,
            ]),
            'location' => $this->whenLoaded('location', fn () => $this->location ? [
                'id' => $this->location->id,
                'code' => $this->location->code,
                'name' => $this->location->name,
            ] : null),
            'source_type' => $this->source_type,
            'movement_type' => $movementType?->value ?? (string) $this->movement_type,
            'movement_label' => $movementType?->label() ?? (string) $this->movement_type,
            'quantity' => (int) $this->quantity,
            'from_condition' => $fromCondition?->value,
            'from_condition_label' => $fromCondition?->label(),
            'to_condition' => $toCondition?->value,
            'to_condition_label' => $toCondition?->label(),
            'reference_type' => $this->reference_type,
            'reference_id' => $this->reference_id,
            'reason' => $this->reason,
            'moved_at' => $this->moved_at?->toISOString(),
            'actor' => $this->whenLoaded('creator', fn () => $this->creator ? [
                'id' => $this->creator->id,
                'name' => $this->creator->name,
                'email' => $this->creator->email,
            ] : null),
        ];
    }
}
