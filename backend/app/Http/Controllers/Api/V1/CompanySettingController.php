<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\CompanySetting;
use App\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class CompanySettingController extends Controller
{
    public function __construct(private readonly AuditLogger $auditLogger)
    {
    }

    public function show(): JsonResponse
    {
        return response()->json([
            'company_settings' => CompanySetting::current()->load('updater:id,name,email'),
        ]);
    }

    public function update(Request $request): JsonResponse
    {
        $settings = CompanySetting::current();

        $validated = $request->validate([
            'company_name' => ['required', 'string', 'max:255'],
            'legal_name' => ['nullable', 'string', 'max:255'],
            'email' => ['nullable', 'email', 'max:255'],
            'phone' => ['nullable', 'string', 'max:40'],
            'address' => ['nullable', 'string', 'max:1000'],
            'tax_id' => ['nullable', 'string', 'max:60'],
            'currency' => ['required', 'string', 'max:10'],
            'tax_rate' => ['required', 'numeric', 'min:0', 'max:100'],
            'order_prefix' => ['required', 'string', 'max:20'],
            'proforma_prefix' => ['required', 'string', 'max:20'],
            'packlist_prefix' => ['required', 'string', 'max:20'],
            'delivery_note_prefix' => ['required', 'string', 'max:20'],
            'return_prefix' => ['required', 'string', 'max:20'],
            'invoice_prefix' => ['required', 'string', 'max:20'],
            'receipt_prefix' => ['required', 'string', 'max:20'],
            'reservation_trigger' => ['required', Rule::in(['confirmed', 'proforma', 'manual'])],
            'custom_rate_mode' => ['required', Rule::in(['prorated_days', 'fixed_override', 'both'])],
            'allow_direct_supplier_delivery' => ['required', 'boolean'],
            'default_payment_terms_days' => ['required', 'integer', 'min:0', 'max:365'],
            'document_footer_notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $validated['currency'] = strtoupper(trim($validated['currency']));
        $oldValues = $settings->only(array_keys($validated));

        $settings->fill($validated);
        $settings->updated_by = $request->user()->id;
        $settings->save();

        $newValues = $settings->only(array_keys($validated));

        $this->auditLogger->log(
            action: 'company_settings.updated',
            summary: 'Updated company profile, numbering prefixes, and operating rules.',
            auditable: $settings,
            oldValues: $oldValues,
            newValues: $newValues,
            request: $request,
        );

        return response()->json([
            'message' => 'Company settings updated.',
            'company_settings' => $settings->fresh()->load('updater:id,name,email'),
        ]);
    }
}
