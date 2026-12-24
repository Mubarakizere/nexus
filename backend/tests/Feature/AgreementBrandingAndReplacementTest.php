<?php

namespace Tests\Feature;

use App\Enums\RatePeriodType;
use App\Enums\StockCondition;
use App\Enums\UserRole;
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
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class AgreementBrandingAndReplacementTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_can_upload_and_delete_branding_media_and_non_admin_is_blocked(): void
    {
        Storage::fake('public');

        $admin = User::factory()->role(UserRole::Admin)->create();
        $sales = User::factory()->role(UserRole::Sales)->create();
        $store = User::factory()->role(UserRole::Store)->create();

        foreach ([$sales, $store] as $actor) {
            Sanctum::actingAs($actor);
            $this->post('/api/v1/company-settings/media/stamp', [
                'image' => UploadedFile::fake()->image('stamp.png', 160, 160),
            ], ['Accept' => 'application/json'])->assertStatus(403);

            $this->deleteJson('/api/v1/company-settings/media/stamp')->assertStatus(403);
        }

        Sanctum::actingAs($admin);

        foreach (['logo', 'stamp', 'signature'] as $type) {
            $res = $this->post("/api/v1/company-settings/media/{$type}", [
                'image' => UploadedFile::fake()->image("{$type}.png", 200, 120),
            ], ['Accept' => 'application/json']);

            $res->assertOk();
            $url = $res->json("company_settings.{$type}_url");
            $this->assertNotNull($url);
            $this->assertStringContainsString('/storage/branding/', (string) $url);
        }

        $files = Storage::disk('public')->allFiles('branding');
        $this->assertCount(3, $files);

        $deleteRes = $this->deleteJson('/api/v1/company-settings/media/stamp')->assertOk();
        $this->assertNull($deleteRes->json('company_settings.stamp_url'));
        $this->assertCount(2, Storage::disk('public')->allFiles('branding'));
    }

    public function test_admin_can_configure_multiple_payment_accounts_and_agreement_clauses(): void
    {
        $admin = User::factory()->role(UserRole::Admin)->create();
        $sales = User::factory()->role(UserRole::Sales)->create();

        Sanctum::actingAs($admin);

        $payload = [
            'company_name' => 'NEXUS FRAME CONTRACTORS Ltd',
            'legal_name' => 'NEXUS FRAME CONTRACTORS Ltd',
            'email' => 'ops@nexus.local',
            'phone' => '0789 741 770',
            'address' => 'Kigali, Rwanda',
            'tax_id' => 'TIN-101010',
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
            'authorized_signatory_name' => 'NYINGANYIKI ASYNCRITE',
            'authorized_signatory_phone' => '0789 741 770',
            'payment_accounts' => [
                [
                    'id' => 'momo-main',
                    'channel' => 'Mobile Money',
                    'account_number' => '0789 741 770',
                    'account_name' => 'NYINGANYIKI ASYNCRITE',
                ],
                [
                    'id' => 'bk-rwf',
                    'channel' => 'Bank Transfer (BK)',
                    'account_number' => '00040-06912345-67',
                    'account_name' => 'NEXUS FRAME CONTRACTORS Ltd',
                ],
            ],
            'agreement_clauses' => [
                'transport_clause' => 'Transport, keeping scaffold clean and safe is the tenants responsibility.',
                'extension_clause' => 'Extended time period will be paid as additional based on daily rates.',
                'loss_clause' => 'Lost items are charged at replacement value listed below.',
            ],
        ];

        $this->putJson('/api/v1/company-settings', $payload)
            ->assertOk()
            ->assertJsonPath('company_settings.authorized_signatory_name', 'NYINGANYIKI ASYNCRITE')
            ->assertJsonCount(2, 'company_settings.payment_accounts')
            ->assertJsonPath('company_settings.payment_accounts.0.channel', 'Mobile Money')
            ->assertJsonPath('company_settings.payment_accounts.1.channel', 'Bank Transfer (BK)')
            ->assertJsonPath(
                'company_settings.agreement_clauses.loss_clause',
                'Lost items are charged at replacement value listed below.'
            );

        Sanctum::actingAs($sales);

        $this->getJson('/api/v1/company-settings')
            ->assertOk()
            ->assertJsonCount(2, 'company_settings.payment_accounts');
    }

    public function test_agreement_documents_include_mixed_items_words_replacement_prices_branding_and_receiver_signature(): void
    {
        Storage::fake('public');

        $admin = User::factory()->role(UserRole::Admin)->create();
        $sales = User::factory()->role(UserRole::Sales)->create();
        $store = User::factory()->role(UserRole::Store)->create();

        Sanctum::actingAs($admin);

        // Configure branding assets & multiple payment accounts
        foreach (['logo', 'stamp', 'signature'] as $type) {
            $this->post("/api/v1/company-settings/media/{$type}", [
                'image' => UploadedFile::fake()->image("{$type}.png", 180, 120),
            ], ['Accept' => 'application/json'])->assertOk();
        }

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
            'authorized_signatory_name' => 'NYINGANYIKI ASYNCRITE',
            'authorized_signatory_phone' => '0789 741 770',
            'payment_accounts' => [
                [
                    'id' => 'momo-1',
                    'channel' => 'Mobile Money',
                    'account_number' => '0789 741 770',
                    'account_name' => 'NYINGANYIKI ASYNCRITE',
                ],
                [
                    'id' => 'equity-1',
                    'channel' => 'Equity Bank',
                    'account_number' => '4002200991122',
                    'account_name' => 'NEXUS FRAME CONTRACTORS Ltd',
                ],
            ],
        ])->assertOk();

        $yard = Location::query()->create(['code' => 'KGL-MAIN', 'name' => 'Main Kigali Yard']);
        $category = MaterialCategory::query()->create(['name' => 'Scaffolding']);

        // Create two materials via API to verify replacement_value persistence
        $propId = $this->postJson('/api/v1/materials', [
            'code' => 'PRP-250',
            'name' => 'Galvanized Steel Prop 2.5m',
            'category_id' => $category->id,
            'unit' => 'Piece',
            'replacement_value' => 50000,
            'is_active' => true,
        ])->assertCreated()->assertJsonPath('material.replacement_value', 50000)->json('material.id');

        $ringId = $this->postJson('/api/v1/materials', [
            'code' => 'RNG-SET',
            'name' => 'Galvanized Ringlock System',
            'category_id' => $category->id,
            'unit' => 'Set',
            'replacement_value' => 35000,
            'is_active' => true,
        ])->assertCreated()->assertJsonPath('material.replacement_value', 35000)->json('material.id');

        $prop = Material::query()->findOrFail($propId);
        $ring = Material::query()->findOrFail($ringId);

        app(StockService::class)->recordOpeningStock($prop, $yard, StockCondition::Available, 100, 'Opening', $admin);
        app(StockService::class)->recordOpeningStock($ring, $yard, StockCondition::Available, 100, 'Opening', $admin);

        RatePlan::query()->create([
            'material_id' => $prop->id,
            'name' => 'Prop Daily Rate',
            'period_type' => RatePeriodType::Daily,
            'rate_amount' => 10,
            'currency' => 'RWF',
            'is_active' => true,
        ]);

        RatePlan::query()->create([
            'material_id' => $ring->id,
            'name' => 'Ringlock Set Rate',
            'period_type' => RatePeriodType::Custom,
            'rate_amount' => 10,
            'currency' => 'RWF',
            'is_active' => true,
        ]);

        $customer = Customer::query()->create([
            'name' => 'MBABAZI VINCENT',
            'phone' => '0784 357 862',
        ]);
        $site = JobSite::query()->create([
            'customer_id' => $customer->id,
            'site_name' => 'Remera Site',
        ]);

        Sanctum::actingAs($sales);

        // 15 Mar - 25 Mar = 11 days inclusive.
        // Prop: 13 * 10 * 11 = 1430 (daily). Ringlock: 15 * 10 = 150 (custom/set). Gros Total = 1580.
        $orderRes = $this->postJson('/api/v1/rental-orders', [
            'customer_id' => $customer->id,
            'job_site_id' => $site->id,
            'start_date' => '2026-03-15',
            'expected_return_date' => '2026-03-25',
            'return_due_date' => '2026-03-26',
            'is_extension' => true,
            'rate_period_type' => 'daily',
            'custom_rate_reason' => 'Client extension with flat set fee',
            'confirm' => true,
            'items' => [
                [
                    'material_id' => $prop->id,
                    'requested_qty' => 13,
                    'rate_period_type' => 'daily',
                    'unit_rate' => 10,
                    'allocations' => [[
                        'source_type' => 'owned',
                        'location_id' => $yard->id,
                        'allocated_qty' => 13,
                    ]],
                ],
                [
                    'material_id' => $ring->id,
                    'requested_qty' => 15,
                    'rate_period_type' => 'custom',
                    'unit_rate' => 10,
                    'allocations' => [[
                        'source_type' => 'owned',
                        'location_id' => $yard->id,
                        'allocated_qty' => 15,
                    ]],
                ],
            ],
        ])->assertCreated();

        $orderId = $orderRes->json('rental_order.id');
        $allocPropId = $orderRes->json('rental_order.items.0.allocations.0.id');
        $allocRingId = $orderRes->json('rental_order.items.1.allocations.0.id');

        $proformaRes = $this->postJson("/api/v1/rental-orders/{$orderId}/proforma")
            ->assertOk()
            ->assertJsonPath('document.document_number', 'PF-0001')
            ->assertJsonPath('document.order.is_extension', true)
            ->assertJsonPath('document.order.return_due_date', '2026-03-26')
            ->assertJsonPath('document.totals.total_amount', 1580)
            ->assertJsonPath('document.totals.amount_in_words', 'One thousand five hundred eighty Rwandan francs only')
            ->assertJsonCount(1, 'document.agreement.daily_items')
            ->assertJsonCount(1, 'document.agreement.other_items')
            ->assertJsonPath('document.agreement.daily_rate_total', 130)
            ->assertJsonPath('document.agreement.daily_rental_total', 1430)
            ->assertJsonPath('document.agreement.other_total', 150)
            ->assertJsonCount(2, 'document.terms.payment_accounts')
            ->assertJsonCount(2, 'document.replacement_items');

        $this->assertNotNull($proformaRes->json('document.company.logo_url'));
        $this->assertNotNull($proformaRes->json('document.company.stamp_url'));
        $this->assertNotNull($proformaRes->json('document.company.signature_url'));
        $this->assertNotNull($proformaRes->json('document.city'));
        $this->assertNotNull($proformaRes->json('document.issued_date_medium'));
        $this->assertSame('NYINGANYIKI ASYNCRITE', $proformaRes->json('document.company.authorized_signatory_name'));

        // Consolidated Packlist must stay strictly price-free (even without replacement_value / payment_accounts)
        $packlistRes = $this->postJson("/api/v1/rental-orders/{$orderId}/packlist")
            ->assertOk()
            ->assertJsonPath('document.price_free', true);

        $rawPacklist = $packlistRes->getContent();
        $this->assertStringNotContainsString('replacement_value', $rawPacklist);
        $this->assertStringNotContainsString('amount_in_words', $rawPacklist);
        $this->assertStringNotContainsString('unit_rate', $rawPacklist);
        $this->assertStringNotContainsString('50000', $rawPacklist);

        // Issued PF- & PK- must be discoverable via order search/filters & Global Search (while hiding proformas from Store)
        $this->getJson('/api/v1/rental-orders?has_proforma=1&search=PF-0001')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.proforma_number', 'PF-0001');

        $this->getJson('/api/v1/rental-orders?has_proforma=0')
            ->assertOk()
            ->assertJsonCount(0, 'data');

        $this->getJson('/api/v1/rental-orders?has_packlist=1&search=PK-0001')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.packlist_number', 'PK-0001');

        $salesSearch = $this->getJson('/api/v1/search?q=PF-0001')->assertOk();
        $this->assertContains('proformas', collect($salesSearch->json('groups'))->pluck('key')->all());

        // Store executes partial Batch 1 (8 of 13 Props) with Project & Plot No. and uploads receiver signature
        $prop->update(['photo_path' => 'materials/prop-250.png']);

        Sanctum::actingAs($store);

        $storeSearch = $this->getJson('/api/v1/search?q=PF-0001')->assertOk();
        $this->assertNotContains('proformas', collect($storeSearch->json('groups'))->pluck('key')->all());

        $dispatchRes1 = $this->postJson("/api/v1/rental-orders/{$orderId}/dispatch", [
            'dispatch_date' => '2026-03-15',
            'project_plot_no' => 'Remera Plot 412',
            'driver_name' => 'Jean Mugabo',
            'driver_phone' => '0783460925',
            'vehicle_plate' => 'RA 345 K',
            'receiver_name' => 'MBABAZI VINCENT',
            'items' => [
                ['order_allocation_id' => $allocPropId, 'quantity' => 8],
            ],
        ])->assertCreated();

        $dispatchId1 = $dispatchRes1->json('dispatch.id');

        $sigRes = $this->post("/api/v1/dispatches/{$dispatchId1}/receiver-signature", [
            'signature' => UploadedFile::fake()->image('tenant-sig.png', 180, 90),
        ], ['Accept' => 'application/json'])->assertOk();

        $this->assertStringContainsString('/storage/dispatches/signatures/', (string) $sigRes->json('dispatch.receiver_signature_url'));

        // Batch 2 completes remaining 5 Props and 15 Ringlock sets
        $dispatchRes2 = $this->postJson("/api/v1/rental-orders/{$orderId}/dispatch", [
            'dispatch_date' => '2026-03-16',
            'project_plot_no' => 'Remera Plot 412',
            'driver_name' => 'Jean Mugabo',
            'vehicle_plate' => 'RA 345 K',
            'items' => [
                ['order_allocation_id' => $allocPropId, 'quantity' => 5],
                ['order_allocation_id' => $allocRingId, 'quantity' => 15],
            ],
        ])->assertCreated();

        $dispatchId2 = $dispatchRes2->json('dispatch.id');

        // Historical DN-0001 reflects cumulative balance at Batch 1 (8 of 13 -> gatepass variance -5, partial, price-free)
        $dn1Res = $this->getJson("/api/v1/dispatches/{$dispatchId1}/delivery-note")
            ->assertOk()
            ->assertJsonPath('document.document_number', 'DN-0001')
            ->assertJsonPath('document.price_free', true)
            ->assertJsonPath('document.logistics.project_plot_no', 'Remera Plot 412')
            ->assertJsonPath('document.delivery_rows.0.ordered_qty', 13)
            ->assertJsonPath('document.delivery_rows.0.dispatched_cumulative_qty', 8)
            ->assertJsonPath('document.delivery_rows.0.this_dispatch_qty', 8)
            ->assertJsonPath('document.delivery_rows.0.gatepass_variance_qty', -5)
            ->assertJsonPath('document.delivery_rows.0.total_owned_qty', 8)
            ->assertJsonPath('document.delivery_rows.0.returned_qty', 0)
            ->assertJsonPath('document.delivery_rows.0.remaining_final_qty', 8)
            ->assertJsonPath('document.delivery_rows.0.balance_status', 'partial')
            ->assertJsonPath('document.delivery_rows.1.dispatched_cumulative_qty', 0)
            ->assertJsonPath('document.delivery_rows.1.this_dispatch_qty', 0)
            ->assertJsonPath('document.delivery_rows.1.gatepass_variance_qty', -15);

        $this->assertNotNull($dn1Res->json('document.company.stamp_url'));
        $this->assertNotNull($dn1Res->json('document.company.signature_url'));
        $this->assertNotNull($dn1Res->json('document.logistics.receiver_signature_url'));
        $this->assertStringContainsString('/storage/materials/prop-250.png', (string) $dn1Res->json('document.delivery_rows.0.photo_url'));

        // Delivery Note must strictly remain price-free
        $rawDn1 = $dn1Res->getContent();
        $this->assertStringNotContainsString('amount_in_words', $rawDn1);
        $this->assertStringNotContainsString('payment_accounts', $rawDn1);
        $this->assertStringNotContainsString('replacement_value', $rawDn1);
        $this->assertStringNotContainsString('1580', $rawDn1);
        $this->assertStringNotContainsString('50000', $rawDn1);

        // DN-0002 shows cumulative completion (13/13 Props -> complete, +5 this trip; 15/15 Ringlock -> complete)
        $this->getJson("/api/v1/dispatches/{$dispatchId2}/delivery-note")
            ->assertOk()
            ->assertJsonPath('document.document_number', 'DN-0002')
            ->assertJsonPath('document.delivery_rows.0.dispatched_cumulative_qty', 13)
            ->assertJsonPath('document.delivery_rows.0.this_dispatch_qty', 5)
            ->assertJsonPath('document.delivery_rows.0.gatepass_variance_qty', 0)
            ->assertJsonPath('document.delivery_rows.0.balance_status', 'complete')
            ->assertJsonPath('document.delivery_rows.1.dispatched_cumulative_qty', 15)
            ->assertJsonPath('document.delivery_rows.1.this_dispatch_qty', 15)
            ->assertJsonPath('document.delivery_rows.1.gatepass_variance_qty', 0)
            ->assertJsonPath('document.delivery_rows.1.balance_status', 'complete');
    }
}
