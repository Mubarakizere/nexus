<?php

namespace App\Models;

use App\Enums\StockCondition;
use App\Enums\StockMovementType;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class StockMovement extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'material_id',
        'location_id',
        'source_type',
        'movement_type',
        'quantity',
        'from_condition',
        'to_condition',
        'reference_type',
        'reference_id',
        'reason',
        'moved_at',
        'created_by',
        'created_at',
    ];

    protected function casts(): array
    {
        return [
            'quantity' => 'integer',
            'movement_type' => StockMovementType::class,
            'from_condition' => StockCondition::class,
            'to_condition' => StockCondition::class,
            'moved_at' => 'datetime',
            'created_at' => 'datetime',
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

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
