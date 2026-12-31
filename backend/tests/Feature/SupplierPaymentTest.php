<?php

namespace Tests\Feature;

use App\Enums\AllocationSourceType;
use App\Enums\RatePeriodType;
use App\Enums\UserRole;
use App\Models\Customer;
use App\Models\JobSite;
use App\Models\Location;
use App\Models\Material;
use App\Models\MaterialCategory;
use App\Models\OrderAllocation;
use App\Models\Purchase;
use App\Models\RatePlan;
use App\Models\Supplier;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class SupplierPaymentTest extends TestCase
{
    use RefreshDatabase;

    public function test_finance_can_view_supplier_payables_and_record_payments(): void
    {
        $sales = User::factory()->role(UserRole::Sales)->create();
        $finance = User::factory()->role(UserRole::Finance)->create();
        $store = User::factory()->role(UserRole::Store)->create();

        $supplier = Supplier::query()->create(['name' => 'Kigali Steel Supply']);
        $otherSupplier = Supplier::query()->create(['name' => 'Rwanda Props Ltd']);
        $category = MaterialCategory::query()->create(['name' => 'Scaffolding']);

        $material = Material::query()->create([
            'code' => 'FRM-H170',
            'name' => 'H-Frame 1.7m',
            'category_id' => $category->id,
            'category' => $category->name,
            'unit' => 'Set',
            'is_active' => true,
        ]);

        $ratePlan = RatePlan::query()->create([
            'material_id' => $material->id,
            'name' => 'Weekly Frame',
            'period_type' => RatePeriodType::Weekly,
            'rate_amount' => 3000,
            'currency' => 'RWF',
            'effective_from' => now()->subDay()->format('Y-m-d'),
            'is_active' => true,
        ]);

        $customer = Customer::query()->create(['name' => 'Horizon Construction']);
        $site = JobSite::query()->create([
            'customer_id' => $customer->id,
            'site_name' => 'Kacyiru Tower',
        ]);

        Sanctum::actingAs($sales);
        $orderRes = $this->postJson('/api/v1/rental-orders', [
            'customer_id' => $customer->id,
            'job_site_id' => $site->id,
            'start_date' => now()->format('Y-m-d'),
            'expected_return_date' => now()->addDays(6)->format('Y-m-d'),
            'rate_period_type' => 'weekly',
            'confirm' => true,
            'items' => [
                [
                    'material_id' => $material->id,
                    'requested_qty' => 20,
                    'rate_plan_id' => $ratePlan->id,
                    'rate_period_type' => 'weekly',
                    'unit_rate' => 3000,
                    'allocations' => [
                        [
                            'source_type' => AllocationSourceType::Supplier->value,
                            'supplier_id' => $supplier->id,
                            'allocated_qty' => 20,
                            'supplier_unit_cost' => 1500,
                            'supplier_return_due_date' => now()->addDays(6)->format('Y-m-d'),
                            'delivery_mode' => 'via_nexus',
                        ],
                    ],
                ],
            ],
        ])->assertCreated();

        $allocationId = OrderAllocation::query()->firstOrFail()->id;

        // Store cannot record supplier payments
        Sanctum::actingAs($store);
        $this->postJson('/api/v1/supplier-payments', [
            'supplier_id' => $supplier->id,
            'order_allocation_id' => $allocationId,
            'amount' => 10000,
            'payment_date' => now()->format('Y-m-d'),
            'payment_method' => 'bank_transfer',
        ])->assertForbidden();

        // Finance views payables before payment (20 * 1500 * 1 week = 30,000)
        Sanctum::actingAs($finance);
        $this->getJson('/api/v1/supplier-payments/payables')
            ->assertOk()
            ->assertJsonPath('data.summary.total_supplier_cost', 30000)
            ->assertJsonPath('data.summary.total_paid', 0)
            ->assertJsonPath('data.summary.total_balance_due', 30000)
            ->assertJsonPath('data.allocations.0.balance_due', 30000);

        // Allocation belonging to a different supplier is rejected
        $this->postJson('/api/v1/supplier-payments', [
            'supplier_id' => $otherSupplier->id,
            'order_allocation_id' => $allocationId,
            'amount' => 5000,
            'payment_date' => now()->format('Y-m-d'),
            'payment_method' => 'cash',
        ])->assertUnprocessable();

        // Record partial payment of 12,000
        $this->postJson('/api/v1/supplier-payments', [
            'supplier_id' => $supplier->id,
            'order_allocation_id' => $allocationId,
            'amount' => 12000,
            'payment_date' => now()->format('Y-m-d'),
            'payment_method' => 'bank_transfer',
            'reference' => 'BK-TXN-991',
        ])->assertCreated()
            ->assertJsonPath('payment.payment_number', 'SPAY-0001')
            ->assertJsonPath('payment.order_number', 'ORD-0001');

        // Verify updated payables & history
        $this->getJson('/api/v1/supplier-payments/payables')
            ->assertOk()
            ->assertJsonPath('data.summary.total_supplier_cost', 30000)
            ->assertJsonPath('data.summary.total_paid', 12000)
            ->assertJsonPath('data.summary.total_balance_due', 18000)
            ->assertJsonPath('data.allocations.0.paid_amount', 12000)
            ->assertJsonPath('data.allocations.0.balance_due', 18000);

        $this->getJson('/api/v1/supplier-payments')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.payment_number', 'SPAY-0001')
            ->assertJsonPath('data.0.reference', 'BK-TXN-991');

        $paymentId = (int) $this->getJson('/api/v1/supplier-payments')->json('data.0.id');

        // Voucher PDF renders cleanly
        $this->get("/api/v1/supplier-payments/{$paymentId}/voucher/pdf")
            ->assertOk()
            ->assertHeader('Content-Type', 'application/pdf');

        // Unpaid balance (18,000) triggers supplier_payable alert on scan
        $scan = app(\App\Services\NotificationService::class)->scanAndDispatch();
        $this->assertGreaterThan(0, $scan['supplier_payable']);
    }

    public function test_finance_can_track_and_pay_stock_purchases(): void
    {
        $store = User::factory()->role(UserRole::Store)->create();
        $finance = User::factory()->role(UserRole::Finance)->create();

        $supplier = Supplier::query()->create(['name' => 'Rwanda Steel & Timber']);
        $location = Location::query()->create(['code' => 'YARD-1', 'name' => 'Main Yard']);
        $category = MaterialCategory::query()->create(['name' => 'Props']);
        $material = Material::query()->create([
            'code' => 'PRP-350',
            'name' => 'Steel Prop 3.5m',
            'category_id' => $category->id,
            'category' => $category->name,
            'unit' => 'Pc',
            'is_active' => true,
        ]);

        // Store receives a 100,000 RWF purchase
        Sanctum::actingAs($store);
        $poRes = $this->postJson('/api/v1/purchases', [
            'reference_no' => 'PO-2026-001',
            'supplier_id' => $supplier->id,
            'location_id' => $location->id,
            'purchase_date' => now()->format('Y-m-d'),
            'items' => [
                [
                    'material_id' => $material->id,
                    'quantity' => 10,
                    'unit_cost' => 10000,
                ],
            ],
        ])->assertCreated()
            ->assertJsonPath('purchase.payment_status', 'unpaid')
            ->assertJsonPath('purchase.balance_due', 100000);

        $purchaseId = (int) $poRes->json('purchase.id');

        Sanctum::actingAs($finance);
        $this->getJson('/api/v1/supplier-payments/payables')
            ->assertOk()
            ->assertJsonPath('data.summary.total_supplier_cost', 100000)
            ->assertJsonPath('data.summary.total_balance_due', 100000)
            ->assertJsonPath('data.purchases.0.reference_no', 'PO-2026-001');

        // Overpayment above 100,000 is rejected
        $this->postJson('/api/v1/supplier-payments', [
            'supplier_id' => $supplier->id,
            'purchase_id' => $purchaseId,
            'amount' => 120000,
            'payment_date' => now()->format('Y-m-d'),
            'payment_method' => 'bank_transfer',
        ])->assertUnprocessable();

        // Partial payment of 40,000 -> status becomes partial
        $this->postJson('/api/v1/supplier-payments', [
            'supplier_id' => $supplier->id,
            'purchase_id' => $purchaseId,
            'amount' => 40000,
            'payment_date' => now()->format('Y-m-d'),
            'payment_method' => 'bank_transfer',
            'reference' => 'PO-PAY-1',
        ])->assertCreated()
            ->assertJsonPath('payment.purchase_reference_no', 'PO-2026-001');

        $purchase = Purchase::query()->findOrFail($purchaseId);
        $this->assertSame('partial', $purchase->payment_status);
        $this->assertSame(40000.0, (float) $purchase->paid_amount);

        // Remaining 60,000 -> status becomes paid
        $this->postJson('/api/v1/supplier-payments', [
            'supplier_id' => $supplier->id,
            'purchase_id' => $purchaseId,
            'amount' => 60000,
            'payment_date' => now()->format('Y-m-d'),
            'payment_method' => 'cash',
        ])->assertCreated();

        $purchase->refresh();
        $this->assertSame('paid', $purchase->payment_status);
        $this->assertSame(0.0, $purchase->balanceDue());
    }
}
