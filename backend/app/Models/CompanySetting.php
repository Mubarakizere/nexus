<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Casts\Attribute;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CompanySetting extends Model
{
    /**
     * @var list<string>
     */
    protected $appends = [
        'logo_url',
        'stamp_url',
        'signature_url',
    ];

    protected $fillable = [
        'company_name',
        'legal_name',
        'email',
        'phone',
        'address',
        'authorized_signatory_name',
        'authorized_signatory_phone',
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
        'payment_accounts',
        'agreement_clauses',
        'document_footer_notes',
        'company_logo_path',
        'company_stamp_path',
        'authorized_signature_path',
        'updated_by',
    ];

    protected function casts(): array
    {
        return [
            'tax_rate' => 'float',
            'allow_direct_supplier_delivery' => 'boolean',
            'default_payment_terms_days' => 'integer',
            'payment_accounts' => 'array',
            'agreement_clauses' => 'array',
        ];
    }

    protected function logoUrl(): Attribute
    {
        return Attribute::get(fn () => $this->company_logo_path ? url('storage/'.$this->company_logo_path) : null);
    }

    protected function stampUrl(): Attribute
    {
        return Attribute::get(fn () => $this->company_stamp_path ? url('storage/'.$this->company_stamp_path) : null);
    }

    protected function signatureUrl(): Attribute
    {
        return Attribute::get(fn () => $this->authorized_signature_path ? url('storage/'.$this->authorized_signature_path) : null);
    }

    /**
     * @return array{transport_clause: string, extension_clause: string, loss_clause: string}
     */
    public static function defaultAgreementClauses(): array
    {
        return [
            'transport_clause' => "Transport and keeping scaffold clean and safe is the tenant's responsibility. Owner covers transport only if included in agreed charges.",
            'extension_clause' => 'Extended time period will be billed additionally based on daily rates stated on this agreement.',
            'loss_clause' => 'In case any item listed for rental is lost or unreturned, the tenant pays full replacement price as stated below.',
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
            'payment_accounts' => [],
            'agreement_clauses' => self::defaultAgreementClauses(),
        ]);
    }
}
