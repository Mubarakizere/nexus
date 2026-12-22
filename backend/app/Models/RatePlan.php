<?php

namespace App\Models;

use App\Enums\RatePeriodType;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class RatePlan extends Model
{
    protected $fillable = [
        'material_id',
        'name',
        'period_type',
        'custom_days',
        'rate_amount',
        'currency',
        'effective_from',
        'effective_to',
        'applicable_unit',
        'is_active',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'period_type' => RatePeriodType::class,
            'custom_days' => 'integer',
            'rate_amount' => 'float',
            'effective_from' => 'date:Y-m-d',
            'effective_to' => 'date:Y-m-d',
            'is_active' => 'boolean',
        ];
    }

    public function material(): BelongsTo
    {
        return $this->belongsTo(Material::class);
    }

    public function scopeEffectiveOn(Builder $query, string $date): Builder
    {
        return $query
            ->where('is_active', true)
            ->where(fn (Builder $q) => $q->whereNull('effective_from')->orWhereDate('effective_from', '<=', $date))
            ->where(fn (Builder $q) => $q->whereNull('effective_to')->orWhereDate('effective_to', '>=', $date));
    }
}
