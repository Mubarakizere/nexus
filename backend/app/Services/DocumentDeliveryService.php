<?php

namespace App\Services;

use App\Mail\DocumentShareMail;
use App\Models\CompanySetting;
use App\Models\Dispatch;
use App\Models\Invoice;
use App\Models\Material;
use App\Models\Payment;
use App\Models\RentalOrder;
use App\Models\User;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Mail\Mailable;
use Illuminate\Support\Facades\Config;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Testing\Fakes\MailFake;
use Illuminate\Validation\ValidationException;

class DocumentDeliveryService
{
    public function __construct(
        private readonly DocumentService $documentService,
        private readonly AuditLogger $auditLogger,
    ) {
    }

    /**
     * Build PDF binary bytes and metadata for Proforma, Packlist, or Delivery Note.
     *
     * @return array{binary: string, filename: string, doc: array<string, mixed>, auditable: Model, label: string, order_number: string, customer_name: string, customer_email: ?string, customer_phone: ?string}
     */
    public function renderPdf(string $kind, int $recordId): array
    {
        $settings = CompanySetting::current();

        if ($kind === 'proforma') {
            $order = RentalOrder::query()->findOrFail($recordId);
            $doc = $this->documentService->proformaPayload($order);
            $view = 'documents.proforma';
            $orientation = 'portrait';
            $auditable = $order;
            $label = 'Rental Service Agreement / Proforma';
            $docNum = $doc['document_number'] !== 'PREVIEW' ? $doc['document_number'] : $order->order_number.'-PROFORMA';
            $customerName = $doc['customer']['name'];
            $customerEmail = $doc['customer']['email'] ?? null;
            $customerPhone = $doc['job_site']['phone'] ?? ($doc['customer']['phone'] ?? null);
            $orderNumber = $doc['order']['order_number'];
            $receiverSigPath = null;
            $materialIds = [];
        } elseif ($kind === 'packlist') {
            $order = RentalOrder::query()->findOrFail($recordId);
            $doc = $this->documentService->packlistPayload($order);
            $view = 'documents.packlist';
            $orientation = 'portrait';
            $auditable = $order;
            $label = 'Consolidated Packlist';
            $docNum = $doc['document_number'] !== 'PREVIEW' ? $doc['document_number'] : $order->order_number.'-PACKLIST';
            $customerName = $doc['customer']['name'];
            $customerEmail = $order->customer?->email;
            $customerPhone = $doc['job_site']['phone'] ?? ($doc['customer']['phone'] ?? null);
            $orderNumber = $doc['order']['order_number'];
            $receiverSigPath = null;
            $materialIds = [];
        } elseif ($kind === 'delivery-note') {
            $dispatch = Dispatch::query()->findOrFail($recordId);
            $doc = $this->documentService->deliveryNotePayload($dispatch);
            $view = 'documents.delivery-note';
            $orientation = 'landscape';
            $auditable = $dispatch;
            $label = 'Delivery Note';
            $docNum = $doc['document_number'];
            $customerName = $doc['customer']['name'];
            $customerEmail = $dispatch->rentalOrder?->customer?->email;
            $customerPhone = $doc['job_site']['phone'] ?? ($doc['customer']['phone'] ?? null);
            $orderNumber = $doc['order']['order_number'];
            $receiverSigPath = $dispatch->receiver_signature_path;
            $materialIds = array_values(array_filter(array_column($doc['delivery_rows'] ?? [], 'material_id')));
        } elseif ($kind === 'closing-report') {
            $order = RentalOrder::query()->findOrFail($recordId);
            $doc = $this->documentService->closingReportPayload($order);
            $view = 'documents.closing-report';
            $orientation = 'portrait';
            $auditable = $order;
            $label = 'Return & Closing Report';
            $docNum = $doc['document_number'];
            $customerName = $doc['customer']['name'];
            $customerEmail = $doc['customer']['email'] ?? null;
            $customerPhone = $doc['job_site']['phone'] ?? ($doc['customer']['phone'] ?? null);
            $orderNumber = $doc['order']['order_number'];
            $receiverSigPath = null;
            $materialIds = [];
        } elseif ($kind === 'final-invoice') {
            $invoice = Invoice::query()->findOrFail($recordId);
            $doc = $this->documentService->finalInvoicePayload($invoice);
            $view = 'documents.final-invoice';
            $orientation = 'portrait';
            $auditable = $invoice;
            $label = 'Final Rental Invoice';
            $docNum = $doc['document_number'];
            $customerName = $doc['customer']['name'];
            $customerEmail = $doc['customer']['email'] ?? null;
            $customerPhone = $doc['job_site']['phone'] ?? ($doc['customer']['phone'] ?? null);
            $orderNumber = $doc['order']['order_number'];
            $receiverSigPath = null;
            $materialIds = [];
        } elseif ($kind === 'payment-receipt') {
            $payment = Payment::query()->findOrFail($recordId);
            $doc = $this->documentService->paymentReceiptPayload($payment);
            $view = 'documents.payment-receipt';
            $orientation = 'portrait';
            $auditable = $payment;
            $label = 'Official Payment Receipt';
            $docNum = $doc['document_number'];
            $customerName = $doc['customer']['name'];
            $customerEmail = $doc['customer']['email'] ?? null;
            $customerPhone = $doc['customer']['phone'] ?? null;
            $orderNumber = $doc['order']['order_number'];
            $receiverSigPath = null;
            $materialIds = [];
        } else {
            abort(404);
        }

        $materialPhotos = [];
        if ($materialIds !== []) {
            $paths = Material::query()->whereIn('id', $materialIds)->pluck('photo_path', 'id');
            foreach ($paths as $mId => $pPath) {
                $uri = $this->toDataUri($pPath);
                if ($uri !== null) {
                    $materialPhotos[(int) $mId] = $uri;
                }
            }
        }

        $media = [
            'logo_data_uri' => $this->toDataUri($settings->company_logo_path),
            'stamp_data_uri' => $this->toDataUri($settings->company_stamp_path),
            'signature_data_uri' => $this->toDataUri($settings->authorized_signature_path),
            'receiver_signature_data_uri' => $this->toDataUri($receiverSigPath),
            'material_photos' => $materialPhotos,
        ];

        $binary = Pdf::loadView($view, [
            'doc' => $doc,
            'media' => $media,
        ])->setPaper('a4', $orientation)->output();

        $safeBase = preg_replace('/[^A-Za-z0-9._-]+/', '-', (string) $docNum) ?: 'document';

        return [
            'binary' => $binary,
            'filename' => "{$safeBase}.pdf",
            'doc' => $doc,
            'auditable' => $auditable,
            'label' => $label,
            'order_number' => $orderNumber,
            'customer_name' => $customerName,
            'customer_email' => $customerEmail,
            'customer_phone' => $customerPhone,
        ];
    }

