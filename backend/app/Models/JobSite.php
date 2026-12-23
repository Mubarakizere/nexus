<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class JobSite extends Model
{
    protected $fillable = [
        'customer_id',
        'site_name',
        'address',
        'site_contact',
        'phone',
        'delivery_notes',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
        ];
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function stockReservations(): HasMany
    {
        return $this->hasMany(StockReservation::class);
    }

    public function rentalOrders(): HasMany
    {
        return $this->hasMany(RentalOrder::class)->latest('id');
    }
}
