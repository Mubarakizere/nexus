<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ReturnInspection extends Model
{
    protected $fillable = [
        'rental_order_id',
        'return_number',
        'return_date',
        'total_repair_fee',
        'total_replacement_fee',
        'notes',
        'inspected_by',
    ];

    protected function casts(): array
    {
        return [
            'return_date' => 'date:Y-m-d',
            'total_repair_fee' => 'float',
            'total_replacement_fee' => 'float',
        ];
    }

    public function rentalOrder(): BelongsTo
    {
        return $this->belongsTo(RentalOrder::class);
    }

    public function inspector(): BelongsTo
    {
        return $this->belongsTo(User::class, 'inspected_by');
    }

    public function items(): HasMany
    {
        return $this->hasMany(ReturnInspectionItem::class)->orderBy('id');
    }
}
