<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class StockBalance extends Model
{
    protected $fillable = [
        'material_id',
        'location_id',
        'available_qty',
        'out_qty',
        'damaged_qty',
        'under_repair_qty',
        'lost_qty',
    ];

    protected function casts(): array
    {
        return [
            'available_qty' => 'integer',
            'out_qty' => 'integer',
            'damaged_qty' => 'integer',
            'under_repair_qty' => 'integer',
            'lost_qty' => 'integer',
        ];
    }

    public function material(): BelongsTo
    {
        return $this->belongsTo(Material::class);
    }

    public function location(): BelongsTo
    {
        return $this->belongsTo(Location::class);
    }
}
