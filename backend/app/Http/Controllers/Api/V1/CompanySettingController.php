<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\CompanySetting;
use App\Services\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class CompanySettingController extends Controller
{
    public function __construct(private readonly AuditLogger $auditLogger)
    {
    }

    public function show(): JsonResponse
    {
        $settings = CompanySetting::current()->load('updater:id,name,email');

        if (! $settings->agreement_clauses) {
            $settings->agreement_clauses = CompanySetting::defaultAgreementClauses();
        }
        if ($settings->payment_accounts === null) {
            $settings->payment_accounts = [];
        }

        return response()->json([
            'company_settings' => $settings,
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
            'authorized_signatory_name' => ['nullable', 'string', 'max:120'],
            'authorized_signatory_phone' => ['nullable', 'string', 'max:40'],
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
            'payment_accounts' => ['nullable', 'array', 'max:10'],
            'payment_accounts.*.id' => ['nullable', 'string', 'max:40'],
            'payment_accounts.*.channel' => ['required', 'string', 'max:80'],
            'payment_accounts.*.account_number' => ['required', 'string', 'max:100'],
            'payment_accounts.*.account_name' => ['required', 'string', 'max:120'],
            'agreement_clauses' => ['nullable', 'array'],
            'agreement_clauses.transport_clause' => ['nullable', 'string', 'max:1000'],
            'agreement_clauses.extension_clause' => ['nullable', 'string', 'max:1000'],
            'agreement_clauses.loss_clause' => ['nullable', 'string', 'max:1000'],
            'document_footer_notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $validated['currency'] = strtoupper(trim($validated['currency']));

        if (isset($validated['payment_accounts']) && is_array($validated['payment_accounts'])) {
            $validated['payment_accounts'] = array_values(array_map(
                fn (array $acc) => [
                    'id' => ! empty($acc['id']) ? (string) $acc['id'] : (string) Str::uuid(),
                    'channel' => trim($acc['channel']),
                    'account_number' => trim($acc['account_number']),
                    'account_name' => trim($acc['account_name']),
                ],
                $validated['payment_accounts'],
            ));
        }

        if (isset($validated['agreement_clauses']) && is_array($validated['agreement_clauses'])) {
            $defaults = CompanySetting::defaultAgreementClauses();
            $validated['agreement_clauses'] = [
                'transport_clause' => trim((string) ($validated['agreement_clauses']['transport_clause'] ?? '')) ?: $defaults['transport_clause'],
                'extension_clause' => trim((string) ($validated['agreement_clauses']['extension_clause'] ?? '')) ?: $defaults['extension_clause'],
                'loss_clause' => trim((string) ($validated['agreement_clauses']['loss_clause'] ?? '')) ?: $defaults['loss_clause'],
            ];
        }

        $oldValues = $settings->only(array_keys($validated));

        $settings->fill($validated);
        $settings->updated_by = $request->user()->id;
        $settings->save();

        $newValues = $settings->only(array_keys($validated));

        $this->auditLogger->log(
            action: 'company_settings.updated',
            summary: 'Updated company profile, payment accounts, numbering prefixes, and operating rules.',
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

    public function uploadMedia(Request $request, string $type): JsonResponse
    {
        $column = $this->resolveMediaColumn($type);

        $request->validate([
            'image' => ['required', 'image', 'mimes:png,jpg,jpeg,webp', 'max:4096'],
        ]);

        $settings = CompanySetting::current();
        $previousPath = $settings->{$column};
        $newPath = $request->file('image')->store('branding', 'public');

        $settings->update([
            $column => $newPath,
            'updated_by' => $request->user()->id,
        ]);

        if ($previousPath && Storage::disk('public')->exists($previousPath)) {
            Storage::disk('public')->delete($previousPath);
        }

        $this->auditLogger->log(
            action: 'company_settings.media_updated',
            summary: sprintf('Uploaded official company %s image.', $type),
            auditable: $settings,
            oldValues: [$column => $previousPath],
            newValues: [$column => $newPath],
            request: $request,
        );

        return response()->json([
            'message' => sprintf('Company %s uploaded.', $type),
            'company_settings' => $settings->fresh()->load('updater:id,name,email'),
        ]);
    }

    public function deleteMedia(Request $request, string $type): JsonResponse
    {
        $column = $this->resolveMediaColumn($type);
        $settings = CompanySetting::current();
        $previousPath = $settings->{$column};

        if ($previousPath && Storage::disk('public')->exists($previousPath)) {
            Storage::disk('public')->delete($previousPath);
        }

        $settings->update([
            $column => null,
            'updated_by' => $request->user()->id,
        ]);

        $this->auditLogger->log(
            action: 'company_settings.media_removed',
            summary: sprintf('Removed company %s image.', $type),
            auditable: $settings,
            oldValues: [$column => $previousPath],
            newValues: [$column => null],
            request: $request,
        );

        return response()->json([
            'message' => sprintf('Company %s removed.', $type),
            'company_settings' => $settings->fresh()->load('updater:id,name,email'),
        ]);
    }

    private function resolveMediaColumn(string $type): string
    {
        return match ($type) {
            'logo' => 'company_logo_path',
            'stamp' => 'company_stamp_path',
            'signature' => 'authorized_signature_path',
            default => abort(404),
        };
    }
}
