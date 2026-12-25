<?php

namespace Tests\Feature;

use App\Enums\PaymentMethod;
use App\Enums\RatePeriodType;
use App\Enums\StockCondition;
use App\Enums\UserRole;
use App\Models\AuditLog;
use App\Models\Customer;
use App\Models\JobSite;
use App\Models\Location;
use App\Models\Material;
use App\Models\MaterialCategory;
use App\Models\RatePlan;
use App\Models\Supplier;
use App\Models\User;
use App\Services\InvoiceService;
use App\Services\RentalOrderService;
use App\Services\StockService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ReportsAndExportsTest extends TestCase
{
    use RefreshDatabase;

    /**
     * @return array<string, mixed>
     */
    private function seedReportingDataset(): array
    {
        $admin = User::factory()->role(UserRole::Admin)->create();
        $manager = User::factory()->role(UserRole::Manager)->create();
        $sales = User::factory()->role(UserRole::Sales)->create();
        $finance = User::factory()->role(UserRole::Finance)->create();
        $store = User::factory()->role(UserRole::Store)->create();

        $yard = Location::query()->create(['code' => 'KGL-MAIN', 'name' => 'Main Yard']);
        $supplier = Supplier::query()->create(['name' => 'Alpha Scaffolding Suppliers']);
        $category = MaterialCategory::query()->create(['name' => 'Props']);

        $prop = Material::query()->create([
            'code' => 'PRP-350',
            'name' => 'Steel Prop 3.5m',
            'category_id' => $category->id,
            'category' => $category->name,
            'unit' => 'Piece',
            'low_stock_threshold' => 15,
            'replacement_value' => 50000,
            'is_active' => true,
        ]);

        app(StockService::class)->recordOpeningStock(
            $prop,
            $yard,
            StockCondition::Available,
            100,
            'Initial stock',
            $admin,
        );

        RatePlan::query()->create([
            'material_id' => $prop->id,
            'name' => 'Daily',
            'period_type' => RatePeriodType::Daily,
            'rate_amount' => 1000,
            'currency' => 'RWF',
            'is_active' => true,
        ]);

        $custA = Customer::query()->create(['name' => 'Summit Contractors Ltd', 'phone' => '0788100200']);
        $siteA = JobSite::query()->create(['customer_id' => $custA->id, 'site_name' => 'Nyarutarama Site']);

        $custB = Customer::query()->create(['name' => 'Kigali Ridge Builders', 'phone' => '0788300400']);
        $siteB = JobSite::query()->create(['customer_id' => $custB->id, 'site_name' => 'Gisozi Plaza']);

        // Order 1 (Cust A): Mixed source (owned 40 + supplier 20), dispatched all 60, partial return with damage/repair/lost
        $order1 = app(RentalOrderService::class)->createOrder(
            data: [
                'customer_id' => $custA->id,
                'job_site_id' => $siteA->id,
                'start_date' => today()->subDays(20)->format('Y-m-d'),
                'expected_return_date' => today()->subDays(5)->format('Y-m-d'),
                'rate_period_type' => 'daily',
                'items' => [[
                    'material_id' => $prop->id,
                    'requested_qty' => 60,
                    'allocations' => [
                        [
                            'source_type' => 'owned',
                            'location_id' => $yard->id,
                            'allocated_qty' => 40,
                        ],
                        [
                            'source_type' => 'supplier',
                            'supplier_id' => $supplier->id,
                            'allocated_qty' => 20,
                            'supplier_unit_cost' => 500,
                            'supplier_return_due_date' => today()->addDays(2)->format('Y-m-d'),
                            'delivery_mode' => 'via_nexus',
                        ],
                    ],
                ]],
            ],
            actor: $admin,
            confirmImmediately: true,
        );

        Sanctum::actingAs($store);
        $this->postJson("/api/v1/rental-orders/{$order1->id}/dispatch", [
            'dispatch_date' => today()->subDays(20)->format('Y-m-d'),
            'driver_name' => 'Bosco',
            'vehicle_plate' => 'RAE 100 A',
            'items' => [
                ['order_allocation_id' => $order1->items[0]->allocations[0]->id, 'quantity' => 40],
                ['order_allocation_id' => $order1->items[0]->allocations[1]->id, 'quantity' => 20],
            ],
        ])->assertCreated();

        $this->postJson("/api/v1/rental-orders/{$order1->id}/returns", [
            'return_date' => today()->subDays(1)->format('Y-m-d'),
            'items' => [[
                'order_allocation_id' => $order1->items[0]->allocations[0]->id,
                'returned_good_qty' => 20,
                'damaged_qty' => 5,
                'under_repair_qty' => 3,
                'lost_qty' => 2,
                'repair_fee' => 12000,
                'lost_fee' => 100000,
            ]],
        ])->assertCreated();

        // Order 2 (Cust B): Owned 10, invoice 45 days overdue (31_60 bucket) + partial payment
        $order2 = app(RentalOrderService::class)->createOrder(
            data: [
                'customer_id' => $custB->id,
                'job_site_id' => $siteB->id,
                'start_date' => today()->subDays(60)->format('Y-m-d'),
                'expected_return_date' => today()->subDays(51)->format('Y-m-d'),
                'rate_period_type' => 'daily',
                'items' => [[
                    'material_id' => $prop->id,
                    'requested_qty' => 10,
                    'allocations' => [[
                        'source_type' => 'owned',
                        'location_id' => $yard->id,
                        'allocated_qty' => 10,
                    ]],
                ]],
            ],
            actor: $admin,
            confirmImmediately: true,
        );

        // Order 3 (Cust A): 95+ days overdue invoice (90_plus bucket)
        $order3 = app(RentalOrderService::class)->createOrder(
            data: [
                'customer_id' => $custA->id,
                'job_site_id' => $siteA->id,
                'start_date' => today()->subDays(120)->format('Y-m-d'),
                'expected_return_date' => today()->subDays(111)->format('Y-m-d'),
                'rate_period_type' => 'daily',
                'items' => [[
                    'material_id' => $prop->id,
                    'requested_qty' => 5,
                    'allocations' => [[
                        'source_type' => 'owned',
                        'location_id' => $yard->id,
                        'allocated_qty' => 5,
                    ]],
                ]],
            ],
            actor: $admin,
            confirmImmediately: true,
        );

        $invSvc = app(InvoiceService::class);
        $inv1 = $invSvc->issueForOrder($order1->fresh(), [
            'issue_date' => today()->subDays(15)->format('Y-m-d'),
            'due_date' => today()->subDays(10)->format('Y-m-d'), // 1_30 bucket
        ], $finance);

        $invSvc->recordPayment($inv1, [
            'payment_date' => today()->subDays(5)->format('Y-m-d'),
            'amount' => 200000,
            'payment_method' => PaymentMethod::BankTransfer->value,
        ], $finance);

        $inv2 = $invSvc->issueForOrder($order2->fresh(), [
            'issue_date' => today()->subDays(55)->format('Y-m-d'),
            'due_date' => today()->subDays(45)->format('Y-m-d'), // 31_60 bucket
        ], $finance);

        $inv3 = $invSvc->issueForOrder($order3->fresh(), [
            'issue_date' => today()->subDays(110)->format('Y-m-d'),
            'due_date' => today()->subDays(95)->format('Y-m-d'), // 90_plus bucket
        ], $finance);

        return compact('admin', 'manager', 'sales', 'finance', 'store', 'yard', 'supplier', 'prop', 'custA', 'custB', 'order1', 'order2', 'order3', 'inv1', 'inv2', 'inv3');
    }

    public function test_all_7_management_reports_return_accurate_transactional_data(): void
    {
        $fx = $this->seedReportingDataset();

        Sanctum::actingAs($fx['manager']);

        // 1. Rentals & Revenue by Period
        $r1 = $this->getJson('/api/v1/reports/rentals-revenue')->assertOk()->json('report');
        $this->assertSame(3, $r1['summary']['total_orders']);
        $this->assertEquals(200000.0, (float) $r1['summary']['total_collected_revenue']);
        $this->assertGreaterThan(0, count($r1['rows']));

        // 2. Customer Rental History & Balances
        $r2 = $this->getJson('/api/v1/reports/customer-balances')->assertOk()->json('report');
        $this->assertSame(2, $r2['summary']['customers_count']);
        $this->assertEquals(200000.0, (float) $r2['summary']['total_paid']);
        $this->assertGreaterThan(0, $r2['summary']['total_balance_due']);

        // Filter by custB
        $r2Filtered = $this->getJson("/api/v1/reports/customer-balances?customer_id={$fx['custB']->id}")
            ->assertOk()
            ->json('report');
        $this->assertCount(1, $r2Filtered['rows']);
        $this->assertSame($fx['custB']->name, $r2Filtered['rows'][0]['customer_name']);

        // 3. Upcoming & Overdue Customer Returns
        $r3 = $this->getJson('/api/v1/reports/customer-returns')->assertOk()->json('report');
        $this->assertSame(1, $r3['summary']['orders_count']);
        $this->assertSame(1, $r3['summary']['overdue_count']);
        $this->assertSame(30, $r3['summary']['total_remaining_out_qty']); // 60 dispatched - 30 returned = 30

        // 4. Stock Status Breakdown (available, reserved, out, damaged, under_repair, lost)
        $r4 = $this->getJson('/api/v1/reports/stock-status')->assertOk()->json('report');
        $this->assertCount(1, $r4['rows']);
        $stockRow = $r4['rows'][0];
        $this->assertSame(80, $stockRow['available_qty']);
        $this->assertSame(10, $stockRow['out_qty']);
        $this->assertSame(5, $stockRow['damaged_qty']);
        $this->assertSame(3, $stockRow['under_repair_qty']);
        $this->assertSame(2, $stockRow['lost_qty']);

        // 5. Owned vs. Supplier-Rented & Supplier Costs
        $r5 = $this->getJson('/api/v1/reports/owned-vs-supplier')->assertOk()->json('report');
        $this->assertSame(55, $r5['summary']['total_owned_units']); // 40 + 10 + 5
        $this->assertSame(20, $r5['summary']['total_supplier_units']);
        $this->assertEquals(160000.0, (float) $r5['summary']['total_supplier_cost']); // 20 units * 500 * 16 days
        $this->assertCount(1, $r5['summary']['supplier_breakdown']);

        // 6. Payment Status & Invoice Ageing
        $r6 = $this->getJson('/api/v1/reports/invoice-ageing')->assertOk()->json('report');
        $buckets = $r6['summary']['buckets'];
        $this->assertEquals((float) $fx['inv1']->fresh()->balance_due, (float) $buckets['days_1_30']);
        $this->assertEquals((float) $fx['inv2']->fresh()->balance_due, (float) $buckets['days_31_60']);
        $this->assertEquals((float) $fx['inv3']->fresh()->balance_due, (float) $buckets['days_90_plus']);

        // 7. Lost or Damaged Materials by Period & Job
        $r7 = $this->getJson('/api/v1/reports/damage-loss')->assertOk()->json('report');
        $this->assertSame(1, $r7['summary']['incidents_count']);
        $this->assertSame(5, $r7['summary']['total_damaged_qty']);
        $this->assertSame(3, $r7['summary']['total_under_repair_qty']);
        $this->assertSame(2, $r7['summary']['total_lost_qty']);
        $this->assertEquals(12000.0, (float) $r7['summary']['total_repair_fee']);
        $this->assertEquals(100000.0, (float) $r7['summary']['total_replacement_fee']);
        $this->assertEquals(112000.0, (float) $r7['summary']['total_recovery_charged']);
    }

    public function test_csv_exports_and_rbac_enforcement_across_all_reports(): void
    {
        $fx = $this->seedReportingDataset();

        // Store role must be blocked (403)
        Sanctum::actingAs($fx['store']);
        foreach (['rentals-revenue', 'customer-balances', 'customer-returns', 'stock-status', 'owned-vs-supplier', 'invoice-ageing', 'damage-loss'] as $key) {
            $this->getJson("/api/v1/reports/{$key}")->assertForbidden();
        }

        // Sales and Finance can read/export reports
        Sanctum::actingAs($fx['sales']);
        $this->getJson('/api/v1/reports/stock-status')->assertOk();

        Sanctum::actingAs($fx['finance']);
        $csvRes = $this->get('/api/v1/reports/invoice-ageing/csv')->assertOk();
        $this->assertStringContainsString('text/csv', (string) $csvRes->headers->get('Content-Type'));
        $body = $csvRes->getContent();
        $this->assertStringContainsString('Invoice #', $body);
        $this->assertStringContainsString($fx['inv1']->invoice_number, $body);

        // Alternate ?export=csv query param also works cleanly
        $altCsv = $this->get('/api/v1/reports/damage-loss?export=csv')->assertOk();
        $this->assertStringContainsString('PRP-350', $altCsv->getContent());

        // AuditLog tracks report.exported
        $this->assertSame(2, AuditLog::query()->where('action', 'report.exported')->count());
    }
}
