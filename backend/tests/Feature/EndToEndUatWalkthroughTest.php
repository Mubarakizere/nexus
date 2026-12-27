<?php

namespace Tests\Feature;

use App\Enums\PaymentMethod;
use App\Models\AuditLog;
use App\Models\Customer;
use App\Models\Invoice;
use App\Models\Location;
use App\Models\Material;
use App\Models\Payment;
use App\Models\RentalOrder;
use App\Models\Supplier;
use App\Models\SystemNotification;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class EndToEndUatWalkthroughTest extends TestCase
{
    use RefreshDatabase;

    public function test_database_and_pilot_seeders_are_idempotent(): void
    {
        $this->seed(DatabaseSeeder::class);

        $snapshot = [
            'materials' => Material::query()->count(),
            'customers' => Customer::query()->count(),
            'orders' => RentalOrder::query()->count(),
            'invoices' => Invoice::query()->count(),
            'payments' => Payment::query()->count(),
            'notifications' => SystemNotification::query()->count(),
        ];

        $this->assertGreaterThanOrEqual(7, $snapshot['materials']);
        $this->assertGreaterThanOrEqual(3, $snapshot['customers']);
        $this->assertGreaterThanOrEqual(5, $snapshot['orders']);
        $this->assertGreaterThanOrEqual(3, $snapshot['invoices']);
        $this->assertGreaterThanOrEqual(3, $snapshot['payments']);
        $this->assertGreaterThan(0, $snapshot['notifications']);

        // Second run must not duplicate rows
        $this->seed(DatabaseSeeder::class);

        $this->assertSame($snapshot['materials'], Material::query()->count());
        $this->assertSame($snapshot['customers'], Customer::query()->count());
        $this->assertSame($snapshot['orders'], RentalOrder::query()->count());
        $this->assertSame($snapshot['invoices'], Invoice::query()->count());
        $this->assertSame($snapshot['payments'], Payment::query()->count());
        $this->assertSame($snapshot['notifications'], SystemNotification::query()->count());
    }

    public function test_complete_five_role_pilot_walkthrough_answers_four_daily_questions(): void
    {
        $this->seed(DatabaseSeeder::class);

        // Verify all 5 seeded staff accounts sign in with default credentials
        $tokens = [];
        foreach (['admin@nexus.local', 'manager@nexus.local', 'sales@nexus.local', 'store@nexus.local', 'finance@nexus.local'] as $email) {
            $login = $this->postJson('/api/v1/auth/login', [
                'email' => $email,
                'password' => 'Nexus@2026',
            ])->assertOk();
            $tokens[$email] = $login->json('token');
            $this->assertNotEmpty($tokens[$email]);
        }

        $salesUser = \App\Models\User::query()->where('email', 'sales@nexus.local')->firstOrFail();
        $storeUser = \App\Models\User::query()->where('email', 'store@nexus.local')->firstOrFail();
        $financeUser = \App\Models\User::query()->where('email', 'finance@nexus.local')->firstOrFail();
        $managerUser = \App\Models\User::query()->where('email', 'manager@nexus.local')->firstOrFail();
        $adminUser = \App\Models\User::query()->where('email', 'admin@nexus.local')->firstOrFail();

        $yard = Location::query()->where('code', 'KGL-MAIN')->firstOrFail();
        $supplier = Supplier::query()->firstOrFail();
        $prop = Material::query()->where('code', 'PRP-350')->firstOrFail();

        // 1. SALES: Answers Q1 (Date availability) & Q2 (Mixed sourcing) -> creates customer, site, confirmed order, PF-
        Sanctum::actingAs($salesUser);

        $avail = $this->getJson("/api/v1/availability?material_id={$prop->id}&start_date=" . today()->addDays(20)->format('Y-m-d') . '&end_date=' . today()->addDays(25)->format('Y-m-d'))
            ->assertOk();
        $this->assertGreaterThan(0, $avail->json('data.0.available_for_dates'));

        $customerRes = $this->postJson('/api/v1/customers', [
            'name' => 'Rwanda Civic Contractors UAT',
            'contact_person' => 'Claude Munyakazi',
            'phone' => '+250 788 999 000',
            'email' => 'claude@rwandacivic.rw',
        ])->assertCreated();
        $customerId = $customerRes->json('customer.id');

        $siteRes = $this->postJson("/api/v1/customers/{$customerId}/job-sites", [
            'site_name' => 'Muhima Clinic Expansion',
            'address' => 'KN 2 Ave, Kigali',
        ])->assertCreated();
        $siteId = $siteRes->json('job_site.id');

        $orderRes = $this->postJson('/api/v1/rental-orders', [
            'customer_id' => $customerId,
            'job_site_id' => $siteId,
            'start_date' => today()->addDays(20)->format('Y-m-d'),
            'expected_return_date' => today()->addDays(25)->format('Y-m-d'),
            'rate_period_type' => 'daily',
            'delivery_charge' => 15000,
            'deposit_amount' => 50000,
            'confirm' => true,
            'items' => [[
                'material_id' => $prop->id,
                'requested_qty' => 25,
                'allocations' => [
                    [
                        'source_type' => 'owned',
                        'location_id' => $yard->id,
                        'allocated_qty' => 15,
                    ],
                    [
                        'source_type' => 'supplier',
                        'supplier_id' => $supplier->id,
                        'allocated_qty' => 10,
                        'supplier_unit_cost' => 450,
                        'supplier_return_due_date' => today()->addDays(26)->format('Y-m-d'),
                        'delivery_mode' => 'via_nexus',
                    ],
                ],
            ]],
        ])->assertCreated();

        $order = $orderRes->json('rental_order');
        $orderId = $order['id'];
        $ownedAllocId = $order['items'][0]['allocations'][0]['id'];
        $supAllocId = $order['items'][0]['allocations'][1]['id'];

        $this->postJson("/api/v1/rental-orders/{$orderId}/proforma")->assertOk();

        // 2. STORE: Answers Q3 (What goes out & returns) -> issues price-free PK-, dispatches DN-, records return w/ damage
        Sanctum::actingAs($storeUser);
        $pkRes = $this->postJson("/api/v1/rental-orders/{$orderId}/packlist")->assertOk();
        $this->assertArrayNotHasKey('totals', $pkRes->json('document'));

        $this->postJson("/api/v1/rental-orders/{$orderId}/dispatch", [
            'dispatch_date' => today()->format('Y-m-d'),
            'destination' => 'Muhima Clinic Expansion',
            'driver_name' => 'Jean Damascene',
            'vehicle_plate' => 'RAG 902 M',
            'items' => [
                ['order_allocation_id' => $ownedAllocId, 'quantity' => 15],
                ['order_allocation_id' => $supAllocId, 'quantity' => 10],
            ],
        ])->assertCreated();

        $this->postJson("/api/v1/rental-orders/{$orderId}/returns", [
            'return_date' => today()->format('Y-m-d'),
            'items' => [
                [
                    'order_allocation_id' => $ownedAllocId,
                    'returned_good_qty' => 14,
                    'damaged_qty' => 1,
                    'repair_fee' => 12000,
                ],
                [
                    'order_allocation_id' => $supAllocId,
                    'returned_good_qty' => 10,
                ],
            ],
        ])->assertCreated();

        $this->postJson("/api/v1/order-allocations/{$supAllocId}/supplier-return", [
            'quantity' => 10,
        ])->assertOk();

        // 3. FINANCE: Answers Q4 (Charged, paid, balance) -> issues Final Invoice INV- & records payment REC-
        Sanctum::actingAs($financeUser);
        $invRes = $this->postJson("/api/v1/rental-orders/{$orderId}/invoices", [
            'issue_date' => today()->format('Y-m-d'),
            'due_date' => today()->addDays(14)->format('Y-m-d'),
        ])->assertCreated();
        $invoiceId = $invRes->json('invoice.id');
        $balance = (float) $invRes->json('invoice.balance_due');
        $this->assertGreaterThan(0, $balance);

        $this->postJson("/api/v1/invoices/{$invoiceId}/payments", [
            'payment_date' => today()->format('Y-m-d'),
            'amount' => round($balance / 2, 2),
            'payment_method' => PaymentMethod::MobileMoney->value,
            'reference_no' => 'UAT-MOMO-01',
        ])->assertCreated();

        // 4. MANAGER: Control Center, Notification Bell scan & all 7 reports
        Sanctum::actingAs($managerUser);
        $this->postJson('/api/v1/notifications/scan')->assertOk();
        $this->getJson('/api/v1/notifications/summary')->assertOk();
        $this->getJson('/api/v1/control-center')->assertOk();

        foreach ([
            'rentals-revenue',
            'customer-balances',
            'customer-returns',
            'stock-status',
            'owned-vs-supplier',
            'invoice-ageing',
            'damage-loss',
        ] as $reportKey) {
            $this->getJson("/api/v1/reports/{$reportKey}")->assertOk();
            $this->get("/api/v1/reports/{$reportKey}/csv")->assertOk();
        }

        // 5. ADMIN: Audit trail tracks end-to-end accountability
        Sanctum::actingAs($adminUser);
        $this->getJson('/api/v1/audit-logs?per_page=20')->assertOk();
        $this->assertGreaterThan(0, AuditLog::query()->where('action', 'invoice.issued')->count());
        $this->assertGreaterThan(0, AuditLog::query()->where('action', 'payment.recorded')->count());
        $this->assertGreaterThan(0, AuditLog::query()->where('action', 'report.exported')->count());
    }
}
