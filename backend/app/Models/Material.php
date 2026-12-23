<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Material extends Model
{
    protected $fillable = [
        'code',
        'name',
        'category_id',
        'category',
        'specifications',
        'unit',
        'weight_kg',
        'photo_path',
        'low_stock_threshold',
        'replacement_value',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'weight_kg' => 'float',
            'low_stock_threshold' => 'integer',
            'replacement_value' => 'float',
            'is_active' => 'boolean',
        ];
    }

    public function materialCategory(): BelongsTo
    {
        return $this->belongsTo(MaterialCategory::class, 'category_id');
    }

    public function stockBalances(): HasMany
    {
        return $this->hasMany(StockBalance::class);
    }

    public function stockMovements(): HasMany
    {
        return $this->hasMany(StockMovement::class);
    }

    public function purchaseItems(): HasMany
    {
        return $this->hasMany(PurchaseItem::class);
    }

    public function ratePlans(): HasMany
    {
        return $this->hasMany(RatePlan::class);
    }

    public function stockReservations(): HasMany
    {
        return $this->hasMany(StockReservation::class);
    }

    public function rentalOrderItems(): HasMany
    {
        return $this->hasMany(RentalOrderItem::class);
    }
}