    /**
     * Send document PDF via configured Email settings and log to AuditLog.
     *
     * @param  array{recipient_email: string, subject?: ?string, message?: ?string}  $payload
     * @return array{message: string, recipient_email: string, filename: string}
     */
    public function sendDocumentEmail(
        string $kind,
        int $recordId,
        array $payload,
        User $actor,
        ?Request $request = null,
    ): array {
        $settings = CompanySetting::current();
        $rendered = $this->renderPdf($kind, $recordId);
        $doc = $rendered['doc'];

        $subject = trim((string) ($payload['subject'] ?? ''));
        if ($subject === '') {
            $subject = sprintf(
                '%s (%s) — %s',
                $rendered['label'],
                $doc['document_number'],
                $settings->company_name,
            );
        }

        $body = trim((string) ($payload['message'] ?? ''));
        if ($body === '') {
            $body = $this->defaultSummaryMessage($kind, $rendered, null);
        }

        $mailable = new DocumentShareMail(
            subjectLine: $subject,
            companyName: $settings->company_name,
            documentLabel: $rendered['label'],
            documentNumber: (string) $doc['document_number'],
            bodyMessage: $body,
            pdfBinary: $rendered['binary'],
            pdfFilename: $rendered['filename'],
            replyToAddress: $settings->email ?: null,
        );

        $recipient = trim($payload['recipient_email']);
        $this->deliverMailable($recipient, $mailable, $settings);

        $this->auditLogger->log(
            action: 'document.emailed',
            summary: sprintf('Emailed %s (%s) to %s.', $rendered['label'], $doc['document_number'], $recipient),
            auditable: $rendered['auditable'],
            newValues: [
                'document_type' => $kind,
                'document_number' => $doc['document_number'],
                'recipient_email' => $recipient,
                'filename' => $rendered['filename'],
            ],
            actor: $actor,
            request: $request,
        );

        return [
            'message' => sprintf('Document emailed to %s.', $recipient),
            'recipient_email' => $recipient,
            'filename' => $rendered['filename'],
        ];
    }

