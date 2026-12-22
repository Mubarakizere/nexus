<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CompanySetting extends Model
{
    protected $fillable = [
        'company_name',
        'legal_name',
        'email',
        'phone',
        'address',
        'tax_id',
        'currency',
        'tax_rate',
        'order_prefix',
        'proforma_prefix',
        'packlist_prefix',
        'delivery_note_prefix',
        'return_prefix',
        'invoice_prefix',
        'receipt_prefix',
        'reservation_trigger',
        'custom_rate_mode',
        'allow_direct_supplier_delivery',
        'default_payment_terms_days',
        'document_footer_notes',
        'updated_by',
    ];

    protected function casts(): array
    {
        return [
            'tax_rate' => 'float',
            'allow_direct_supplier_delivery' => 'boolean',
            'default_payment_terms_days' => 'integer',
        ];
    }

    public function updater(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }

    /**
     * Return the active company settings row, initializing defaults if missing.
     */
    public static function current(): self
    {
        return self::query()->first() ?? self::query()->create([
            'company_name' => 'NEXUS Frame Management',
            'currency' => 'RWF',
            'tax_rate' => 0,
            'order_prefix' => 'ORD-',
            'proforma_prefix' => 'PF-',
            'packlist_prefix' => 'PK-',
            'delivery_note_prefix' => 'DN-',
            'return_prefix' => 'RET-',
            'invoice_prefix' => 'INV-',
            'receipt_prefix' => 'REC-',
            'reservation_trigger' => 'confirmed',
            'custom_rate_mode' => 'both',
            'allow_direct_supplier_delivery' => true,
            'default_payment_terms_days' => 14,
        ]);
    }
}
