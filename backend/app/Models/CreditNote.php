<?php

namespace App\Models;

use App\Enums\PaymentMethod;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CreditNote extends Model
{
    public const TYPE_CREDIT_NOTE = 'credit_note';
    public const TYPE_DEPOSIT_REFUND = 'deposit_refund';

    protected $fillable = [
        'credit_note_number',
        'type',
        'invoice_id',
        'rental_order_id',
        'customer_id',
        'issue_date',
        'amount',
        'currency',
        'refund_method',
        'reference_no',
        'reason',
        'notes',
        'issued_by',
    ];

    protected function casts(): array
    {
        return [
            'issue_date' => 'date:Y-m-d',
            'amount' => 'float',
            'refund_method' => PaymentMethod::class,
        ];
    }

    public function invoice(): BelongsTo
    {
        return $this->belongsTo(Invoice::class);
    }

    public function rentalOrder(): BelongsTo
    {
        return $this->belongsTo(RentalOrder::class);
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function issuer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'issued_by');
    }
}
