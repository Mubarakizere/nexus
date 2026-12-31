<?php

namespace App\Models;

use App\Enums\InvoiceStatus;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Invoice extends Model
{
    protected $fillable = [
        'invoice_number',
        'rental_order_id',
        'customer_id',
        'issue_date',
        'due_date',
        'subtotal',
        'late_fee',
        'delivery_charge',
        'repair_fee',
        'replacement_fee',
        'discount_amount',
        'tax_rate',
        'tax_amount',
        'deposit_applied',
        'total_amount',
        'paid_amount',
        'credit_amount',
        'balance_due',
        'currency',
        'status',
        'notes',
        'issued_by',
    ];

    protected function casts(): array
    {
        return [
            'issue_date' => 'date:Y-m-d',
            'due_date' => 'date:Y-m-d',
            'subtotal' => 'float',
            'late_fee' => 'float',
            'delivery_charge' => 'float',
            'repair_fee' => 'float',
            'replacement_fee' => 'float',
            'discount_amount' => 'float',
            'tax_rate' => 'float',
            'tax_amount' => 'float',
            'deposit_applied' => 'float',
            'total_amount' => 'float',
            'paid_amount' => 'float',
            'credit_amount' => 'float',
            'balance_due' => 'float',
            'status' => InvoiceStatus::class,
        ];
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

    public function items(): HasMany
    {
        return $this->hasMany(InvoiceItem::class)->orderBy('id');
    }

    public function payments(): HasMany
    {
        return $this->hasMany(Payment::class)->latest('payment_date')->latest('id');
    }

    public function creditNotes(): HasMany
    {
        return $this->hasMany(CreditNote::class)->latest('issue_date')->latest('id');
    }

    public function isEffectivelyOverdue(): bool
    {
        if ($this->balance_due <= 0 || $this->status === InvoiceStatus::Paid) {
            return false;
        }

        return $this->due_date !== null && $this->due_date->isBefore(today());
    }
}
