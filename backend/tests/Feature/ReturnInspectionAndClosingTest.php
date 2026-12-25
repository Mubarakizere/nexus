<?php

namespace Tests\Feature;

use App\Enums\RatePeriodType;
use App\Enums\StockCondition;
use App\Enums\StockMovementType;
use App\Enums\UserRole;
use App\Mail\DocumentShareMail;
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
use Illuminate\Support\Facades\Mail;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ReturnInspectionAndClosingTest extends TestCase
{
    use RefreshDatabase;

    private function seedDispatchedMixedOrder(): array
    {
        $admin = User::factory()->role(UserRole::Admin)->create();
        $sales = User::factory()->role(UserRole::Sales)->create();
        $store = User::factory()->role(UserRole::Store)->create();

        $yard = Location::query()->create(['code' => 'KGL-M', 'name' => 'Main Yard']);
        $supplier = Supplier::query()->create(['name' => 'Rwanda Scaffold Partner']);
        $category = MaterialCategory::query()->create(['name' => 'Props']);

        $material = Material::query()->create([
            'code' => 'PRP-350',
            'name' => 'Steel Prop 3.5m',
            'category_id' => $category->id,
            'category' => $category->name,
            'unit' => 'Piece',
            'replacement_value' => 50000,
            'is_active' => true,
        ]);

        app(StockService::class)->recordOpeningStock(
            $material,
            $yard,
            StockCondition::Available,
            100,
            'Opening count',
            $admin,
        );

        RatePlan::query()->create([
            'material_id' => $material->id,
            'name' => 'Daily',
            'period_type' => RatePeriodType::Daily,
            'rate_amount' => 1000,
            'currency' => 'RWF',
            'is_active' => true,
        ]);

        $customer = Customer::query()->create([
            'name' => 'Silverback Builders Ltd',
            'phone' => '0788 555 444',
            'email' => 'site@silverback.rw',
        ]);
        $site = JobSite::query()->create([
            'customer_id' => $customer->id,
            'site_name' => 'Kicukiro Plaza',
            'address' => 'Kigali',
        ]);

        $order = app(RentalOrderService::class)->createOrder(
            data: [
                'customer_id' => $customer->id,
                'job_site_id' => $site->id,
                'start_date' => '2026-12-01',
                'expected_return_date' => '2026-12-10',
                'rate_period_type' => 'daily',
                'items' => [[
                    'material_id' => $material->id,
                    'requested_qty' => 100,
                    'allocations' => [
                        [
                            'source_type' => 'owned',
                            'location_id' => $yard->id,
                            'allocated_qty' => 70,
                        ],
                        [
                            'source_type' => 'supplier',
                            'supplier_id' => $supplier->id,
                            'allocated_qty' => 30,
                            'supplier_unit_cost' => 600,
                            'supplier_return_due_date' => '2026-12-11',
                            'delivery_mode' => 'via_nexus',
                        ],
                    ],
                ]],
            ],
            actor: $admin,
            confirmImmediately: true,
        );

        $ownedAlloc = $order->items[0]->allocations[0];
        $supplierAlloc = $order->items[0]->allocations[1];

        Sanctum::actingAs($store);
        $dispRes = $this->postJson("/api/v1/rental-orders/{$order->id}/dispatch", [
            'dispatch_date' => '2026-12-01',
            'driver_name' => 'Jean Bosco',
            'vehicle_plate' => 'RAF 412 B',
            'items' => [
                ['order_allocation_id' => $ownedAlloc->id, 'quantity' => 70],
                ['order_allocation_id' => $supplierAlloc->id, 'quantity' => 30],
            ],
        ])->assertCreated();

        $dispatchId = $dispRes->json('dispatch.id');

        return compact('admin', 'sales', 'store', 'yard', 'supplier', 'material', 'customer', 'order', 'ownedAlloc', 'supplierAlloc', 'dispatchId');
    }

    public function test_partial_and_full_returns_close_stock_buckets_availability_and_order_status(): void
    {
        $f = $this->seedDispatchedMixedOrder();
        $orderId = $f['order']->id;

        // Pre-return availability: 30 in yard, 70 out -> 30 free during rental window
        $this->getJson("/api/v1/availability?material_id={$f['material']->id}&start_date=2026-12-03&end_date=2026-12-06")
            ->assertOk()
            ->assertJsonPath('data.0.owned_total_rentable', 100)
            ->assertJsonPath('data.0.available_for_dates', 30);

        Sanctum::actingAs($f['store']);

        // Batch 1 partial return: Owned 40 good + 5 damaged + 3 under_repair + 2 lost = 50 (20 left out); Supplier 20 good (10 left out)
        $ret1 = $this->postJson("/api/v1/rental-orders/{$orderId}/returns", [
            'return_date' => '2026-12-08',
            'notes' => 'First return truck',
            'items' => [
                [
                    'order_allocation_id' => $f['ownedAlloc']->id,
                    'returned_good_qty' => 40,
                    'damaged_qty' => 5,
                    'under_repair_qty' => 3,
                    'lost_qty' => 2,
                    'repair_fee' => 15000,
                ],
                [
                    'order_allocation_id' => $f['supplierAlloc']->id,
                    'returned_good_qty' => 20,
                    'damaged_qty' => 0,
                    'under_repair_qty' => 0,
                    'lost_qty' => 0,
                ],
            ],
        ]);

        $ret1->assertCreated()
            ->assertJsonPath('return_inspection.return_number', 'RET-0001')
            ->assertJsonPath('return_inspection.total_returned_units', 70)
            ->assertJsonPath('return_inspection.total_repair_fee', 15000)
            // Lost fee auto-suggested: 2 * 50,000 = 100,000
            ->assertJsonPath('return_inspection.total_replacement_fee', 100000);

        // Order transitions to partially_returned
        $this->getJson("/api/v1/rental-orders/{$orderId}")
            ->assertOk()
            ->assertJsonPath('rental_order.status', 'partially_returned')
            ->assertJsonPath('rental_order.returned_total_qty', 70)
            ->assertJsonPath('rental_order.remaining_to_return_qty', 30);

        // Owned balance updated across ALL condition buckets accurately
        $balance = StockBalance::query()
            ->where('material_id', $f['material']->id)
            ->where('location_id', $f['yard']->id)
            ->firstOrFail();
        $this->assertSame(70, $balance->available_qty);
        $this->assertSame(20, $balance->out_qty);
        $this->assertSame(5, $balance->damaged_qty);
        $this->assertSame(3, $balance->under_repair_qty);
        $this->assertSame(2, $balance->lost_qty);

        // Availability now frees 40 good units back into rentable availability (30 -> 70 available_for_dates), while 10 damaged/repair/lost are excluded
        $this->getJson("/api/v1/availability?material_id={$f['material']->id}&start_date=2026-12-03&end_date=2026-12-06")
            ->assertOk()
            ->assertJsonPath('data.0.owned_total_rentable', 90)
            ->assertJsonPath('data.0.reserved_or_out', 20)
            ->assertJsonPath('data.0.available_for_dates', 70);

        // Over-returning remaining owned (>20) is blocked with 422
        $this->postJson("/api/v1/rental-orders/{$orderId}/returns", [
            'return_date' => '2026-12-09',
            'items' => [[
                'order_allocation_id' => $f['ownedAlloc']->id,
                'returned_good_qty' => 25,
            ]],
        ])->assertStatus(422);

        // Batch 2 completes remaining 20 owned + 10 supplier -> order becomes Returned
        $this->postJson("/api/v1/rental-orders/{$orderId}/returns", [
            'return_date' => '2026-12-10',
            'items' => [
                ['order_allocation_id' => $f['ownedAlloc']->id, 'returned_good_qty' => 20],
                ['order_allocation_id' => $f['supplierAlloc']->id, 'returned_good_qty' => 10],
            ],
        ])->assertCreated()->assertJsonPath('return_inspection.return_number', 'RET-0002');

        $balance->refresh();
        $this->assertSame(90, $balance->available_qty);
        $this->assertSame(0, $balance->out_qty);

        $this->getJson("/api/v1/rental-orders/{$orderId}")
            ->assertOk()
            ->assertJsonPath('rental_order.status', 'returned')
            ->assertJsonPath('rental_order.remaining_to_return_qty', 0);

        // Delivery Note automatically reflects cumulative returned_qty = 100 and remaining = 0
        $this->getJson("/api/v1/dispatches/{$f['dispatchId']}/delivery-note")
            ->assertOk()
            ->assertJsonPath('document.delivery_rows.0.returned_qty', 100)
            ->assertJsonPath('document.delivery_rows.0.remaining_final_qty', 0);
    }

    public function test_supplier_return_tracker_rbac_closing_report_pdf_email_and_whatsapp(): void
    {
        Mail::fake();

        $f = $this->seedDispatchedMixedOrder();
        $orderId = $f['order']->id;

        // Sales cannot record returns or supplier returns (403)
        Sanctum::actingAs($f['sales']);
        $this->postJson("/api/v1/rental-orders/{$orderId}/returns", [
            'return_date' => '2026-12-08',
            'items' => [['order_allocation_id' => $f['ownedAlloc']->id, 'returned_good_qty' => 10]],
        ])->assertForbidden();

        $this->postJson("/api/v1/order-allocations/{$f['supplierAlloc']->id}/supplier-return", [
            'quantity' => 10,
        ])->assertForbidden();

        // Store records partial customer return and closes supplier return obligations
        Sanctum::actingAs($f['store']);
        $this->postJson("/api/v1/rental-orders/{$orderId}/returns", [
            'return_date' => '2026-12-09',
            'items' => [
                ['order_allocation_id' => $f['ownedAlloc']->id, 'returned_good_qty' => 70],
                ['order_allocation_id' => $f['supplierAlloc']->id, 'returned_good_qty' => 30],
            ],
        ])->assertCreated();

        // Pending supplier return shows 30 remaining
        $this->getJson('/api/v1/supplier-returns?status=pending')
            ->assertOk()
            ->assertJsonCount(1, 'data')
            ->assertJsonPath('data.0.remaining_supplier_return_qty', 30);

        // Partial supplier return (20) -> 10 remaining, cannot over-return 15
        $this->postJson("/api/v1/order-allocations/{$f['supplierAlloc']->id}/supplier-return", [
            'quantity' => 20,
            'returned_at' => '2026-12-10',
            'notes' => 'First supplier pickup',
        ])->assertOk()->assertJsonPath('allocation.remaining_supplier_return_qty', 10);

        $this->postJson("/api/v1/order-allocations/{$f['supplierAlloc']->id}/supplier-return", [
            'quantity' => 15,
        ])->assertStatus(422);

        // Remaining 10 closes supplier return obligation
        $this->postJson("/api/v1/order-allocations/{$f['supplierAlloc']->id}/supplier-return", [
            'quantity' => 10,
            'returned_at' => '2026-12-11',
        ])->assertOk()
            ->assertJsonPath('allocation.remaining_supplier_return_qty', 0)
            ->assertJsonPath('allocation.supplier_status', 'closed');

        $this->assertSame(
            2,
            StockMovement::query()->where('movement_type', StockMovementType::SupplierReturn->value)->count()
        );

        // Closing Report JSON, PDF, Email, and WhatsApp
        $report = $this->getJson("/api/v1/rental-orders/{$orderId}/documents/closing-report")
            ->assertOk()
            ->assertJsonPath('document.document_type', 'closing_report')
            ->assertJsonPath('document.summary.total_dispatched', 100)
            ->assertJsonPath('document.summary.total_good', 100)
            ->assertJsonPath('document.summary.total_remaining_out', 0)
            ->assertJsonCount(1, 'document.supplier_obligations')
            ->assertJsonPath('document.supplier_obligations.0.supplier_returned_qty', 30);

        $this->assertNotNull($report->json('document.document_number'));

        $pdf = $this->get("/api/v1/rental-orders/{$orderId}/documents/closing-report/pdf")->assertOk();
        $this->assertStringStartsWith('%PDF-', (string) $pdf->getContent());

        $this->postJson("/api/v1/rental-orders/{$orderId}/documents/closing-report/email", [
            'recipient_email' => 'site@silverback.rw',
        ])->assertOk();

        Mail::assertSent(DocumentShareMail::class, fn (DocumentShareMail $m) => $m->hasTo('site@silverback.rw') && count($m->attachments()) === 1);

        $wa = $this->postJson("/api/v1/rental-orders/{$orderId}/documents/closing-report/whatsapp", [
            'include_pdf_link' => true,
        ])->assertOk()->assertJsonPath('normalized_phone', '+250788555444');
        $this->assertNotNull($wa->json('pdf_url'));

        // Global search indexes RET-0001
        $search = $this->getJson('/api/v1/search?q=RET-0001')->assertOk();
        $this->assertContains('return_inspections', collect($search->json('groups'))->pluck('key')->all());
    }
}
