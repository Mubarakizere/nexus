<?php

namespace App\Http\Resources;

use App\Models\ReturnInspection;
use App\Models\ReturnInspectionItem;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin ReturnInspection */
class ReturnInspectionResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $loadedItems = $this->relationLoaded('items');
        $totalReturnedQty = $loadedItems
            ? $this->items->sum(fn (ReturnInspectionItem $ri) => $ri->totalAccountedQty())
            : (int) ($this->total_returned_units ?? 0);

        return [
            'id' => $this->id,
            'rental_order_id' => $this->rental_order_id,
            'order_number' => $this->whenLoaded('rentalOrder', fn () => $this->rentalOrder?->order_number),
            'customer_name' => $this->whenLoaded('rentalOrder', fn () => $this->rentalOrder?->customer?->name),
            'return_number' => $this->return_number,
            'return_date' => $this->return_date?->format('Y-m-d'),
            'total_repair_fee' => (float) $this->total_repair_fee,
            'total_replacement_fee' => (float) $this->total_replacement_fee,
            'total_returned_units' => (int) $totalReturnedQty,
            'good_units' => $loadedItems ? (int) $this->items->sum('returned_good_qty') : null,
            'damaged_units' => $loadedItems ? (int) $this->items->sum('damaged_qty') : null,
            'under_repair_units' => $loadedItems ? (int) $this->items->sum('under_repair_qty') : null,
            'lost_units' => $loadedItems ? (int) $this->items->sum('lost_qty') : null,
            'notes' => $this->notes,
            'inspector' => $this->whenLoaded('inspector', fn () => $this->inspector ? [
                'id' => $this->inspector->id,
                'name' => $this->inspector->name,
                'email' => $this->inspector->email,
            ] : null),
            'items' => $this->whenLoaded('items', fn () => $this->items->map(fn (ReturnInspectionItem $ri) => [
                'id' => $ri->id,
                'rental_order_item_id' => $ri->rental_order_item_id,
                'order_allocation_id' => $ri->order_allocation_id,
                'material_id' => $ri->material_id,
                'material' => $ri->relationLoaded('material') && $ri->material ? [
                    'id' => $ri->material->id,
                    'code' => $ri->material->code,
                    'name' => $ri->material->name,
                    'unit' => $ri->material->unit,
                    'replacement_value' => $ri->material->replacement_value,
                ] : null,
                'source_type' => $ri->source_type->value,
                'source_label' => $ri->source_type->label(),
                'location_id' => $ri->location_id,
                'location' => $ri->relationLoaded('location') && $ri->location ? [
                    'id' => $ri->location->id,
                    'code' => $ri->location->code,
                    'name' => $ri->location->name,
                ] : null,
                'supplier_id' => $ri->supplier_id,
                'supplier' => $ri->relationLoaded('supplier') && $ri->supplier ? [
                    'id' => $ri->supplier->id,
                    'name' => $ri->supplier->name,
                ] : null,
                'returned_good_qty' => (int) $ri->returned_good_qty,
                'damaged_qty' => (int) $ri->damaged_qty,
                'under_repair_qty' => (int) $ri->under_repair_qty,
                'lost_qty' => (int) $ri->lost_qty,
                'total_accounted_qty' => $ri->totalAccountedQty(),
                'repair_fee' => (float) $ri->repair_fee,
                'replacement_fee' => (float) $ri->replacement_fee,
                'notes' => $ri->notes,
            ])->values()->all()),
            'created_at' => $this->created_at?->toISOString(),
        ];
    }
}
