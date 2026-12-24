<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Dispatch extends Model
{
    protected $fillable = [
        'rental_order_id',
        'dispatch_number',
        'delivery_note_number',
        'dispatch_date',
        'destination',
        'project_plot_no',
        'driver_name',
        'driver_phone',
        'vehicle_plate',
        'receiver_name',
        'receiver_signature_path',
        'notes',
        'dispatched_by',
    ];

    protected function casts(): array
    {
        return [
            'dispatch_date' => 'date:Y-m-d',
        ];
    }

    public function rentalOrder(): BelongsTo
    {
        return $this->belongsTo(RentalOrder::class);
    }

    public function dispatcher(): BelongsTo
    {
        return $this->belongsTo(User::class, 'dispatched_by');
    }

    public function items(): HasMany
    {
        return $this->hasMany(DispatchItem::class)->orderBy('id');
    }
}
