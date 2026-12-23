<?php

namespace App\Models;

use App\Enums\RatePeriodType;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class RentalOrderItem extends Model
{
    protected $fillable = [
        'rental_order_id',
        'material_id',
        'requested_qty',
        'rate_plan_id',
        'rate_period_type',
        'unit_rate',
        'duration_days',
        'billing_units',
        'calculation_summary',
        'line_subtotal',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'requested_qty' => 'integer',
            'rate_period_type' => RatePeriodType::class,
            'unit_rate' => 'float',
            'duration_days' => 'integer',
            'billing_units' => 'float',
            'line_subtotal' => 'float',
        ];
    }

    public function rentalOrder(): BelongsTo
    {
        return $this->belongsTo(RentalOrder::class);
    }

    public function material(): BelongsTo
    {
        return $this->belongsTo(Material::class);
    }

    public function ratePlan(): BelongsTo
    {
        return $this->belongsTo(RatePlan::class);
    }

    public function allocations(): HasMany
    {
        return $this->hasMany(OrderAllocation::class)->orderBy('id');
    }
}
