<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\CompanySetting;
use App\Services\AuditLogger;
use App\Services\DocumentDeliveryService;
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
            'mail_config' => ['nullable', 'array'],
            'mail_config.mode' => ['nullable', Rule::in(['system_default', 'smtp'])],
            'mail_config.host' => ['nullable', 'string', 'max:255'],
            'mail_config.port' => ['nullable', 'integer', 'min:1', 'max:65535'],
            'mail_config.encryption' => ['nullable', Rule::in(['tls', 'ssl', 'none'])],
            'mail_config.username' => ['nullable', 'string', 'max:255'],
            'mail_config.password' => ['nullable', 'string', 'max:500'],
            'mail_config.clear_password' => ['nullable', 'boolean'],
            'mail_config.from_address' => ['nullable', 'email', 'max:255'],
            'mail_config.from_name' => ['nullable', 'string', 'max:255'],
            'whatsapp_config' => ['nullable', 'array'],
            'whatsapp_config.mode' => ['nullable', Rule::in(['wa_link', 'cloud_api', 'webhook'])],
            'whatsapp_config.default_country_code' => ['nullable', 'string', 'max:10'],
            'whatsapp_config.business_phone' => ['nullable', 'string', 'max:40'],
            'whatsapp_config.message_template' => ['nullable', 'string', 'max:2000'],
            'whatsapp_config.cloud_phone_number_id' => ['nullable', 'string', 'max:100'],
            'whatsapp_config.webhook_url' => ['nullable', 'url', 'max:500'],
            'whatsapp_config.api_token' => ['nullable', 'string', 'max:1000'],
            'whatsapp_config.clear_api_token' => ['nullable', 'boolean'],
            'document_footer_notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $mailInput = $validated['mail_config'] ?? null;
        $whatsappInput = $validated['whatsapp_config'] ?? null;
        unset($validated['mail_config'], $validated['whatsapp_config']);

        if (is_array($mailInput)) {
            $existingMail = is_array($settings->mail_settings) ? $settings->mail_settings : CompanySetting::defaultMailSettings();
            $clearPwd = (bool) ($mailInput['clear_password'] ?? false);
            $newPwd = trim((string) ($mailInput['password'] ?? ''));

            $validated['mail_settings'] = [
                'mode' => $mailInput['mode'] ?? ($existingMail['mode'] ?? 'system_default'),
                'host' => array_key_exists('host', $mailInput) ? trim((string) $mailInput['host']) ?: null : ($existingMail['host'] ?? null),
                'port' => isset($mailInput['port']) ? (int) $mailInput['port'] : (int) ($existingMail['port'] ?? 587),
                'encryption' => $mailInput['encryption'] ?? ($existingMail['encryption'] ?? 'tls'),
                'username' => array_key_exists('username', $mailInput) ? trim((string) $mailInput['username']) ?: null : ($existingMail['username'] ?? null),
                'password' => $clearPwd ? null : ($newPwd !== '' ? $newPwd : ($existingMail['password'] ?? null)),
                'from_address' => array_key_exists('from_address', $mailInput) ? trim((string) $mailInput['from_address']) ?: null : ($existingMail['from_address'] ?? null),
                'from_name' => array_key_exists('from_name', $mailInput) ? trim((string) $mailInput['from_name']) ?: null : ($existingMail['from_name'] ?? null),
            ];
        }

        if (is_array($whatsappInput)) {
            $existingWa = is_array($settings->whatsapp_settings) ? $settings->whatsapp_settings : CompanySetting::defaultWhatsappSettings();
            $clearToken = (bool) ($whatsappInput['clear_api_token'] ?? false);
            $newToken = trim((string) ($whatsappInput['api_token'] ?? ''));

            $validated['whatsapp_settings'] = [
                'mode' => $whatsappInput['mode'] ?? ($existingWa['mode'] ?? 'wa_link'),
                'default_country_code' => trim((string) ($whatsappInput['default_country_code'] ?? ($existingWa['default_country_code'] ?? '+250'))) ?: '+250',
                'business_phone' => array_key_exists('business_phone', $whatsappInput) ? trim((string) $whatsappInput['business_phone']) ?: null : ($existingWa['business_phone'] ?? null),
                'message_template' => array_key_exists('message_template', $whatsappInput)
                    ? (trim((string) $whatsappInput['message_template']) ?: CompanySetting::defaultWhatsappSettings()['message_template'])
                    : ($existingWa['message_template'] ?? CompanySetting::defaultWhatsappSettings()['message_template']),
                'cloud_phone_number_id' => array_key_exists('cloud_phone_number_id', $whatsappInput) ? trim((string) $whatsappInput['cloud_phone_number_id']) ?: null : ($existingWa['cloud_phone_number_id'] ?? null),
                'webhook_url' => array_key_exists('webhook_url', $whatsappInput) ? trim((string) $whatsappInput['webhook_url']) ?: null : ($existingWa['webhook_url'] ?? null),
                'api_token' => $clearToken ? null : ($newToken !== '' ? $newToken : ($existingWa['api_token'] ?? null)),
            ];
        }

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

        $auditKeys = array_values(array_diff(array_keys($validated), ['mail_settings', 'whatsapp_settings']));
        $oldValues = $settings->only($auditKeys);
        $oldMailConfig = $settings->mail_config;
        $oldWaConfig = $settings->whatsapp_config;

        $settings->fill($validated);
        $settings->updated_by = $request->user()->id;
        $settings->save();

        $newValues = $settings->only($auditKeys);
        if (array_key_exists('mail_settings', $validated)) {
            $oldValues['mail_config'] = $oldMailConfig;
            $newValues['mail_config'] = $settings->mail_config;
        }
        if (array_key_exists('whatsapp_settings', $validated)) {
            $oldValues['whatsapp_config'] = $oldWaConfig;
            $newValues['whatsapp_config'] = $settings->whatsapp_config;
        }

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

    public function testEmail(Request $request, DocumentDeliveryService $delivery): JsonResponse
    {
        $validated = $request->validate([
            'recipient_email' => ['required', 'email', 'max:255'],
        ]);

        $delivery->sendTestEmail($validated['recipient_email'], $request->user(), $request);

        return response()->json([
            'message' => sprintf('Test email sent to %s.', $validated['recipient_email']),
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
