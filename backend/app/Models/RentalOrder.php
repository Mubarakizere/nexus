<?php

namespace App\Models;

use App\Enums\RatePeriodType;
use App\Enums\RentalOrderStatus;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class RentalOrder extends Model
{
    protected $fillable = [
        'order_number',
        'proforma_number',
        'proforma_issued_at',
        'packlist_number',
        'packlist_issued_at',
        'customer_id',
        'job_site_id',
        'start_date',
        'expected_return_date',
        'return_due_date',
        'status',
        'is_extension',
        'parent_order_id',
        'rate_period_type',
        'custom_days',
        'fixed_rate_override',
        'currency',
        'delivery_charge',
        'deposit_amount',
        'discount_amount',
        'tax_rate',
        'subtotal',
        'tax_amount',
        'total_amount',
        'is_mixed_source',
        'notes',
        'created_by',
        'confirmed_by',
        'confirmed_at',
        'cancelled_by',
        'cancelled_at',
    ];

    protected function casts(): array
    {
        return [
            'start_date' => 'date:Y-m-d',
            'expected_return_date' => 'date:Y-m-d',
            'return_due_date' => 'date:Y-m-d',
            'status' => RentalOrderStatus::class,
            'is_extension' => 'boolean',
            'rate_period_type' => RatePeriodType::class,
            'custom_days' => 'integer',
            'fixed_rate_override' => 'float',
            'delivery_charge' => 'float',
            'deposit_amount' => 'float',
            'discount_amount' => 'float',
            'tax_rate' => 'float',
            'subtotal' => 'float',
            'tax_amount' => 'float',
            'total_amount' => 'float',
            'is_mixed_source' => 'boolean',
            'confirmed_at' => 'datetime',
            'cancelled_at' => 'datetime',
            'proforma_issued_at' => 'datetime',
            'packlist_issued_at' => 'datetime',
        ];
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function jobSite(): BelongsTo
    {
        return $this->belongsTo(JobSite::class);
    }

    public function parentOrder(): BelongsTo
    {
        return $this->belongsTo(self::class, 'parent_order_id');
    }

    public function items(): HasMany
    {
        return $this->hasMany(RentalOrderItem::class)->orderBy('id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function confirmer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'confirmed_by');
    }

    public function canceller(): BelongsTo
    {
        return $this->belongsTo(User::class, 'cancelled_by');
    }

    public function stockReservations(): HasMany
    {
        return $this->hasMany(StockReservation::class, 'rental_order_id');
    }

    public function dispatches(): HasMany
    {
        return $this->hasMany(Dispatch::class)->latest('id');
    }

    public function returnInspections(): HasMany
    {
        return $this->hasMany(ReturnInspection::class)->latest('id');
    }

    public function invoices(): HasMany
    {
        return $this->hasMany(Invoice::class)->latest('id');
    }
}
