<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class RepairTicket extends Model
{
    protected $fillable = [
        'ticket_number',
        'material_id',
        'location_id',
        'source_condition',
        'quantity',
        'repaired_qty',
        'scrapped_qty',
        'status',
        'vendor_name',
        'estimated_cost',
        'actual_cost',
        'currency',
        'opened_date',
        'expected_completion_date',
        'completed_date',
        'issue_description',
        'resolution_notes',
        'opened_by',
        'completed_by',
    ];

    protected function casts(): array
    {
        return [
            'quantity' => 'integer',
            'repaired_qty' => 'integer',
            'scrapped_qty' => 'integer',
            'estimated_cost' => 'float',
            'actual_cost' => 'float',
            'opened_date' => 'date:Y-m-d',
            'expected_completion_date' => 'date:Y-m-d',
            'completed_date' => 'date:Y-m-d',
        ];
    }

    public function material(): BelongsTo
    {
        return $this->belongsTo(Material::class);
    }

    public function location(): BelongsTo
    {
        return $this->belongsTo(Location::class);
    }

    public function opener(): BelongsTo
    {
        return $this->belongsTo(User::class, 'opened_by');
    }

    public function completer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'completed_by');
    }

    public function remainingQty(): int
    {
        return max(0, (int) $this->quantity - (int) $this->repaired_qty - (int) $this->scrapped_qty);
    }
}