    /**
     * Send an SMTP verification test email using active Company Settings.
     */
    public function sendTestEmail(string $recipientEmail, User $actor, ?Request $request = null): void
    {
        $settings = CompanySetting::current();
        $mailCfg = $settings->mail_config;

        $mailable = new DocumentShareMail(
            subjectLine: sprintf('SMTP Verification — %s', $settings->company_name),
            companyName: $settings->company_name,
            documentLabel: 'Email Configuration Test',
            documentNumber: strtoupper($mailCfg['mode'] ?? 'SYSTEM_DEFAULT'),
            bodyMessage: sprintf(
                "Hello,\n\nYour email delivery configuration for %s is working cleanly.\nMailer Mode: %s\nTested by: %s (%s)",
                $settings->company_name,
                $mailCfg['mode'] === 'smtp' ? sprintf('Custom SMTP (%s:%d)', $mailCfg['host'] ?? '', $mailCfg['port'] ?? 587) : 'Server Default Mailer',
                $actor->name,
                $actor->email,
            ),
            pdfBinary: null,
            pdfFilename: null,
            replyToAddress: $settings->email ?: null,
        );

        $this->deliverMailable($recipientEmail, $mailable, $settings);

        $this->auditLogger->log(
            action: 'company_settings.test_email',
            summary: sprintf('Sent SMTP verification test email to %s.', $recipientEmail),
            auditable: $settings,
            newValues: ['recipient_email' => $recipientEmail, 'mode' => $mailCfg['mode'] ?? 'system_default'],
            actor: $actor,
            request: $request,
        );
    }

