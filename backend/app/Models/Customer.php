<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Customer extends Model
{
    protected $fillable = [
        'name',
        'contact_person',
        'phone',
        'email',
        'billing_address',
        'tax_id',
        'notes',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
        ];
    }

    public function jobSites(): HasMany
    {
        return $this->hasMany(JobSite::class)->orderBy('site_name');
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
