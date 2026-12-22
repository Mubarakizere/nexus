<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class StockReservation extends Model
{
    public const ACTIVE_STATUSES = [
        'confirmed',
        'dispatched',
        'partially_returned',
    ];

    protected $fillable = [
        'material_id',
        'location_id',
        'customer_id',
        'job_site_id',
        'rental_order_id',
        'reference_code',
        'start_date',
        'end_date',
        'allocated_qty',
        'returned_qty',
        'status',
        'notes',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'start_date' => 'date:Y-m-d',
            'end_date' => 'date:Y-m-d',
            'allocated_qty' => 'integer',
            'returned_qty' => 'integer',
        ];
    }

    public function unreturnedQty(): int
    {
        return max(0, (int) $this->allocated_qty - (int) $this->returned_qty);
    }

    public function material(): BelongsTo
    {
        return $this->belongsTo(Material::class);
    }

    public function location(): BelongsTo
    {
        return $this->belongsTo(Location::class);
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function jobSite(): BelongsTo
    {
        return $this->belongsTo(JobSite::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
