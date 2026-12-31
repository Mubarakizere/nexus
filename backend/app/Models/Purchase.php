<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Purchase extends Model
{
    protected $fillable = [
        'reference_no',
        'supplier_id',
        'location_id',
        'purchase_date',
        'currency',
        'total_cost',
        'paid_amount',
        'payment_status',
        'notes',
        'received_by',
    ];

    protected function casts(): array
    {
        return [
            'purchase_date' => 'date:Y-m-d',
            'total_cost' => 'float',
            'paid_amount' => 'float',
        ];
    }

    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    public function location(): BelongsTo
    {
        return $this->belongsTo(Location::class);
    }

    public function receiver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'received_by');
    }

    public function items(): HasMany
    {
        return $this->hasMany(PurchaseItem::class);
    }

    public function supplierPayments(): HasMany
    {
        return $this->hasMany(SupplierPayment::class)->latest('payment_date')->latest('id');
    }

    public function balanceDue(): float
    {
        return round(max(0.0, (float) $this->total_cost - (float) ($this->paid_amount ?? 0)), 2);
    }
}