    /**
     * Build signed PDF URL, formatted WhatsApp message, wa.me deep link, and optionally dispatch via Cloud API / Webhook.
     *
     * @param  array{phone?: ?string, message?: ?string, include_pdf_link?: bool, send_via_api?: bool}  $payload
     * @return array<string, mixed>
     */
    public function shareWhatsapp(
        string $kind,
        int $recordId,
        array $payload,
        User $actor,
        ?Request $request = null,
    ): array {
        $settings = CompanySetting::current();
        $waCfg = $settings->whatsapp_config;

        // Render & validate document payload without needing binary unless Cloud/Webhook requires link.
        $rendered = $this->renderPdf($kind, $recordId);
        $doc = $rendered['doc'];

        $includeLink = array_key_exists('include_pdf_link', $payload)
            ? (bool) $payload['include_pdf_link']
            : true;

        $signedPdfUrl = $includeLink
            ? URL::temporarySignedRoute('api.documents.signed-pdf', now()->addDays(7), [
                'kind' => $kind,
                'recordId' => $recordId,
            ])
            : null;

        $rawPhone = trim((string) ($payload['phone'] ?? $rendered['customer_phone'] ?? ''));
        $normalizedDigits = $this->normalizePhoneForWhatsapp(
            $rawPhone,
            (string) ($waCfg['default_country_code'] ?? '+250'),
        );

        $customMessage = trim((string) ($payload['message'] ?? ''));
        $formattedMessage = $customMessage !== ''
            ? $customMessage
            : $this->defaultSummaryMessage($kind, $rendered, $signedPdfUrl);

        $whatsappUrl = $normalizedDigits !== ''
            ? sprintf('https://wa.me/%s?text=%s', $normalizedDigits, rawurlencode($formattedMessage))
            : sprintf('https://wa.me/?text=%s', rawurlencode($formattedMessage));

        $sendViaApi = (bool) ($payload['send_via_api'] ?? false);
        $mode = (string) ($waCfg['mode'] ?? 'wa_link');
        $apiStatus = 'prepared';

        if ($sendViaApi) {
            if ($mode === 'cloud_api') {
                $this->dispatchCloudApi($settings, $normalizedDigits, $formattedMessage, $signedPdfUrl, $rendered['filename']);
                $apiStatus = 'sent_cloud_api';
            } elseif ($mode === 'webhook') {
                $this->dispatchWebhook($settings, $normalizedDigits, $formattedMessage, $signedPdfUrl, $kind, $doc, $rendered['filename']);
                $apiStatus = 'sent_webhook';
            } else {
                throw ValidationException::withMessages([
                    'send_via_api' => 'WhatsApp is set to Deep-Link mode. Configure Cloud API or Webhook in Company Settings to send directly.',
                ]);
            }
        }

        $this->auditLogger->log(
            action: 'document.whatsapp_shared',
            summary: sprintf('Shared %s (%s) via WhatsApp (%s).', $rendered['label'], $doc['document_number'], $apiStatus),
            auditable: $rendered['auditable'],
            newValues: [
                'document_type' => $kind,
                'document_number' => $doc['document_number'],
                'phone' => $normalizedDigits !== '' ? '+'.$normalizedDigits : null,
                'delivery_status' => $apiStatus,
            ],
            actor: $actor,
            request: $request,
        );

        return [
            'message' => $sendViaApi ? 'Sent via WhatsApp API.' : 'WhatsApp share link ready.',
            'delivery_status' => $apiStatus,
            'mode' => $mode,
            'normalized_phone' => $normalizedDigits !== '' ? '+'.$normalizedDigits : '',
            'formatted_message' => $formattedMessage,
            'whatsapp_url' => $whatsappUrl,
            'pdf_url' => $signedPdfUrl,
            'filename' => $rendered['filename'],
        ];
    }

