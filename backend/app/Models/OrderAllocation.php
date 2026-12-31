<?php

namespace App\Models;

use App\Enums\AllocationSourceType;
use App\Enums\SupplierDeliveryMode;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class OrderAllocation extends Model
{
    protected $fillable = [
        'rental_order_item_id',
        'source_type',
        'location_id',
        'supplier_id',
        'allocated_qty',
        'dispatched_qty',
        'returned_qty',
        'supplier_returned_qty',
        'supplier_unit_cost',
        'supplier_total_cost',
        'supplier_return_due_date',
        'delivery_mode',
        'supplier_status',
        'supplier_returned_at',
        'supplier_return_notes',
        'notes',
    ];

    protected function casts(): array
    {
        return [
            'source_type' => AllocationSourceType::class,
            'delivery_mode' => SupplierDeliveryMode::class,
            'allocated_qty' => 'integer',
            'dispatched_qty' => 'integer',
            'returned_qty' => 'integer',
            'supplier_returned_qty' => 'integer',
            'supplier_unit_cost' => 'float',
            'supplier_total_cost' => 'float',
            'supplier_return_due_date' => 'date:Y-m-d',
            'supplier_returned_at' => 'datetime',
        ];
    }

    public function orderItem(): BelongsTo
    {
        return $this->belongsTo(RentalOrderItem::class, 'rental_order_item_id');
    }

    public function location(): BelongsTo
    {
        return $this->belongsTo(Location::class);
    }

    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    public function dispatchItems(): HasMany
    {
        return $this->hasMany(DispatchItem::class);
    }

    public function supplierPayments(): HasMany
    {
        return $this->hasMany(SupplierPayment::class)->latest('payment_date')->latest('id');
    }

    public function remainingToDispatchQty(): int
    {
        return max(0, (int) $this->allocated_qty - (int) $this->dispatched_qty);
    }

    public function remainingToReturnQty(): int
    {
        return max(0, (int) $this->dispatched_qty - (int) $this->returned_qty);
    }

    public function remainingSupplierReturnQty(): int
    {
        if ($this->source_type !== AllocationSourceType::Supplier) {
            return 0;
        }

        return max(0, (int) $this->dispatched_qty - (int) $this->supplier_returned_qty);
    }
}
