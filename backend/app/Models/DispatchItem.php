<?php

namespace App\Models;

use App\Enums\AllocationSourceType;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class DispatchItem extends Model
{
    protected $fillable = [
        'dispatch_id',
        'rental_order_item_id',
        'order_allocation_id',
        'material_id',
        'source_type',
        'location_id',
        'supplier_id',
        'quantity',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'source_type' => AllocationSourceType::class,
            'quantity' => 'integer',
        ];
    }

    public function dispatch(): BelongsTo
    {
        return $this->belongsTo(Dispatch::class);
    }

    public function orderItem(): BelongsTo
    {
        return $this->belongsTo(RentalOrderItem::class, 'rental_order_item_id');
    }

    public function allocation(): BelongsTo
    {
        return $this->belongsTo(OrderAllocation::class, 'order_allocation_id');
    }

    public function material(): BelongsTo
    {
        return $this->belongsTo(Material::class);
    }

    public function location(): BelongsTo
    {
        return $this->belongsTo(Location::class);
    }

    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }
}
