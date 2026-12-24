<?php

namespace Tests\Feature;

use App\Enums\RatePeriodType;
use App\Enums\StockCondition;
use App\Enums\UserRole;
use App\Mail\DocumentShareMail;
use App\Models\AuditLog;
use App\Models\CompanySetting;
use App\Models\Customer;
use App\Models\JobSite;
use App\Models\Location;
use App\Models\Material;
use App\Models\MaterialCategory;
use App\Models\RatePlan;
use App\Models\User;
use App\Services\StockService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class DocumentDeliveryAndSettingsTest extends TestCase
{
    use RefreshDatabase;

    private function seedOrderAndDispatch(): array
    {
        Storage::fake('public');

        $admin = User::factory()->role(UserRole::Admin)->create();
        $sales = User::factory()->role(UserRole::Sales)->create();
        $store = User::factory()->role(UserRole::Store)->create();

        Sanctum::actingAs($admin);

        foreach (['logo', 'stamp', 'signature'] as $type) {
            $this->post("/api/v1/company-settings/media/{$type}", [
                'image' => UploadedFile::fake()->image("{$type}.png", 140, 90),
            ], ['Accept' => 'application/json'])->assertOk();
        }

        $yard = Location::query()->create(['code' => 'KGL-MAIN', 'name' => 'Main Yard']);
        $cat = MaterialCategory::query()->create(['name' => 'Scaffolding']);
        $mat = Material::query()->create([
            'code' => 'RNG-250',
            'name' => 'Galvanized Ringlock Vertical',
            'category_id' => $cat->id,
            'category' => $cat->name,
            'specifications' => 'Length:2500mm / Diameter:48mm',
            'unit' => 'Pcs',
            'photo_path' => 'materials/rng250.png',
            'replacement_value' => 50000,
            'is_active' => true,
        ]);
        Storage::disk('public')->put(
            'materials/rng250.png',
            base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO7Z2dMAAAAASUVORK5CYII='),
        );

        app(StockService::class)->recordOpeningStock($mat, $yard, StockCondition::Available, 100, 'Init', $admin);

        RatePlan::query()->create([
            'material_id' => $mat->id,
            'name' => 'Daily',
            'period_type' => RatePeriodType::Daily,
            'rate_amount' => 1500,
            'currency' => 'RWF',
            'is_active' => true,
        ]);

        $customer = Customer::query()->create([
            'name' => 'Jean Bosco NKINGIYINKA',
            'phone' => '0785 478 658',
            'email' => 'bosco@example.rw',
        ]);
        $site = JobSite::query()->create([
            'customer_id' => $customer->id,
            'site_name' => 'Kimihurura Plot 88',
            'address' => 'Kigali',
        ]);

        Sanctum::actingAs($sales);
        $orderRes = $this->postJson('/api/v1/rental-orders', [
            'customer_id' => $customer->id,
            'job_site_id' => $site->id,
            'start_date' => '2026-03-26',
            'expected_return_date' => '2026-04-04',
            'rate_period_type' => 'daily',
            'confirm' => true,
            'items' => [[
                'material_id' => $mat->id,
                'requested_qty' => 45,
                'rate_period_type' => 'daily',
                'unit_rate' => 1500,
                'allocations' => [[
                    'source_type' => 'owned',
                    'location_id' => $yard->id,
                    'allocated_qty' => 45,
                ]],
            ]],
        ])->assertCreated();

        $orderId = $orderRes->json('rental_order.id');
        $allocId = $orderRes->json('rental_order.items.0.allocations.0.id');

        $this->postJson("/api/v1/rental-orders/{$orderId}/proforma")->assertOk();
        $this->postJson("/api/v1/rental-orders/{$orderId}/packlist")->assertOk();

        Sanctum::actingAs($store);
        $dispRes = $this->postJson("/api/v1/rental-orders/{$orderId}/dispatch", [
            'dispatch_date' => '2026-03-26',
            'project_plot_no' => 'Kimihurura Plot 88',
            'driver_name' => 'Jean Mugabo',
            'driver_phone' => '0783460925',
            'vehicle_plate' => 'RAF 412 B',
            'items' => [['order_allocation_id' => $allocId, 'quantity' => 40]],
        ])->assertCreated();

        $dispatchId = $dispRes->json('dispatch.id');

        return compact('admin', 'sales', 'store', 'orderId', 'dispatchId', 'customer');
    }

    public function test_admin_can_configure_mail_and_whatsapp_settings_with_secret_masking_and_test_email(): void
    {
        Mail::fake();

        $admin = User::factory()->role(UserRole::Admin)->create();
        $sales = User::factory()->role(UserRole::Sales)->create();

        Sanctum::actingAs($sales);
        $this->postJson('/api/v1/company-settings/test-email', ['recipient_email' => 'ops@nexus.local'])
            ->assertStatus(403);

        Sanctum::actingAs($admin);

        $saveRes = $this->putJson('/api/v1/company-settings', [
            'company_name' => 'NEXUS FRAME CONTRACTORS Ltd',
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
            'mail_config' => [
                'mode' => 'smtp',
                'host' => 'smtp.example.com',
                'port' => 587,
                'encryption' => 'tls',
                'username' => 'mailer@nexus.rw',
                'password' => 'SuperSecretSmtpPass!',
                'from_address' => 'billing@nexus.rw',
                'from_name' => 'NEXUS Billing',
            ],
            'whatsapp_config' => [
                'mode' => 'cloud_api',
                'default_country_code' => '+250',
                'business_phone' => '+250 789 741 770',
                'cloud_phone_number_id' => '9988776655',
                'api_token' => 'SecretMetaTokenXYZ',
            ],
        ])->assertOk();

        $saveRes
            ->assertJsonPath('company_settings.mail_config.mode', 'smtp')
            ->assertJsonPath('company_settings.mail_config.has_password', true)
            ->assertJsonPath('company_settings.whatsapp_config.mode', 'cloud_api')
            ->assertJsonPath('company_settings.whatsapp_config.has_api_token', true);

        // Secrets must never appear in API payload or AuditLog
        $rawBody = $saveRes->getContent();
        $this->assertStringNotContainsString('SuperSecretSmtpPass!', $rawBody);
        $this->assertStringNotContainsString('SecretMetaTokenXYZ', $rawBody);

        $auditJson = json_encode(AuditLog::query()->latest('id')->firstOrFail()->toArray());
        $this->assertStringNotContainsString('SuperSecretSmtpPass!', (string) $auditJson);
        $this->assertStringNotContainsString('SecretMetaTokenXYZ', (string) $auditJson);

        // Updating without password preserves existing encrypted secret
        $this->putJson('/api/v1/company-settings', [
            'company_name' => 'NEXUS FRAME CONTRACTORS Ltd',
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
            'mail_config' => [
                'mode' => 'smtp',
                'host' => 'smtp.example.com',
                'port' => 587,
                'encryption' => 'tls',
                'username' => 'mailer@nexus.rw',
                'password' => '',
                'from_address' => 'billing@nexus.rw',
            ],
        ])->assertOk()->assertJsonPath('company_settings.mail_config.has_password', true);

        $this->assertSame('SuperSecretSmtpPass!', CompanySetting::current()->mail_settings['password']);

        $this->postJson('/api/v1/company-settings/test-email', [
            'recipient_email' => 'director@nexus.rw',
        ])->assertOk();

        Mail::assertSent(DocumentShareMail::class, fn (DocumentShareMail $mail) => $mail->hasTo('director@nexus.rw'));
    }

    public function test_pdf_download_email_and_whatsapp_sharing_for_proforma_packlist_and_delivery_note(): void
    {
        Mail::fake();
        Http::fake(['*' => Http::response(['messages' => [['id' => 'wamid.test']]], 200)]);

        $f = $this->seedOrderAndDispatch();

        // Store cannot access financial Proforma PDF/Email/WhatsApp (403)
        Sanctum::actingAs($f['store']);
        $this->get("/api/v1/rental-orders/{$f['orderId']}/documents/proforma/pdf")->assertStatus(403);
        $this->postJson("/api/v1/rental-orders/{$f['orderId']}/documents/proforma/email", ['recipient_email' => 'a@b.c'])->assertStatus(403);
        $this->postJson("/api/v1/rental-orders/{$f['orderId']}/documents/proforma/whatsapp", [])->assertStatus(403);

        // Store CAN download PDF, Email, and share Delivery Note & Packlist (price-free)
        $dnPdfRes = $this->get("/api/v1/dispatches/{$f['dispatchId']}/delivery-note/pdf")->assertOk();
        $this->assertStringStartsWith('%PDF-', (string) $dnPdfRes->getContent());

        $pkPdfRes = $this->get("/api/v1/rental-orders/{$f['orderId']}/documents/packlist/pdf")->assertOk();
        $this->assertStringStartsWith('%PDF-', (string) $pkPdfRes->getContent());

        // Admin/Sales Proforma PDF + Email + WhatsApp + Signed URL download
        Sanctum::actingAs($f['sales']);
        $pfPdfRes = $this->get("/api/v1/rental-orders/{$f['orderId']}/documents/proforma/pdf")->assertOk();
        $this->assertStringStartsWith('%PDF-', (string) $pfPdfRes->getContent());

        $this->postJson("/api/v1/rental-orders/{$f['orderId']}/documents/proforma/email", [
            'recipient_email' => 'bosco@example.rw',
            'subject' => 'Your NEXUS Rental Agreement PF-0001',
        ])->assertOk();

        Mail::assertSent(DocumentShareMail::class, function (DocumentShareMail $mail) {
            return $mail->hasTo('bosco@example.rw')
                && count($mail->attachments()) === 1;
        });

        // WhatsApp deep-link normalizes 0785... -> +250785... and returns signed PDF URL
        $waRes = $this->postJson("/api/v1/rental-orders/{$f['orderId']}/documents/proforma/whatsapp", [
            'include_pdf_link' => true,
        ])->assertOk()
            ->assertJsonPath('normalized_phone', '+250785478658');

        $signedUrl = $waRes->json('pdf_url');
        $this->assertNotNull($signedUrl);
        $this->assertStringContainsString('https://wa.me/250785478658?text=', (string) $waRes->json('whatsapp_url'));

        // Public signed PDF download works without auth, while tampered signature fails 403
        $parsedPath = parse_url($signedUrl, PHP_URL_PATH).'?'.parse_url($signedUrl, PHP_URL_QUERY);
        $signedPdf = $this->get($parsedPath)->assertOk();
        $this->assertStringStartsWith('%PDF-', (string) $signedPdf->getContent());
        $this->get($parsedPath.'tampered')->assertStatus(403);

        // Configure Webhook WhatsApp mode & test send_via_api=true on Delivery Note
        Sanctum::actingAs($f['admin']);
        CompanySetting::current()->update([
            'whatsapp_settings' => [
                'mode' => 'webhook',
                'default_country_code' => '+250',
                'webhook_url' => 'https://hooks.nexus.rw/whatsapp',
                'api_token' => 'HookSecret123',
            ],
        ]);

        $dnWaRes = $this->postJson("/api/v1/dispatches/{$f['dispatchId']}/delivery-note/whatsapp", [
            'phone' => '0785 478 658',
            'send_via_api' => true,
        ])->assertOk()->assertJsonPath('delivery_status', 'sent_webhook');

        $this->assertStringNotContainsString('675000', (string) $dnWaRes->json('formatted_message'));
        Http::assertSent(fn ($req) => $req->url() === 'https://hooks.nexus.rw/whatsapp' && $req->hasHeader('Authorization', 'Bearer HookSecret123'));
    }
}
