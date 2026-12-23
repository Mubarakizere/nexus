<?php

namespace App\Http\Resources;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * @mixin \App\Models\Material
 */
class MaterialResource extends JsonResource
{
    /**
     * @return array<string, mixed>
     */
    public function toArray(Request $request): array
    {
        $balances = $this->whenLoaded('stockBalances');
        $available = $balances ? (int) $balances->sum('available_qty') : (int) ($this->available_total ?? 0);
        $out = $balances ? (int) $balances->sum('out_qty') : (int) ($this->out_total ?? 0);
        $damaged = $balances ? (int) $balances->sum('damaged_qty') : (int) ($this->damaged_total ?? 0);
        $underRepair = $balances ? (int) $balances->sum('under_repair_qty') : (int) ($this->under_repair_total ?? 0);
        $lost = $balances ? (int) $balances->sum('lost_qty') : (int) ($this->lost_total ?? 0);

        return [
            'id' => $this->id,
            'code' => $this->code,
            'name' => $this->name,
            'category_id' => $this->category_id,
            'category' => $this->relationLoaded('materialCategory') && $this->materialCategory
                ? $this->materialCategory->name
                : $this->category,
            'specifications' => $this->specifications,
            'unit' => $this->unit,
            'weight_kg' => $this->weight_kg,
            'photo_path' => $this->photo_path,
            'photo_url' => $this->photo_path ? url('storage/'.$this->photo_path) : null,
            'low_stock_threshold' => (int) $this->low_stock_threshold,
            'replacement_value' => $this->replacement_value !== null ? (float) $this->replacement_value : null,
            'is_active' => (bool) $this->is_active,
            'stock_summary' => [
                'available_qty' => $available,
                'out_qty' => $out,
                'damaged_qty' => $damaged,
                'under_repair_qty' => $underRepair,
                'lost_qty' => $lost,
                'is_low_stock' => $this->is_active && $available <= (int) $this->low_stock_threshold,
            ],
            'created_at' => $this->created_at?->toISOString(),
            'updated_at' => $this->updated_at?->toISOString(),
        ];
    }
}