    /**
     * Build clean price-aware (PF) or price-free (PK/DN) summary text using Company Settings template.
     *
     * @param  array<string, mixed>  $rendered
     */
    private function defaultSummaryMessage(string $kind, array $rendered, ?string $pdfUrl): string
    {
        $settings = CompanySetting::current();
        $waCfg = $settings->whatsapp_config;
        $doc = $rendered['doc'];

        if ($kind === 'proforma') {
            $summary = sprintf(
                'Period: %s to %s (%d days) | Total: %s %s',
                $doc['order']['start_date'],
                $doc['order']['expected_return_date'],
                $doc['order']['duration_days'],
                number_format((float) $doc['totals']['total_amount']),
                $doc['totals']['currency'],
            );
        } elseif ($kind === 'packlist') {
            $summary = sprintf(
                'Items: %d lines (%d units) | Period: %s to %s',
                (int) $doc['summary']['total_line_items'],
                (int) $doc['summary']['total_units'],
                $doc['order']['start_date'],
                $doc['order']['expected_return_date'],
            );
        } elseif ($kind === 'closing-report') {
            $summary = sprintf(
                'Sent: %d | Returned: %d (Good: %d, Damaged: %d, Lost: %d) | Outstanding: %d',
                (int) $doc['summary']['total_dispatched'],
                (int) $doc['summary']['total_returned'],
                (int) $doc['summary']['total_good'],
                (int) $doc['summary']['total_damaged'],
                (int) $doc['summary']['total_lost'],
                (int) $doc['summary']['total_remaining_out'],
            );
        } elseif ($kind === 'final-invoice') {
            $summary = sprintf(
                'Total: %s %s | Paid: %s %s | Balance Due: %s %s (Due: %s)',
                number_format((float) $doc['totals']['total_amount']),
                $doc['totals']['currency'],
                number_format((float) $doc['totals']['paid_amount']),
                $doc['totals']['currency'],
                number_format((float) $doc['totals']['balance_due']),
                $doc['totals']['currency'],
                $doc['due_date'],
            );
        } elseif ($kind === 'payment-receipt') {
            $summary = sprintf(
                'Paid: %s %s for %s (%s) | Remaining Balance: %s %s',
                number_format((float) $doc['payment']['amount']),
                $doc['invoice']['currency'],
                $doc['invoice']['invoice_number'],
                $doc['payment']['payment_method_label'],
                number_format((float) $doc['invoice']['balance_due']),
                $doc['invoice']['currency'],
            );
        } else {
            $summary = sprintf(
                'Dispatched Units: %d | Destination: %s | Driver: %s',
                (int) $doc['total_units'],
                $doc['logistics']['destination'] ?: '-',
                $doc['logistics']['driver_name'],
            );
        }

        $pdfLine = $pdfUrl ? "\nDownload PDF: {$pdfUrl}\n" : "\n";
        $template = (string) ($waCfg['message_template'] ?? CompanySetting::defaultWhatsappSettings()['message_template']);

        return trim(str_replace(
            [
                '{customer_name}',
                '{document_type}',
                '{document_number}',
                '{order_number}',
                '{company_name}',
                '{summary}',
                '{pdf_line}',
            ],
            [
                $rendered['customer_name'],
                $rendered['label'],
                (string) $doc['document_number'],
                $rendered['order_number'],
                $settings->company_name,
                $summary,
                $pdfLine,
            ],
            $template,
        ));
    }

    private function deliverMailable(string $recipient, Mailable $mailable, CompanySetting $settings): void
    {
        $rawMail = is_array($settings->mail_settings) ? $settings->mail_settings : [];
        $mode = $rawMail['mode'] ?? 'system_default';

        // Always allow MailFake in tests to intercept seamlessly.
        if (Mail::getFacadeRoot() instanceof MailFake || $mode !== 'smtp' || empty($rawMail['host'])) {
            if (! empty($rawMail['from_address'])) {
                $mailable->from($rawMail['from_address'], $rawMail['from_name'] ?: $settings->company_name);
            }
            Mail::to($recipient)->send($mailable);

            return;
        }

        $encryption = ($rawMail['encryption'] ?? 'tls') === 'none' ? null : ($rawMail['encryption'] ?? 'tls');
        $scheme = $encryption === 'ssl' ? 'smtps' : ($encryption === 'tls' ? 'smtp' : null);

        Config::set('mail.mailers.company_smtp', [
            'transport' => 'smtp',
            'scheme' => $scheme,
            'host' => $rawMail['host'],
            'port' => (int) ($rawMail['port'] ?? 587),
            'encryption' => $encryption,
            'username' => $rawMail['username'] ?? null,
            'password' => $rawMail['password'] ?? null,
            'timeout' => 15,
        ]);

        if (! empty($rawMail['from_address'])) {
            $mailable->from($rawMail['from_address'], $rawMail['from_name'] ?: $settings->company_name);
        } elseif (! empty($settings->email)) {
            $mailable->from($settings->email, $settings->company_name);
        }

        Mail::purge('company_smtp');
        Mail::mailer('company_smtp')->to($recipient)->send($mailable);
    }

