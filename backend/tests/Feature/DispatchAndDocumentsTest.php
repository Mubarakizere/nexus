<?php

namespace Tests\Feature;

use App\Enums\RatePeriodType;
use App\Enums\StockCondition;
use App\Enums\StockMovementType;
use App\Enums\UserRole;
use App\Models\Customer;
use App\Models\JobSite;
use App\Models\Location;
use App\Models\Material;
use App\Models\MaterialCategory;
use App\Models\RatePlan;
use App\Models\StockBalance;
use App\Models\StockMovement;
use App\Models\Supplier;
use App\Models\User;
use App\Services\RentalOrderService;
use App\Services\StockService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class DispatchAndDocumentsTest extends TestCase
{
    use RefreshDatabase;

    private function seedConfirmedMixedOrder(): array
    {
        $admin = User::factory()->role(UserRole::Admin)->create();
        $sales = User::factory()->role(UserRole::Sales)->create();
        $store = User::factory()->role(UserRole::Store)->create();
        $finance = User::factory()->role(UserRole::Finance)->create();

        $yard = Location::query()->create(['code' => 'KGL-M', 'name' => 'Main Yard']);
        $supplier = Supplier::query()->create(['name' => 'Formwork Partner Ltd']);
        $category = MaterialCategory::query()->create(['name' => 'Formwork']);

        $material = Material::query()->create([
            'code' => 'FWK-H20',
            'name' => 'H20 Timber Beam',
            'category_id' => $category->id,
            'category' => $category->name,
            'specifications' => '3.9m reinforced beam',
            'unit' => 'Piece',
            'weight_kg' => 19.5,
            'is_active' => true,
        ]);

        app(StockService::class)->recordOpeningStock(
            $material,
            $yard,
            StockCondition::Available,
            160,
            'Opening count',
            $admin,
        );

        RatePlan::query()->create([
            'material_id' => $material->id,
            'name' => 'Standard Daily',
            'period_type' => RatePeriodType::Daily,
            'rate_amount' => 1200,
            'currency' => 'RWF',
            'is_active' => true,
        ]);

        $customer = Customer::query()->create([
            'name' => 'Horizon Builders',
            'phone' => '+250 788 100 100',
            'billing_address' => 'KN 4 Ave, Kigali',
            'tax_id' => '102030405',
        ]);
        $site = JobSite::query()->create([
            'customer_id' => $customer->id,
            'site_name' => 'Kigali Heights Annex',
            'address' => 'KG 7 Ave',
            'site_contact' => 'Eric',
            'delivery_notes' => 'Gate 2 unload',
        ]);

        $order = app(RentalOrderService::class)->createOrder(
            data: [
                'customer_id' => $customer->id,
                'job_site_id' => $site->id,
                'start_date' => '2026-11-01',
                'expected_return_date' => '2026-11-05',
                'rate_period_type' => 'daily',
                'delivery_charge' => 25000,
                'deposit_amount' => 150000,
                'items' => [[
                    'material_id' => $material->id,
                    'requested_qty' => 185,
                    'allocations' => [
                        [
                            'source_type' => 'owned',
                            'location_id' => $yard->id,
                            'allocated_qty' => 140,
                        ],
                        [
                            'source_type' => 'supplier',
                            'supplier_id' => $supplier->id,
                            'allocated_qty' => 45,
                            'supplier_unit_cost' => 850,
                            'supplier_return_due_date' => '2026-11-05',
                            'delivery_mode' => 'via_nexus',
                        ],
                    ],
                ]],
            ],
            actor: $admin,
            confirmImmediately: true,
        );

        return compact('admin', 'sales', 'store', 'finance', 'yard', 'supplier', 'material', 'customer', 'site', 'order');
    }

    public function test_proforma_and_price_free_consolidated_packlist_generation(): void
    {
        $f = $this->seedConfirmedMixedOrder();
        $orderId = $f['order']->id;

        Sanctum::actingAs($f['sales']);

        // Proforma preview then official sequential PF- issuance
        $this->getJson("/api/v1/rental-orders/{$orderId}/documents/proforma")
            ->assertOk()
            ->assertJsonPath('document.document_number', 'PREVIEW')
            ->assertJsonPath('document.is_issued', false);

        $proformaRes = $this->postJson("/api/v1/rental-orders/{$orderId}/proforma")
            ->assertOk()
            ->assertJsonPath('document.document_number', 'PF-0001')
            ->assertJsonPath('document.is_issued', true)
            ->assertJsonPath('document.totals.delivery_charge', 25000)
            ->assertJsonPath('document.totals.deposit_amount', 150000);

        // Re-issuing returns the exact same PF-0001 idempotently
        $this->postJson("/api/v1/rental-orders/{$orderId}/proforma")
            ->assertOk()
            ->assertJsonPath('document.document_number', 'PF-0001');

        // Packlist issuance consolidates owned (140) + supplier (45) = 185 and excludes ALL prices/costs
        $packlistRes = $this->postJson("/api/v1/rental-orders/{$orderId}/packlist")
            ->assertOk()
            ->assertJsonPath('document.document_number', 'PK-0001')
            ->assertJsonPath('document.price_free', true)
            ->assertJsonPath('document.items.0.total_qty', 185)
            ->assertJsonCount(2, 'document.items.0.sources')
            ->assertJsonPath('document.summary.total_units', 185);

        $rawPacklistJson = $packlistRes->getContent();
        $this->assertStringNotContainsString('unit_rate', $rawPacklistJson);
        $this->assertStringNotContainsString('line_subtotal', $rawPacklistJson);
        $this->assertStringNotContainsString('supplier_unit_cost', $rawPacklistJson);
        $this->assertStringNotContainsString('supplier_total_cost', $rawPacklistJson);
        $this->assertStringNotContainsString('total_amount', $rawPacklistJson);
        $this->assertStringNotContainsString('deposit_amount', $rawPacklistJson);
    }

    public function test_partial_and_full_dispatch_updates_stock_movements_availability_and_delivery_notes(): void
    {
        $f = $this->seedConfirmedMixedOrder();
        $order = $f['order'];
        $allocOwned = $order->items[0]->allocations[0];
        $allocSupplier = $order->items[0]->allocations[1];

        Sanctum::actingAs($f['store']);

        // Batch 1 partial dispatch: 100 of 140 owned, 25 of 45 supplier
        $disp1 = $this->postJson("/api/v1/rental-orders/{$order->id}/dispatch", [
            'dispatch_date' => '2026-11-01',
            'driver_name' => 'Jean Bosco',
            'driver_phone' => '+250 788 222 333',
            'vehicle_plate' => 'RAF 412 B',
            'receiver_name' => 'Eric',
            'items' => [
                ['order_allocation_id' => $allocOwned->id, 'quantity' => 100],
                ['order_allocation_id' => $allocSupplier->id, 'quantity' => 25],
            ],
        ]);

        $disp1->assertCreated()
            ->assertJsonPath('dispatch.dispatch_number', 'DSP-0001')
            ->assertJsonPath('dispatch.delivery_note_number', 'DN-0001')
            ->assertJsonPath('dispatch.total_units', 125);

        $dispatchId = $disp1->json('dispatch.id');

        // Physical balance updated cleanly: 160 -> 60 in yard, 0 -> 100 out
        $balance = StockBalance::query()
            ->where('material_id', $f['material']->id)
            ->where('location_id', $f['yard']->id)
            ->firstOrFail();
        $this->assertSame(60, $balance->available_qty);
        $this->assertSame(100, $balance->out_qty);

        // StockMovement recorded for owned & supplier dispatch
        $this->assertSame(2, StockMovement::query()->where('movement_type', StockMovementType::RentalDispatchOut->value)->count());

        // Availability engine does NOT double-count out_qty against reserved_or_out:
        // During Nov 2-4: 160 owned rentable - 140 reserved/out = 20 free
        $this->getJson("/api/v1/availability?material_id={$f['material']->id}&start_date=2026-11-02&end_date=2026-11-04")
            ->assertOk()
            ->assertJsonPath('data.0.owned_total_rentable', 160)
            ->assertJsonPath('data.0.reserved_or_out', 140)
            ->assertJsonPath('data.0.available_for_dates', 20);

        // Future non-overlapping dates (Nov 10-12) still see full 160 fleet available
        $this->getJson("/api/v1/availability?material_id={$f['material']->id}&start_date=2026-11-10&end_date=2026-11-12")
            ->assertOk()
            ->assertJsonPath('data.0.reserved_or_out', 0)
            ->assertJsonPath('data.0.available_for_dates', 160);

        // Attempting to over-dispatch remaining owned (45 when only 40 left) fails with 422
        $this->postJson("/api/v1/rental-orders/{$order->id}/dispatch", [
            'dispatch_date' => '2026-11-02',
            'driver_name' => 'Jean Bosco',
            'items' => [
                ['order_allocation_id' => $allocOwned->id, 'quantity' => 45],
            ],
        ])->assertStatus(422);

        // Batch 2 completes remaining 40 owned + 20 supplier
        $this->postJson("/api/v1/rental-orders/{$order->id}/dispatch", [
            'dispatch_date' => '2026-11-02',
            'driver_name' => 'Jean Bosco',
            'vehicle_plate' => 'RAF 412 B',
            'items' => [
                ['order_allocation_id' => $allocOwned->id, 'quantity' => 40],
                ['order_allocation_id' => $allocSupplier->id, 'quantity' => 20],
            ],
        ])->assertCreated()->assertJsonPath('dispatch.delivery_note_number', 'DN-0002');

        $balance->refresh();
        $this->assertSame(20, $balance->available_qty);
        $this->assertSame(140, $balance->out_qty);

        // Delivery Note payload & Global Search
        $this->getJson("/api/v1/dispatches/{$dispatchId}/delivery-note")
            ->assertOk()
            ->assertJsonPath('document.document_number', 'DN-0001')
            ->assertJsonPath('document.logistics.driver_name', 'Jean Bosco')
            ->assertJsonPath('document.total_units', 125);

        $searchRes = $this->getJson('/api/v1/search?q=DN-0001')->assertOk();
        $this->assertContains('dispatches', collect($searchRes->json('groups'))->pluck('key')->all());
    }

    public function test_day5_rbac_and_draft_dispatch_guard(): void
    {
        $f = $this->seedConfirmedMixedOrder();
        $order = $f['order'];

        // Store cannot access financial Proforma endpoints (403), CAN view packlist & dispatch
        Sanctum::actingAs($f['store']);
        $this->getJson("/api/v1/rental-orders/{$order->id}/documents/proforma")->assertForbidden();
        $this->postJson("/api/v1/rental-orders/{$order->id}/proforma")->assertForbidden();
        $this->postJson("/api/v1/rental-orders/{$order->id}/packlist")->assertOk();

        // Sales cannot execute physical warehouse dispatch (403)
        Sanctum::actingAs($f['sales']);
        $this->postJson("/api/v1/rental-orders/{$order->id}/dispatch", [
            'dispatch_date' => '2026-11-01',
            'driver_name' => 'Blocked Driver',
            'items' => [[
                'order_allocation_id' => $order->items[0]->allocations[0]->id,
                'quantity' => 5,
            ]],
        ])->assertForbidden();

        // Draft order cannot be dispatched
        $draft = app(RentalOrderService::class)->createOrder(
            data: [
                'customer_id' => $f['customer']->id,
                'start_date' => '2026-12-01',
                'expected_return_date' => '2026-12-05',
                'rate_period_type' => 'daily',
                'items' => [[
                    'material_id' => $f['material']->id,
                    'requested_qty' => 10,
                    'allocations' => [[
                        'source_type' => 'owned',
                        'location_id' => $f['yard']->id,
                        'allocated_qty' => 10,
                    ]],
                ]],
            ],
            actor: $f['admin'],
            confirmImmediately: false,
        );

        Sanctum::actingAs($f['admin']);
        $this->postJson("/api/v1/rental-orders/{$draft->id}/dispatch", [
            'dispatch_date' => '2026-12-01',
            'driver_name' => 'Test Driver',
            'items' => [[
                'order_allocation_id' => $draft->items[0]->allocations[0]->id,
                'quantity' => 5,
            ]],
        ])->assertStatus(422);
    }
}
