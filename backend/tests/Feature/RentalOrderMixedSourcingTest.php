<?php

namespace Tests\Feature;

use App\Enums\RatePeriodType;
use App\Enums\StockCondition;
use App\Enums\UserRole;
use App\Models\CompanySetting;
use App\Models\Customer;
use App\Models\JobSite;
use App\Models\Location;
use App\Models\Material;
use App\Models\MaterialCategory;
use App\Models\RatePlan;
use App\Models\StockReservation;
use App\Models\Supplier;
use App\Models\User;
use App\Services\StockService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class RentalOrderMixedSourcingTest extends TestCase
{
    use RefreshDatabase;

    private function seedOrderFixtures(int $ownedQty = 100): array
    {
        $admin = User::factory()->role(UserRole::Admin)->create();
        $sales = User::factory()->role(UserRole::Sales)->create();
        $store = User::factory()->role(UserRole::Store)->create();
        $finance = User::factory()->role(UserRole::Finance)->create();

        $location = Location::query()->create(['code' => 'KGL-MAIN', 'name' => 'Main Yard']);
        $overflow = Location::query()->create(['code' => 'KGL-OVF', 'name' => 'Overflow Yard']);
        $supplier = Supplier::query()->create(['name' => 'Kigali Steel Supply']);
        $category = MaterialCategory::query()->create(['name' => 'Scaffolding']);

        $material = Material::query()->create([
            'code' => 'FRM-H170',
            'name' => 'H-Frame 1.7m',
            'category_id' => $category->id,
            'category' => $category->name,
            'unit' => 'Set',
            'is_active' => true,
        ]);

        app(StockService::class)->recordOpeningStock(
            $material,
            $location,
            StockCondition::Available,
            $ownedQty,
            'Opening count',
            $admin,
        );

        $dailyRate = RatePlan::query()->create([
            'material_id' => $material->id,
            'name' => 'Standard Daily',
            'period_type' => RatePeriodType::Daily,
            'rate_amount' => 1800,
            'currency' => 'RWF',
            'is_active' => true,
        ]);

        $customer = Customer::query()->create(['name' => 'Horizon Builders Ltd']);
        $jobSite = JobSite::query()->create([
            'customer_id' => $customer->id,
            'site_name' => 'Kigali Heights Annex',
        ]);

        return compact(
            'admin',
            'sales',
            'store',
            'finance',
            'location',
            'overflow',
            'supplier',
            'material',
            'dailyRate',
            'customer',
            'jobSite',
        );
    }

    public function test_mixed_source_order_confirmation_reserves_owned_stock_and_tracks_supplier_shortfall(): void
    {
        $f = $this->seedOrderFixtures(ownedQty: 100);

        // Existing hold takes 20 units -> 80 owned free
        StockReservation::query()->create([
            'material_id' => $f['material']->id,
            'location_id' => $f['location']->id,
            'reference_code' => 'HOLD-OLD',
            'start_date' => '2026-06-01',
            'end_date' => '2026-06-10',
            'allocated_qty' => 20,
            'returned_qty' => 0,
            'status' => 'confirmed',
        ]);

        Sanctum::actingAs($f['sales']);

        // Request 120 sets for 5 inclusive days (2026-06-01 .. 2026-06-05):
        // 80 owned + 40 supplier = 120
        $res = $this->postJson('/api/v1/rental-orders', [
            'customer_id' => $f['customer']->id,
            'job_site_id' => $f['jobSite']->id,
            'start_date' => '2026-06-01',
            'expected_return_date' => '2026-06-05',
            'rate_period_type' => 'daily',
            'delivery_charge' => 15000,
            'deposit_amount' => 100000,
            'confirm' => true,
            'items' => [
                [
                    'material_id' => $f['material']->id,
                    'requested_qty' => 120,
                    'allocations' => [
                        [
                            'source_type' => 'owned',
                            'location_id' => $f['location']->id,
                            'allocated_qty' => 80,
                        ],
                        [
                            'source_type' => 'supplier',
                            'supplier_id' => $f['supplier']->id,
                            'allocated_qty' => 40,
                            'supplier_unit_cost' => 1200,
                            'supplier_return_due_date' => '2026-06-05',
                            'delivery_mode' => 'via_nexus',
                        ],
                    ],
                ],
            ],
        ]);

        $res->assertCreated()
            ->assertJsonPath('rental_order.status', 'confirmed')
            ->assertJsonPath('rental_order.is_mixed_source', true)
            ->assertJsonPath('rental_order.sourcing_summary', 'mixed')
            ->assertJsonPath('rental_order.owned_total_qty', 80)
            ->assertJsonPath('rental_order.supplier_total_qty', 40)
            // 120 * 1800 * 5 days = 1,080,000 subtotal + 15,000 delivery = 1,095,000 total
            ->assertJsonPath('rental_order.subtotal', 1080000)
            ->assertJsonPath('rental_order.total_amount', 1095000)
            // Supplier cost: 40 * 1200 * 5 = 240,000
            ->assertJsonPath('rental_order.supplier_total_cost', 240000);

        // Availability now drops to 0 owned free on 2026-06-02..2026-06-04
        $this->getJson("/api/v1/availability?material_id={$f['material']->id}&start_date=2026-06-02&end_date=2026-06-04")
            ->assertOk()
            ->assertJsonPath('data.0.reserved_or_out', 100)
            ->assertJsonPath('data.0.available_for_dates', 0);
    }

    public function test_overbooking_owned_stock_is_blocked_on_confirmation(): void
    {
        $f = $this->seedOrderFixtures(ownedQty: 100);
        Sanctum::actingAs($f['sales']);

        // Confirm Order 1 reserving 70 owned
        $this->postJson('/api/v1/rental-orders', [
            'customer_id' => $f['customer']->id,
            'start_date' => '2026-07-01',
            'expected_return_date' => '2026-07-05',
            'rate_period_type' => 'daily',
            'confirm' => true,
            'items' => [[
                'material_id' => $f['material']->id,
                'requested_qty' => 70,
                'allocations' => [[
                    'source_type' => 'owned',
                    'location_id' => $f['location']->id,
                    'allocated_qty' => 70,
                ]],
            ]],
        ])->assertCreated();

        // Save Draft Order 2 attempting 40 owned (only 30 free!)
        $draftRes = $this->postJson('/api/v1/rental-orders', [
            'customer_id' => $f['customer']->id,
            'start_date' => '2026-07-02',
            'expected_return_date' => '2026-07-04',
            'rate_period_type' => 'daily',
            'confirm' => false,
            'items' => [[
                'material_id' => $f['material']->id,
                'requested_qty' => 40,
                'allocations' => [[
                    'source_type' => 'owned',
                    'location_id' => $f['location']->id,
                    'allocated_qty' => 40,
                ]],
            ]],
        ])->assertCreated();

        $draftId = $draftRes->json('rental_order.id');

        // Confirming Draft Order 2 must fail with 422
        $this->postJson("/api/v1/rental-orders/{$draftId}/confirm")->assertStatus(422);
        $this->assertSame('draft', $this->getJson("/api/v1/rental-orders/{$draftId}")->json('rental_order.status'));
    }

    public function test_rate_plan_changes_do_not_rewrite_existing_order_snapshots(): void
    {
        $f = $this->seedOrderFixtures(ownedQty: 100);
        Sanctum::actingAs($f['admin']);

        $orderRes = $this->postJson('/api/v1/rental-orders', [
            'customer_id' => $f['customer']->id,
            'start_date' => '2026-08-01',
            'expected_return_date' => '2026-08-03',
            'rate_period_type' => 'daily',
            'confirm' => true,
            'items' => [[
                'material_id' => $f['material']->id,
                'requested_qty' => 10,
                'allocations' => [[
                    'source_type' => 'owned',
                    'location_id' => $f['location']->id,
                    'allocated_qty' => 10,
                ]],
            ]],
        ])->assertCreated();

        $orderId = $orderRes->json('rental_order.id');
        // 10 * 1800 * 3 days = 54,000
        $this->assertEquals(54000, $orderRes->json('rental_order.total_amount'));

        // Increase RatePlan from 1,800 to 3,500
        $this->putJson("/api/v1/rate-plans/{$f['dailyRate']->id}", [
            'material_id' => $f['material']->id,
            'period_type' => 'daily',
            'rate_amount' => 3500,
            'is_active' => true,
        ])->assertOk();

        // Historical order preserves unit_rate 1,800 and total 54,000
        $this->getJson("/api/v1/rental-orders/{$orderId}")
            ->assertOk()
            ->assertJsonPath('rental_order.items.0.unit_rate', 1800)
            ->assertJsonPath('rental_order.total_amount', 54000);
    }

    public function test_update_cancel_and_draft_delete_rules(): void
    {
        $f = $this->seedOrderFixtures(ownedQty: 100);
        Sanctum::actingAs($f['sales']);

        $orderRes = $this->postJson('/api/v1/rental-orders', [
            'customer_id' => $f['customer']->id,
            'start_date' => '2026-09-01',
            'expected_return_date' => '2026-09-05',
            'rate_period_type' => 'daily',
            'confirm' => true,
            'items' => [[
                'material_id' => $f['material']->id,
                'requested_qty' => 60,
                'allocations' => [[
                    'source_type' => 'owned',
                    'location_id' => $f['location']->id,
                    'allocated_qty' => 60,
                ]],
            ]],
        ])->assertCreated();

        $orderId = $orderRes->json('rental_order.id');

        // Updating confirmed order to 90 owned succeeds via excludeOrderId check
        $this->putJson("/api/v1/rental-orders/{$orderId}", [
            'customer_id' => $f['customer']->id,
            'start_date' => '2026-09-01',
            'expected_return_date' => '2026-09-05',
            'rate_period_type' => 'daily',
            'items' => [[
                'material_id' => $f['material']->id,
                'requested_qty' => 90,
                'allocations' => [[
                    'source_type' => 'owned',
                    'location_id' => $f['location']->id,
                    'allocated_qty' => 90,
                ]],
            ]],
        ])->assertOk()->assertJsonPath('rental_order.owned_total_qty', 90);

        // Confirmed order cannot be deleted directly
        $this->deleteJson("/api/v1/rental-orders/{$orderId}")->assertStatus(422);

        // Cancel releases stock hold completely
        $this->postJson("/api/v1/rental-orders/{$orderId}/cancel", ['reason' => 'Site postponed'])
            ->assertOk()
            ->assertJsonPath('rental_order.status', 'cancelled');

        $this->getJson("/api/v1/availability?material_id={$f['material']->id}&start_date=2026-09-01&end_date=2026-09-05")
            ->assertOk()
            ->assertJsonPath('data.0.reserved_or_out', 0)
            ->assertJsonPath('data.0.available_for_dates', 100);

        // Draft order can be deleted cleanly
        $draftId = $this->postJson('/api/v1/rental-orders', [
            'customer_id' => $f['customer']->id,
            'start_date' => '2026-09-10',
            'expected_return_date' => '2026-09-12',
            'rate_period_type' => 'daily',
            'confirm' => false,
            'items' => [[
                'material_id' => $f['material']->id,
                'requested_qty' => 15,
            ]],
        ])->assertCreated()->json('rental_order.id');

        $this->deleteJson("/api/v1/rental-orders/{$draftId}")->assertOk();
    }

    public function test_direct_delivery_policy_rbac_and_global_search(): void
    {
        $f = $this->seedOrderFixtures(ownedQty: 20);
        CompanySetting::current()->update(['allow_direct_supplier_delivery' => false]);

        Sanctum::actingAs($f['sales']);
        $this->postJson('/api/v1/rental-orders', [
            'customer_id' => $f['customer']->id,
            'start_date' => '2026-10-01',
            'expected_return_date' => '2026-10-05',
            'rate_period_type' => 'daily',
            'confirm' => false,
            'items' => [[
                'material_id' => $f['material']->id,
                'requested_qty' => 10,
                'allocations' => [[
                    'source_type' => 'supplier',
                    'supplier_id' => $f['supplier']->id,
                    'allocated_qty' => 10,
                    'delivery_mode' => 'direct_to_site',
                ]],
            ]],
        ])->assertStatus(422);

        $orderRes = $this->postJson('/api/v1/rental-orders', [
            'customer_id' => $f['customer']->id,
            'start_date' => '2026-10-01',
            'expected_return_date' => '2026-10-05',
            'rate_period_type' => 'daily',
            'confirm' => false,
            'items' => [[
                'material_id' => $f['material']->id,
                'requested_qty' => 10,
            ]],
        ])->assertCreated();

        $orderNumber = $orderRes->json('rental_order.order_number');

        // Store and Finance can read orders, cannot create or mutate
        Sanctum::actingAs($f['store']);
        $this->getJson('/api/v1/rental-orders')->assertOk();
        $this->postJson('/api/v1/rental-orders', [
            'customer_id' => $f['customer']->id,
            'start_date' => '2026-10-01',
            'expected_return_date' => '2026-10-05',
            'rate_period_type' => 'daily',
            'items' => [['material_id' => $f['material']->id, 'requested_qty' => 5]],
        ])->assertForbidden();

        // Global Search indexes rental_orders
        $searchRes = $this->getJson("/api/v1/search?q={$orderNumber}")->assertOk();
        $groupKeys = collect($searchRes->json('groups'))->pluck('key')->all();
        $this->assertContains('rental_orders', $groupKeys);
    }
}
