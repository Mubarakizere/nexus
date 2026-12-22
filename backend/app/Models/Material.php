<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Material extends Model
{
    protected $fillable = [
        'code',
        'name',
        'category',
        'specifications',
        'unit',
        'weight_kg',
        'photo_path',
        'low_stock_threshold',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'weight_kg' => 'float',
            'low_stock_threshold' => 'integer',
            'is_active' => 'boolean',
        ];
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
}
