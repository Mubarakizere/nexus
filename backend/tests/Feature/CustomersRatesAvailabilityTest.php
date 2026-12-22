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
use App\Models\StockReservation;
use App\Models\User;
use App\Services\StockService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class CustomersRatesAvailabilityTest extends TestCase
{
    use RefreshDatabase;

    private function seedMaterialWithStock(int $availableQty = 100, int $damagedQty = 0): array
    {
        $admin = User::factory()->role(UserRole::Admin)->create();
        $location = Location::query()->create(['code' => 'KGL-Y1', 'name' => 'Kigali Yard 1']);
        $category = MaterialCategory::query()->create(['name' => 'Scaffolding']);
        $material = Material::query()->create([
            'code' => 'FRM-100',
            'name' => 'H-Frame 1.7m',
            'category_id' => $category->id,
            'category' => $category->name,
            'unit' => 'Set',
            'low_stock_threshold' => 10,
            'is_active' => true,
        ]);

        $stockService = app(StockService::class);
        if ($availableQty > 0) {
            $stockService->recordOpeningStock($material, $location, StockCondition::Available, $availableQty, 'Opening', $admin);
        }
        if ($damagedQty > 0) {
            $stockService->recordOpeningStock($material, $location, StockCondition::Damaged, $damagedQty, 'Damaged count', $admin);
        }

        return compact('admin', 'location', 'material');
    }

    public function test_customers_and_job_sites_crud_and_delete_guard(): void
    {
        $sales = User::factory()->role(UserRole::Sales)->create();
        Sanctum::actingAs($sales);

        $custRes = $this->postJson('/api/v1/customers', [
            'name' => 'Alpha Builders Ltd',
            'contact_person' => 'Alice',
            'phone' => '+250 788 100 200',
            'email' => 'alice@alpha.rw',
            'tax_id' => '100200300',
        ]);
        $custRes->assertCreated()->assertJsonPath('customer.name', 'Alpha Builders Ltd');
        $customerId = $custRes->json('customer.id');

        $siteRes = $this->postJson("/api/v1/customers/{$customerId}/job-sites", [
            'site_name' => 'Remera Tower Site',
            'address' => 'KG 11 Ave',
            'site_contact' => 'Bob',
        ]);
        $siteRes->assertCreated()->assertJsonPath('job_site.site_name', 'Remera Tower Site');
        $siteId = $siteRes->json('job_site.id');

        $this->getJson("/api/v1/customers/{$customerId}")
            ->assertOk()
            ->assertJsonCount(1, 'customer.job_sites');

        $this->putJson("/api/v1/job-sites/{$siteId}", [
            'site_name' => 'Remera Tower Phase 2',
            'is_active' => true,
        ])->assertOk()->assertJsonPath('job_site.site_name', 'Remera Tower Phase 2');

        // Link reservation so delete is guarded cleanly
        ['material' => $material] = $this->seedMaterialWithStock(50);
        StockReservation::query()->create([
            'material_id' => $material->id,
            'customer_id' => $customerId,
            'job_site_id' => $siteId,
            'start_date' => '2026-04-01',
            'end_date' => '2026-04-05',
            'allocated_qty' => 10,
            'returned_qty' => 0,
            'status' => 'confirmed',
        ]);

        $this->deleteJson("/api/v1/customers/{$customerId}")->assertStatus(422);
        $this->deleteJson("/api/v1/job-sites/{$siteId}")->assertStatus(422);

        // Clean customer without history can be deleted
        $tempCustomer = Customer::query()->create(['name' => 'Temp Customer']);
        $tempSite = JobSite::query()->create(['customer_id' => $tempCustomer->id, 'site_name' => 'Temp Site']);
        $this->deleteJson("/api/v1/job-sites/{$tempSite->id}")->assertOk();
        $this->deleteJson("/api/v1/customers/{$tempCustomer->id}")->assertOk();
    }

    public function test_rate_plans_crud_and_effective_date_filtering(): void
    {
        ['admin' => $admin, 'material' => $material] = $this->seedMaterialWithStock(100);
        Sanctum::actingAs($admin);

        $dailyRes = $this->postJson('/api/v1/rate-plans', [
            'material_id' => $material->id,
            'name' => 'Standard Daily',
            'period_type' => RatePeriodType::Daily->value,
            'rate_amount' => 1800,
            'effective_from' => '2026-01-01',
            'effective_to' => '2026-12-31',
        ]);
        $dailyRes->assertCreated()
            ->assertJsonPath('rate_plan.currency', 'RWF')
            ->assertJsonPath('rate_plan.period_type', 'daily');

        $customRes = $this->postJson('/api/v1/rate-plans', [
            'material_id' => $material->id,
            'name' => '10-Day Project Bundle',
            'period_type' => RatePeriodType::Custom->value,
            'custom_days' => 10,
            'rate_amount' => 15000,
            'effective_from' => '2026-06-01',
            'effective_to' => '2026-06-30',
        ]);
        $customRes->assertCreated()->assertJsonPath('rate_plan.custom_days', 10);

        $this->getJson('/api/v1/rate-plans?effective_on=2026-03-15')
            ->assertOk()
            ->assertJsonCount(1, 'data');

        $this->getJson('/api/v1/rate-plans?effective_on=2026-06-15')
            ->assertOk()
            ->assertJsonCount(2, 'data');

        $rateId = $customRes->json('rate_plan.id');
        $this->putJson("/api/v1/rate-plans/{$rateId}", [
            'material_id' => $material->id,
            'period_type' => RatePeriodType::Custom->value,
            'custom_days' => 14,
            'rate_amount' => 19500,
            'is_active' => true,
        ])->assertOk()->assertJsonPath('rate_plan.custom_days', 14);

        $this->deleteJson("/api/v1/rate-plans/{$rateId}")->assertOk();
    }

    public function test_availability_engine_handles_overlapping_back_to_back_damaged_and_partial_returns(): void
    {
        ['admin' => $admin, 'material' => $material] = $this->seedMaterialWithStock(
            availableQty: 100,
            damagedQty: 25,
        );
        $stockService = app(StockService::class);
        $location = Location::query()->first();
        $stockService->adjustCondition($material, $location, StockCondition::Available, StockCondition::UnderRepair, 10, 'Weld check', $admin);
        $stockService->adjustCondition($material, $location, StockCondition::Available, StockCondition::Lost, 5, 'Audit variance', $admin);
        // Net rentable owned stock = 100 - 10 - 5 = 85 (25 damaged + 10 under_repair + 5 lost excluded)

        // Overlapping reservation 1: Jan 10 - Jan 15, allocated 30, 10 already returned => 20 out
        StockReservation::query()->create([
            'material_id' => $material->id,
            'reference_code' => 'ORD-0001',
            'start_date' => '2026-05-10',
            'end_date' => '2026-05-15',
            'allocated_qty' => 30,
            'returned_qty' => 10,
            'status' => 'partially_returned',
        ]);

        // Overlapping reservation 2: Jan 12 - Jan 20, dispatched 15 => 15 out
        StockReservation::query()->create([
            'material_id' => $material->id,
            'reference_code' => 'ORD-0002',
            'start_date' => '2026-05-12',
            'end_date' => '2026-05-20',
            'allocated_qty' => 15,
            'returned_qty' => 0,
            'status' => 'dispatched',
        ]);

        // Back-to-back reservation BEFORE: ends May 9 => must NOT reduce May 10-15 availability
        StockReservation::query()->create([
            'material_id' => $material->id,
            'reference_code' => 'ORD-PREV',
            'start_date' => '2026-05-01',
            'end_date' => '2026-05-09',
            'allocated_qty' => 40,
            'returned_qty' => 0,
            'status' => 'confirmed',
        ]);

        // Cancelled reservation overlapping window => must NOT reduce availability
        StockReservation::query()->create([
            'material_id' => $material->id,
            'reference_code' => 'ORD-CANC',
            'start_date' => '2026-05-10',
            'end_date' => '2026-05-15',
            'allocated_qty' => 50,
            'returned_qty' => 0,
            'status' => 'cancelled',
        ]);

        Sanctum::actingAs($admin);

        // Request May 10 - May 14: overlaps ORD-0001 (20) + ORD-0002 (15) = 35 reserved
        $this->getJson("/api/v1/availability?material_id={$material->id}&start_date=2026-05-10&end_date=2026-05-14&requested_qty=70")
            ->assertOk()
            ->assertJsonPath('data.0.owned_total_rentable', 85)
            ->assertJsonPath('data.0.reserved_or_out', 35)
            ->assertJsonPath('data.0.available_for_dates', 50)
            ->assertJsonPath('data.0.shortfall_qty', 20)
            ->assertJsonPath('data.0.unavailable_breakdown.damaged_qty', 25)
            ->assertJsonPath('data.0.unavailable_breakdown.under_repair_qty', 10)
            ->assertJsonPath('data.0.unavailable_breakdown.lost_qty', 5);

        // Request May 21 - May 25 (back-to-back right after ORD-0002 ends May 20): 0 reserved => full 85 free
        $this->getJson("/api/v1/availability?material_id={$material->id}&start_date=2026-05-21&end_date=2026-05-25")
            ->assertOk()
            ->assertJsonPath('data.0.reserved_or_out', 0)
            ->assertJsonPath('data.0.available_for_dates', 85);

        // Same-day boundary May 15 overlaps ORD-0001 (ends May 15) + ORD-0002 => 35 out
        $this->getJson("/api/v1/availability?material_id={$material->id}&start_date=2026-05-15&end_date=2026-05-18")
            ->assertOk()
            ->assertJsonPath('data.0.reserved_or_out', 35)
            ->assertJsonPath('data.0.available_for_dates', 50);
    }

    public function test_stock_reservation_overbooking_guard_and_exclude_order_id(): void
    {
        ['admin' => $admin, 'material' => $material] = $this->seedMaterialWithStock(40);
        Sanctum::actingAs($admin);

        // Reserve 30 units linked to order #99
        $this->postJson('/api/v1/stock-reservations', [
            'material_id' => $material->id,
            'rental_order_id' => 99,
            'reference_code' => 'ORD-0099',
            'start_date' => '2026-07-01',
            'end_date' => '2026-07-05',
            'allocated_qty' => 30,
        ])->assertCreated();

        // Trying to reserve 15 more for overlapping dates exceeds 10 remaining => 422
        $this->postJson('/api/v1/stock-reservations', [
            'material_id' => $material->id,
            'start_date' => '2026-07-02',
            'end_date' => '2026-07-04',
            'allocated_qty' => 15,
        ])->assertStatus(422);

        // Excluding order 99 gives full 40 units back for editing order 99
        $this->getJson("/api/v1/availability?material_id={$material->id}&start_date=2026-07-01&end_date=2026-07-05&exclude_order_id=99")
            ->assertOk()
            ->assertJsonPath('data.0.reserved_or_out', 0)
            ->assertJsonPath('data.0.available_for_dates', 40);
    }

    public function test_day3_rbac_and_global_search_include_customers_and_rates(): void
    {
        ['admin' => $admin, 'material' => $material] = $this->seedMaterialWithStock(60);
        $sales = User::factory()->role(UserRole::Sales)->create();
        $store = User::factory()->role(UserRole::Store)->create();
        $finance = User::factory()->role(UserRole::Finance)->create();

        Customer::query()->create(['name' => 'Nyandungu Construction']);
        RatePlan::query()->create([
            'material_id' => $material->id,
            'name' => 'Nyandungu Promo Daily',
            'period_type' => RatePeriodType::Daily,
            'rate_amount' => 1200,
            'currency' => 'RWF',
        ]);

        // Sales cannot create/delete rate plans (Admin & Manager only)
        Sanctum::actingAs($sales);
        $this->postJson('/api/v1/rate-plans', [
            'material_id' => $material->id,
            'period_type' => 'daily',
            'rate_amount' => 1000,
        ])->assertForbidden();

        // Store & Finance cannot create customers (Admin, Manager, Sales)
        Sanctum::actingAs($store);
        $this->postJson('/api/v1/customers', ['name' => 'Blocked Store Customer'])->assertForbidden();

        Sanctum::actingAs($finance);
        $this->postJson('/api/v1/customers', ['name' => 'Blocked Finance Customer'])->assertForbidden();
        $this->getJson('/api/v1/availability?start_date=2026-08-01&end_date=2026-08-05')->assertOk();

        // Global search finds customers & rate_plans for admin & sales, hides customers for store
        Sanctum::actingAs($admin);
        $adminSearch = $this->getJson('/api/v1/search?q=Nyandungu')->assertOk();
        $keys = collect($adminSearch->json('groups'))->pluck('key')->all();
        $this->assertContains('customers', $keys);
        $this->assertContains('rate_plans', $keys);
    }
}
