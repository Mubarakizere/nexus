<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin \App\Models\Purchase
 */
class PurchaseResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'reference_no' => $this->reference_no,
            'purchase_date' => $this->purchase_date?->format('Y-m-d'),
            'currency' => $this->currency,
            'total_cost' => (float) $this->total_cost,
            'paid_amount' => (float) ($this->paid_amount ?? 0),
            'balance_due' => $this->balanceDue(),
            'payment_status' => $this->payment_status ?? 'unpaid',
            'notes' => $this->notes,
            'supplier' => $this->whenLoaded('supplier', fn () => [
                'id' => $this->supplier->id,
                'name' => $this->supplier->name,
                'phone' => $this->supplier->phone,
            ]),
            'location' => $this->whenLoaded('location', fn () => [
                'id' => $this->location->id,
                'code' => $this->location->code,
                'name' => $this->location->name,
            ]),
            'receiver' => $this->whenLoaded('receiver', fn () => [
                'id' => $this->receiver->id,
                'name' => $this->receiver->name,
                'email' => $this->receiver->email,
            ]),
            'items' => $this->whenLoaded('items', fn () => $this->items->map(fn ($item) => [
                'id' => $item->id,
                'material_id' => $item->material_id,
                'material' => $item->relationLoaded('material') ? [
                    'id' => $item->material->id,
                    'code' => $item->material->code,
                    'name' => $item->material->name,
                    'unit' => $item->material->unit,
                ] : null,
                'quantity' => (int) $item->quantity,
                'unit_cost' => (float) $item->unit_cost,
                'line_total' => (float) $item->line_total,
            ])->values()),
            'created_at' => $this->created_at?->toISOString(),
        ];
    }
}
