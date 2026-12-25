<?php

namespace Tests\Feature;

use App\Enums\NotificationCategory;
use App\Enums\RatePeriodType;
use App\Enums\StockCondition;
use App\Enums\UserRole;
use App\Models\Customer;
use App\Models\JobSite;
use App\Models\Location;
use App\Models\Material;
use App\Models\MaterialCategory;
use App\Models\RatePlan;
use App\Models\Supplier;
use App\Models\SystemNotification;
use App\Models\User;
use App\Services\RentalOrderService;
use App\Services\StockService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ControlCenterAndNotificationsTest extends TestCase
{
    use RefreshDatabase;

    /**
     * @return array<string, mixed>
     */
    private function seedOperationalScenario(): array
    {
        $admin = User::factory()->role(UserRole::Admin)->create();
        $manager = User::factory()->role(UserRole::Manager)->create();
        $sales = User::factory()->role(UserRole::Sales)->create();
        $store = User::factory()->role(UserRole::Store)->create();
        $finance = User::factory()->role(UserRole::Finance)->create();
        $inactiveStaff = User::factory()->role(UserRole::Admin)->create(['is_active' => false]);

        $yard = Location::query()->create(['code' => 'KGL-MAIN', 'name' => 'Main Yard']);
        $supplier = Supplier::query()->create(['name' => 'Kigali Steel Hire Ltd', 'phone' => '0788000999']);
        $category = MaterialCategory::query()->create(['name' => 'Scaffolds']);

        // Material 1: Low stock right from start (threshold 10, opening 15, after reserving/dispatching 12 -> 3 remaining <= 10)
        $prop = Material::query()->create([
            'code' => 'PRP-LOW',
            'name' => 'Steel Prop 3.5m',
            'category_id' => $category->id,
            'category' => $category->name,
            'unit' => 'Piece',
            'low_stock_threshold' => 10,
            'replacement_value' => 50000,
            'is_active' => true,
        ]);

        app(StockService::class)->recordOpeningStock(
            $prop,
            $yard,
            StockCondition::Available,
            15,
            'Opening stock',
            $admin,
        );

        RatePlan::query()->create([
            'material_id' => $prop->id,
            'name' => 'Daily Prop',
            'period_type' => RatePeriodType::Daily,
            'rate_amount' => 1000,
            'currency' => 'RWF',
            'is_active' => true,
        ]);

        $customer = Customer::query()->create([
            'name' => 'Horizon Towers Ltd',
            'contact_person' => 'Alice Uwase',
            'phone' => '0788111222',
            'email' => 'alice@horizontowers.rw',
        ]);

        $site = JobSite::query()->create([
            'customer_id' => $customer->id,
            'site_name' => 'Remera Site A',
            'address' => 'KG 11 Ave',
        ]);

        $pastStart = today()->subDays(10)->format('Y-m-d');
        $overdueDate = today()->subDays(2)->format('Y-m-d');
        $supplierDueYesterday = today()->subDay()->format('Y-m-d');

        // Dispatched mixed order overdue for customer return & overdue for supplier return
        $overdueOrder = app(RentalOrderService::class)->createOrder(
            data: [
                'customer_id' => $customer->id,
                'job_site_id' => $site->id,
                'start_date' => $pastStart,
                'expected_return_date' => $overdueDate,
                'rate_period_type' => 'daily',
                'items' => [[
                    'material_id' => $prop->id,
                    'requested_qty' => 20,
                    'allocations' => [
                        [
                            'source_type' => 'owned',
                            'location_id' => $yard->id,
                            'allocated_qty' => 12,
                        ],
                        [
                            'source_type' => 'supplier',
                            'supplier_id' => $supplier->id,
                            'allocated_qty' => 8,
                            'supplier_unit_cost' => 600,
                            'supplier_return_due_date' => $supplierDueYesterday,
                            'delivery_mode' => 'via_nexus',
                        ],
                    ],
                ]],
            ],
            actor: $admin,
            confirmImmediately: true,
        );

        Sanctum::actingAs($store);
        $this->postJson("/api/v1/rental-orders/{$overdueOrder->id}/dispatch", [
            'dispatch_date' => $pastStart,
            'driver_name' => 'Jean Paul',
            'vehicle_plate' => 'RAG 111 Z',
            'items' => [
                ['order_allocation_id' => $overdueOrder->items[0]->allocations[0]->id, 'quantity' => 12],
                ['order_allocation_id' => $overdueOrder->items[0]->allocations[1]->id, 'quantity' => 8],
            ],
        ])->assertCreated();

        // Partial return reporting 1 lost + 1 damaged item -> fires real-time damage_loss alert immediately!
        $this->postJson("/api/v1/rental-orders/{$overdueOrder->id}/returns", [
            'return_date' => today()->format('Y-m-d'),
            'notes' => 'Partial batch with damage and loss',
            'items' => [[
                'order_allocation_id' => $overdueOrder->items[0]->allocations[0]->id,
                'returned_good_qty' => 4,
                'damaged_qty' => 1,
                'under_repair_qty' => 0,
                'lost_qty' => 1,
                'repair_fee' => 8000,
                'lost_fee' => 50000,
            ]],
        ])->assertCreated();

        // Second confirmed order missing Proforma & Packlist, with overdue Final Invoice
        $confirmedOrder = app(RentalOrderService::class)->createOrder(
            data: [
                'customer_id' => $customer->id,
                'job_site_id' => $site->id,
                'start_date' => today()->subDays(20)->format('Y-m-d'),
                'expected_return_date' => today()->subDays(12)->format('Y-m-d'),
                'rate_period_type' => 'daily',
                'items' => [[
                    'material_id' => $prop->id,
                    'requested_qty' => 1,
                    'allocations' => [[
                        'source_type' => 'owned',
                        'location_id' => $yard->id,
                        'allocated_qty' => 1,
                    ]],
                ]],
            ],
            actor: $admin,
            confirmImmediately: true,
        );

        Sanctum::actingAs($finance);
        $overdueInvoice = $this->postJson("/api/v1/rental-orders/{$confirmedOrder->id}/invoices", [
            'issue_date' => today()->subDays(15)->format('Y-m-d'),
            'due_date' => today()->subDays(3)->format('Y-m-d'),
        ])->assertCreated()->json('invoice');

        return compact(
            'admin',
            'manager',
            'sales',
            'store',
            'finance',
            'inactiveStaff',
            'prop',
            'supplier',
            'customer',
            'overdueOrder',
            'confirmedOrder',
            'overdueInvoice',
        );
    }

    public function test_alert_scan_command_and_role_targeting_without_duplicates(): void
    {
        $fx = $this->seedOperationalScenario();

        // Damage/loss alert already pushed in real time for return inspection!
        $this->assertGreaterThan(
            0,
            SystemNotification::query()->where('category', NotificationCategory::DamageLoss->value)->count()
        );

        // Run Artisan alert scanner twice -> second run must emit 0 duplicates
        $this->artisan('nexus:scan-alerts')->assertExitCode(0);
        $firstCount = SystemNotification::query()->count();
        $this->assertGreaterThan(0, $firstCount);

        $this->artisan('nexus:scan-alerts')->assertExitCode(0);
        $this->assertSame($firstCount, SystemNotification::query()->count());

        // Inactive staff receives zero notifications
        $this->assertSame(
            0,
            SystemNotification::query()->where('user_id', $fx['inactiveStaff']->id)->count()
        );

        // Role targeting verification:
        // Admin receives all 5 categories
        $adminCats = SystemNotification::query()
            ->where('user_id', $fx['admin']->id)
            ->pluck('category')
            ->map->value
            ->unique()
            ->all();
        $this->assertContains('customer_return', $adminCats);
        $this->assertContains('supplier_return', $adminCats);
        $this->assertContains('invoice_due', $adminCats);
        $this->assertContains('low_stock', $adminCats);
        $this->assertContains('damage_loss', $adminCats);

        // Finance receives invoice_due + damage_loss (NOT customer_return / supplier_return / low_stock)
        $financeCats = SystemNotification::query()
            ->where('user_id', $fx['finance']->id)
            ->pluck('category')
            ->map->value
            ->unique()
            ->all();
        $this->assertContains('invoice_due', $financeCats);
        $this->assertContains('damage_loss', $financeCats);
        $this->assertNotContains('customer_return', $financeCats);
        $this->assertNotContains('low_stock', $financeCats);

        // Sales receives customer_return + low_stock (NOT invoice_due / supplier_return)
        $salesCats = SystemNotification::query()
            ->where('user_id', $fx['sales']->id)
            ->pluck('category')
            ->map->value
            ->unique()
            ->all();
        $this->assertContains('customer_return', $salesCats);
        $this->assertContains('low_stock', $salesCats);
        $this->assertNotContains('invoice_due', $salesCats);
        $this->assertNotContains('supplier_return', $salesCats);
    }

    public function test_notification_inbox_read_actions_ownership_and_scan_rbac(): void
    {
        $fx = $this->seedOperationalScenario();

        Sanctum::actingAs($fx['manager']);
        $scanRes = $this->postJson('/api/v1/notifications/scan')->assertOk();
        $this->assertGreaterThan(0, $scanRes->json('counts.total'));

        // Audit log records manual alert scan
        $this->assertDatabaseHas('audit_logs', ['action' => 'notifications.scanned']);

        // Store & Sales cannot trigger global alert scans
        Sanctum::actingAs($fx['store']);
        $this->postJson('/api/v1/notifications/scan')->assertForbidden();

        // Store tries to mark Finance's notification as read -> 403
        $financeNotif = SystemNotification::query()
            ->where('user_id', $fx['finance']->id)
            ->firstOrFail();

        $this->patchJson("/api/v1/notifications/{$financeNotif->id}/read")->assertForbidden();

        // Finance views summary, marks single notification read, then marks all read
        Sanctum::actingAs($fx['finance']);
        $summary = $this->getJson('/api/v1/notifications/summary')->assertOk();
        $initialUnread = $summary->json('unread_count');
        $this->assertGreaterThan(1, $initialUnread);

        $list = $this->getJson('/api/v1/notifications?unread_only=1')->assertOk();
        $this->assertSame($initialUnread, count($list->json('data')));

        $this->patchJson("/api/v1/notifications/{$financeNotif->id}/read")
            ->assertOk()
            ->assertJsonPath('notification.is_read', true)
            ->assertJsonPath('unread_count', $initialUnread - 1);

        $this->postJson('/api/v1/notifications/mark-all-read')
            ->assertOk()
            ->assertJsonPath('unread_count', 0);
    }

    public function test_control_center_aggregates_operations_and_enforces_rbac(): void
    {
        $fx = $this->seedOperationalScenario();

        // Only Admin & Manager have view_management_control
        foreach ([$fx['sales'], $fx['store'], $fx['finance']] as $blockedUser) {
            Sanctum::actingAs($blockedUser);
            $this->getJson('/api/v1/control-center')->assertForbidden();
        }

        Sanctum::actingAs($fx['manager']);
        $res = $this->getJson('/api/v1/control-center?window_days=7')->assertOk();

        $summary = $res->json('summary');
        $this->assertSame(1, $summary['overdue_customer_returns_count']);
        $this->assertSame(1, $summary['overdue_supplier_returns_count']);
        $this->assertSame(1, $summary['overdue_invoices_count']);
        $this->assertGreaterThanOrEqual(1, $summary['low_stock_count']);
        $this->assertGreaterThanOrEqual(1, $summary['pending_proformas_count']);
        $this->assertGreaterThanOrEqual(1, $summary['orders_needing_final_invoice_count']);
        $this->assertGreaterThanOrEqual(1, $summary['damage_loss_inspections_count']);

        $worklists = $res->json('worklists');
        $this->assertNotEmpty($worklists['pending_documents_and_drafts']);
        $this->assertSame($fx['overdueOrder']->order_number, $worklists['customer_return_deadlines'][0]['order_number']);
        $this->assertSame('overdue', $worklists['customer_return_deadlines'][0]['urgency']);
        $this->assertSame($fx['supplier']->name, $worklists['supplier_return_deadlines'][0]['supplier_name']);
        $this->assertSame($fx['overdueInvoice']['invoice_number'], $worklists['receivables_and_invoices'][0]['invoice_number']);
        $this->assertNotEmpty($worklists['orders_needing_final_invoice']);
        $this->assertNotEmpty($worklists['stock_and_damage_exceptions']);
        $this->assertNotEmpty($worklists['damage_loss_inspections']);

        // Search filter trims results cleanly
        $emptySearch = $this->getJson('/api/v1/control-center?search=ZZZ_NONEXISTENT_999')->assertOk();
        $this->assertCount(0, $emptySearch->json('worklists.customer_return_deadlines'));
        $this->assertCount(0, $emptySearch->json('worklists.receivables_and_invoices'));
    }
}
