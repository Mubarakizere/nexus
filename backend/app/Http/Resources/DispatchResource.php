<?php

namespace App\Http\Resources;

use App\Models\Dispatch;
use App\Models\DispatchItem;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/** @mixin Dispatch */
class DispatchResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $items = $this->whenLoaded('items');
        $totalUnits = $items ? (int) $this->items->sum('quantity') : (int) ($this->total_units ?? 0);

        return [
            'id' => $this->id,
            'rental_order_id' => $this->rental_order_id,
            'order_number' => $this->whenLoaded('rentalOrder', fn () => $this->rentalOrder?->order_number),
            'customer_name' => $this->whenLoaded('rentalOrder', fn () => $this->rentalOrder?->customer?->name),
            'dispatch_number' => $this->dispatch_number,
            'delivery_note_number' => $this->delivery_note_number,
            'dispatch_date' => $this->dispatch_date?->format('Y-m-d'),
            'destination' => $this->destination,
            'project_plot_no' => $this->project_plot_no,
            'driver_name' => $this->driver_name,
            'driver_phone' => $this->driver_phone,
            'vehicle_plate' => $this->vehicle_plate,
            'receiver_name' => $this->receiver_name,
            'receiver_signature_url' => $this->receiver_signature_path ? url('storage/'.$this->receiver_signature_path) : null,
            'notes' => $this->notes,
            'total_units' => $totalUnits,
            'dispatcher' => $this->whenLoaded('dispatcher', fn () => $this->dispatcher ? [
                'id' => $this->dispatcher->id,
                'name' => $this->dispatcher->name,
                'email' => $this->dispatcher->email,
            ] : null),
            'items' => $this->whenLoaded('items', fn () => $this->items->map(fn (DispatchItem $di) => [
                'id' => $di->id,
                'rental_order_item_id' => $di->rental_order_item_id,
                'order_allocation_id' => $di->order_allocation_id,
                'material_id' => $di->material_id,
                'material' => $di->relationLoaded('material') && $di->material ? [
                    'id' => $di->material->id,
                    'code' => $di->material->code,
                    'name' => $di->material->name,
                    'unit' => $di->material->unit,
                ] : null,
                'source_type' => $di->source_type->value,
                'source_label' => $di->source_type->label(),
                'location_id' => $di->location_id,
                'location' => $di->relationLoaded('location') && $di->location ? [
                    'id' => $di->location->id,
                    'code' => $di->location->code,
                    'name' => $di->location->name,
                ] : null,
                'supplier_id' => $di->supplier_id,
                'supplier' => $di->relationLoaded('supplier') && $di->supplier ? [
                    'id' => $di->supplier->id,
                    'name' => $di->supplier->name,
                ] : null,
                'quantity' => (int) $di->quantity,
                'notes' => $di->notes,
            ])->values()->all()),
            'created_at' => $this->created_at?->toISOString(),
        ];
    }
}
