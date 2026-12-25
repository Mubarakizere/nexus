<?php

namespace App\Models;

use App\Enums\AllocationSourceType;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ReturnInspectionItem extends Model
{
    protected $fillable = [
        'return_inspection_id',
        'rental_order_item_id',
        'order_allocation_id',
        'material_id',
        'source_type',
        'location_id',
        'supplier_id',
        'returned_good_qty',
        'damaged_qty',
        'under_repair_qty',
        'lost_qty',
        'repair_fee',
        'replacement_fee',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'source_type' => AllocationSourceType::class,
            'returned_good_qty' => 'integer',
            'damaged_qty' => 'integer',
            'under_repair_qty' => 'integer',
            'lost_qty' => 'integer',
            'repair_fee' => 'float',
            'replacement_fee' => 'float',
        ];
    }

    public function inspection(): BelongsTo
    {
        return $this->belongsTo(ReturnInspection::class, 'return_inspection_id');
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

    public function totalAccountedQty(): int
    {
        return (int) $this->returned_good_qty
            + (int) $this->damaged_qty
            + (int) $this->under_repair_qty
            + (int) $this->lost_qty;
    }
}