    private function dispatchCloudApi(
        CompanySetting $settings,
        string $normalizedDigits,
        string $message,
        ?string $pdfUrl,
        string $filename,
    ): void {
        $raw = is_array($settings->whatsapp_settings) ? $settings->whatsapp_settings : [];
        $phoneId = trim((string) ($raw['cloud_phone_number_id'] ?? ''));
        $token = trim((string) ($raw['api_token'] ?? ''));

        if ($phoneId === '' || $token === '') {
            throw ValidationException::withMessages([
                'whatsapp' => 'Configure WhatsApp Cloud API Phone Number ID and Access Token in Company Settings first.',
            ]);
        }

        if ($normalizedDigits === '') {
            throw ValidationException::withMessages([
                'phone' => 'Enter a valid WhatsApp phone number before sending via API.',
            ]);
        }

        $endpoint = sprintf('https://graph.facebook.com/v21.0/%s/messages', $phoneId);

        $body = $pdfUrl
            ? [
                'messaging_product' => 'whatsapp',
                'to' => $normalizedDigits,
                'type' => 'document',
                'document' => [
                    'link' => $pdfUrl,
                    'caption' => $message,
                    'filename' => $filename,
                ],
            ]
            : [
                'messaging_product' => 'whatsapp',
                'to' => $normalizedDigits,
                'type' => 'text',
                'text' => ['body' => $message],
            ];

        $response = Http::withToken($token)->timeout(15)->post($endpoint, $body);
        if (! $response->successful()) {
            throw ValidationException::withMessages([
                'whatsapp' => sprintf('WhatsApp Cloud API returned HTTP %d.', $response->status()),
            ]);
        }
    }

    /**
     * @param  array<string, mixed>  $doc
     */
    private function dispatchWebhook(
        CompanySetting $settings,
        string $normalizedDigits,
        string $message,
        ?string $pdfUrl,
        string $kind,
        array $doc,
        string $filename,
    ): void {
        $raw = is_array($settings->whatsapp_settings) ? $settings->whatsapp_settings : [];
        $webhookUrl = trim((string) ($raw['webhook_url'] ?? ''));
        $token = trim((string) ($raw['api_token'] ?? ''));

        if ($webhookUrl === '') {
            throw ValidationException::withMessages([
                'whatsapp' => 'Configure a WhatsApp Webhook URL in Company Settings first.',
            ]);
        }

        $req = Http::timeout(15);
        if ($token !== '') {
            $req = $req->withToken($token);
        }

        $response = $req->post($webhookUrl, [
            'phone' => $normalizedDigits !== '' ? '+'.$normalizedDigits : null,
            'message' => $message,
            'document_type' => $kind,
            'document_number' => $doc['document_number'],
            'pdf_url' => $pdfUrl,
            'filename' => $filename,
        ]);

        if (! $response->successful()) {
            throw ValidationException::withMessages([
                'whatsapp' => sprintf('WhatsApp webhook returned HTTP %d.', $response->status()),
            ]);
        }
    }

    private function normalizePhoneForWhatsapp(string $phone, string $countryCode): string
    {
        $digits = preg_replace('/\D+/', '', $phone) ?? '';
        $ccDigits = preg_replace('/\D+/', '', $countryCode) ?: '250';

        if ($digits === '') {
            return '';
        }

        if (str_starts_with($digits, '00')) {
            $digits = substr($digits, 2);
        }

        if (str_starts_with($digits, '0')) {
            return $ccDigits.substr($digits, 1);
        }

        return $digits;
    }

    private function toDataUri(?string $relativePath): ?string
    {
        if (! $relativePath || ! Storage::disk('public')->exists($relativePath)) {
            return null;
        }

        $bytes = Storage::disk('public')->get($relativePath);
        if ($bytes === null || $bytes === '') {
            return null;
        }

        $ext = strtolower(pathinfo($relativePath, PATHINFO_EXTENSION));
        $mime = match ($ext) {
            'jpg', 'jpeg' => 'image/jpeg',
            'webp' => 'image/webp',
            'gif' => 'image/gif',
            default => 'image/png',
        };

        return sprintf('data:%s;base64,%s', $mime, base64_encode($bytes));
    }
}
