<?php

namespace Tests\Feature;

use App\Enums\PaymentMethod;
use App\Enums\RatePeriodType;
use App\Enums\RentalOrderStatus;
use App\Enums\StockCondition;
use App\Enums\UserRole;
use App\Mail\DocumentShareMail;
use App\Models\AuditLog;
use App\Models\Customer;
use App\Models\JobSite;
use App\Models\Location;
use App\Models\Material;
use App\Models\MaterialCategory;
use App\Models\RatePlan;
use App\Models\User;
use App\Services\RentalOrderService;
use App\Services\StockService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class InvoiceAndPaymentTest extends TestCase
{
    use RefreshDatabase;

    /**
     * @return array<string, mixed>
     */
    private function seedActorsAndInventory(): array
    {
        $admin = User::factory()->role(UserRole::Admin)->create();
        $finance = User::factory()->role(UserRole::Finance)->create();
        $sales = User::factory()->role(UserRole::Sales)->create();
        $store = User::factory()->role(UserRole::Store)->create();

        $yard = Location::query()->create(['code' => 'KGL-MAIN', 'name' => 'Main Kigali Yard']);
        $category = MaterialCategory::query()->create(['name' => 'Props']);

        $material = Material::query()->create([
            'code' => 'PRP-350',
            'name' => 'Adjustable Steel Prop 3.5m',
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
            200,
            'Opening stock',
            $admin,
        );

        RatePlan::query()->create([
            'material_id' => $material->id,
            'name' => 'Daily Standard',
            'period_type' => RatePeriodType::Daily,
            'rate_amount' => 1000,
            'currency' => 'RWF',
            'is_active' => true,
        ]);

        $customer = Customer::query()->create([
            'name' => 'Kigali Heights Builders Ltd',
            'contact_person' => 'Jean Bosco',
            'phone' => '0788 123 456',
            'email' => 'accounts@kigaliheights.rw',
        ]);

        $site = JobSite::query()->create([
            'customer_id' => $customer->id,
            'site_name' => 'Kimihurura Tower Phase 2',
            'address' => 'KN 14 Ave, Kigali',
        ]);

        return compact('admin', 'finance', 'sales', 'store', 'yard', 'material', 'customer', 'site');
    }

    /**
     * @param  array<string, mixed>  $fx
     */
    private function createReturnedOrder(array $fx, int $qty = 50): \App\Models\RentalOrder
    {
        $order = app(RentalOrderService::class)->createOrder(
            data: [
                'customer_id' => $fx['customer']->id,
                'job_site_id' => $fx['site']->id,
                'start_date' => '2026-12-01',
                'expected_return_date' => '2026-12-10',
                'rate_period_type' => 'daily',
                'delivery_charge' => 25000,
                'deposit_amount' => 100000,
                'tax_rate' => 18,
                'items' => [[
                    'material_id' => $fx['material']->id,
                    'requested_qty' => $qty,
                    'allocations' => [[
                        'source_type' => 'owned',
                        'location_id' => $fx['yard']->id,
                        'allocated_qty' => $qty,
                    ]],
                ]],
            ],
            actor: $fx['admin'],
            confirmImmediately: true,
        );

        $allocId = $order->items[0]->allocations[0]->id;

        Sanctum::actingAs($fx['store']);
        $this->postJson("/api/v1/rental-orders/{$order->id}/dispatch", [
            'dispatch_date' => '2026-12-01',
            'driver_name' => 'Mugabo Patrick',
            'vehicle_plate' => 'RAG 345 K',
            'items' => [[
                'order_allocation_id' => $allocId,
                'quantity' => $qty,
            ]],
        ])->assertCreated();

        // Return 2 days late with 2 damaged + 1 lost item
        $this->postJson("/api/v1/rental-orders/{$order->id}/returns", [
            'return_date' => '2026-12-12',
            'notes' => 'Late batch return',
            'items' => [[
                'order_allocation_id' => $allocId,
                'returned_good_qty' => $qty - 3,
                'damaged_qty' => 2,
                'under_repair_qty' => 0,
                'lost_qty' => 1,
                'repair_fee' => 15000,
                'lost_fee' => 50000,
            ]],
        ])->assertCreated();

        return $order->fresh();
    }

    public function test_preview_issue_final_invoice_payments_receipts_and_closing(): void
    {
        $fx = $this->seedActorsAndInventory();
        $returnedOrder = $this->createReturnedOrder($fx, 50);

        $this->assertEquals(RentalOrderStatus::Returned, $returnedOrder->status);

        Sanctum::actingAs($fx['finance']);

        // 1. Preview draft invoice from returned order + inspection
        $previewRes = $this->getJson("/api/v1/rental-orders/{$returnedOrder->id}/invoice-preview")
            ->assertOk()
            ->json('preview');

        // 50 pcs * 1000 * 10 days = 500,000 subtotal; 2 late days * 50,000/day = 100,000 late fee
        $this->assertSame(2, $previewRes['late_days']);
        $this->assertEquals(500000.0, (float) $previewRes['subtotal']);
        $this->assertEquals(100000.0, (float) $previewRes['late_fee']);
        $this->assertEquals(25000.0, (float) $previewRes['delivery_charge']);
        $this->assertEquals(15000.0, (float) $previewRes['repair_fee']);
        $this->assertEquals(50000.0, (float) $previewRes['replacement_fee']);
        $this->assertEquals(100000.0, (float) $previewRes['deposit_applied']);

        // Gross taxable = 500k + 100k + 25k + 15k + 50k = 690,000; VAT 18% = 124,200; Net = 690k + 124.2k - 100k = 714,200
        $this->assertEquals(124200.0, (float) $previewRes['tax_amount']);
        $this->assertEquals(714200.0, (float) $previewRes['total_amount']);

        // 2. Issue Final Invoice -> INV-0001 and closes Returned order
        $issueRes = $this->postJson("/api/v1/rental-orders/{$returnedOrder->id}/invoices", [
            'issue_date' => '2026-12-25',
            'due_date' => '2027-01-08',
            'notes' => 'Final settlement after site return',
        ])->assertCreated();

        $invoice = $issueRes->json('invoice');
        $invoiceId = $invoice['id'];

        $this->assertSame('INV-0001', $invoice['invoice_number']);
        $this->assertSame('unpaid', $invoice['status']);
        $this->assertEquals(714200.0, (float) $invoice['total_amount']);
        $this->assertEquals(0.0, (float) $invoice['paid_amount']);
        $this->assertEquals(714200.0, (float) $invoice['balance_due']);
        $this->assertSame('closed', $returnedOrder->fresh()->status->value);

        // Audit log entry for invoice.issued
        $this->assertDatabaseHas('audit_logs', [
            'action' => 'invoice.issued',
            'auditable_id' => $invoiceId,
        ]);

        // Duplicate invoice for same order is blocked
        $this->postJson("/api/v1/rental-orders/{$returnedOrder->id}/invoices", [
            'issue_date' => '2026-12-25',
        ])->assertStatus(422);

        // Draft/Cancelled order cannot get final invoice
        $draftOrder = app(RentalOrderService::class)->createOrder(
            data: [
                'customer_id' => $fx['customer']->id,
                'job_site_id' => $fx['site']->id,
                'start_date' => '2026-12-20',
                'expected_return_date' => '2026-12-25',
                'rate_period_type' => 'daily',
                'items' => [[
                    'material_id' => $fx['material']->id,
                    'requested_qty' => 5,
                    'allocations' => [],
                ]],
            ],
            actor: $fx['admin'],
            confirmImmediately: false,
        );
        $this->postJson("/api/v1/rental-orders/{$draftOrder->id}/invoices", [])->assertStatus(422);

        // 3. Partial Payment -> REC-0001, status -> partial
        $pay1Res = $this->postJson("/api/v1/invoices/{$invoiceId}/payments", [
            'payment_date' => '2026-12-25',
            'amount' => 300000,
            'payment_method' => PaymentMethod::MobileMoney->value,
            'payment_account_label' => 'MTN MoMo - 0789 741 770',
            'reference_no' => 'MOMO-88912',
            'notes' => 'First installment',
        ])->assertCreated();

        $this->assertSame('REC-0001', $pay1Res->json('payment.receipt_number'));
        $this->assertSame('partial', $pay1Res->json('invoice.status'));
        $this->assertEquals(300000.0, (float) $pay1Res->json('invoice.paid_amount'));
        $this->assertEquals(414200.0, (float) $pay1Res->json('invoice.balance_due'));

        // Over-payment > balance_due (414,200) is blocked
        $this->postJson("/api/v1/invoices/{$invoiceId}/payments", [
            'payment_date' => '2026-12-25',
            'amount' => 450000,
            'payment_method' => PaymentMethod::Cash->value,
        ])->assertStatus(422);

        // 4. Final Balance Payment -> REC-0002, status -> paid, balance_due -> 0
        $pay2Res = $this->postJson("/api/v1/invoices/{$invoiceId}/payments", [
            'payment_date' => '2026-12-26',
            'amount' => 414200,
            'payment_method' => PaymentMethod::BankTransfer->value,
            'payment_account_label' => 'EQUITY BANK - 4021201356826',
            'reference_no' => 'EQ-55019',
        ])->assertCreated();

        $this->assertSame('REC-0002', $pay2Res->json('payment.receipt_number'));
        $this->assertSame('paid', $pay2Res->json('invoice.status'));
        $this->assertEquals(714200.0, (float) $pay2Res->json('invoice.paid_amount'));
        $this->assertEquals(0.0, (float) $pay2Res->json('invoice.balance_due'));
    }

    public function test_overdue_filter_overview_totals_global_search_and_rbac(): void
    {
        $fx = $this->seedActorsAndInventory();
        $returnedOrder = $this->createReturnedOrder($fx, 20);

        $confirmedOrder = app(RentalOrderService::class)->createOrder(
            data: [
                'customer_id' => $fx['customer']->id,
                'job_site_id' => $fx['site']->id,
                'start_date' => '2026-12-15',
                'expected_return_date' => '2026-12-19',
                'rate_period_type' => 'daily',
                'items' => [[
                    'material_id' => $fx['material']->id,
                    'requested_qty' => 10,
                    'allocations' => [[
                        'source_type' => 'owned',
                        'location_id' => $fx['yard']->id,
                        'allocated_qty' => 10,
                    ]],
                ]],
            ],
            actor: $fx['admin'],
            confirmImmediately: true,
        );

        Sanctum::actingAs($fx['finance']);

        // Paid invoice INV-0001
        $inv1 = $this->postJson("/api/v1/rental-orders/{$returnedOrder->id}/invoices", [
            'issue_date' => '2026-12-20',
            'due_date' => '2026-12-24',
        ])->assertCreated()->json('invoice');

        $this->postJson("/api/v1/invoices/{$inv1['id']}/payments", [
            'payment_date' => '2026-12-21',
            'amount' => $inv1['balance_due'],
            'payment_method' => 'cash',
        ])->assertCreated();

        // Overdue invoice INV-0002 (past due_date relative to today)
        $inv2 = $this->postJson("/api/v1/rental-orders/{$confirmedOrder->id}/invoices", [
            'issue_date' => '2026-11-01',
            'due_date' => '2026-11-15',
        ])->assertCreated()->json('invoice');

        $this->assertSame('INV-0002', $inv2['invoice_number']);
        $this->assertTrue($inv2['is_overdue']);
        $this->assertSame('overdue', $inv2['status']);

        // Filter ?status=overdue returns only INV-0002
        $overdueList = $this->getJson('/api/v1/invoices?status=overdue')->assertOk();
        $this->assertCount(1, $overdueList->json('data'));
        $this->assertSame('INV-0002', $overdueList->json('data.0.invoice_number'));

        // Foundation overview finance metrics
        $overview = $this->getJson('/api/v1/foundation/overview')->assertOk()->json('stats');
        $this->assertSame(2, $overview['invoices_count']);
        $this->assertSame(1, $overview['unpaid_invoices_count']);
        $this->assertEquals((float) $inv2['balance_due'], (float) $overview['outstanding_balance']);
        $this->assertEquals((float) $inv1['total_amount'], (float) $overview['collected_revenue']);

        // Global search includes invoices & payments for finance
        $invSearch = $this->getJson('/api/v1/search?q=INV-0002')->assertOk();
        $this->assertContains('invoices', collect($invSearch->json('groups'))->pluck('key')->all());
        $invGroup = collect($invSearch->json('groups'))->firstWhere('key', 'invoices');
        $this->assertSame('INV-0002', $invGroup['items'][0]['title']);

        $paySearch = $this->getJson('/api/v1/search?q=REC-0001')->assertOk();
        $this->assertContains('payments', collect($paySearch->json('groups'))->pluck('key')->all());
        $payGroup = collect($paySearch->json('groups'))->firstWhere('key', 'payments');
        $this->assertSame('REC-0001', $payGroup['items'][0]['title']);

        // Store & Sales must be blocked from Finance endpoints (403) & hidden from global search finance groups
        Sanctum::actingAs($fx['sales']);
        $this->getJson('/api/v1/invoices')->assertForbidden();
        $this->getJson('/api/v1/payments')->assertForbidden();
        $this->postJson("/api/v1/rental-orders/{$confirmedOrder->id}/invoices", [])->assertForbidden();
        $this->postJson("/api/v1/invoices/{$inv2['id']}/payments", [
            'payment_date' => '2026-12-25',
            'amount' => 1000,
            'payment_method' => 'cash',
        ])->assertForbidden();
        $this->getJson("/api/v1/invoices/{$inv2['id']}/document")->assertForbidden();

        Sanctum::actingAs($fx['store']);
        $this->getJson('/api/v1/invoices')->assertForbidden();
        $storeInvSearch = $this->getJson('/api/v1/search?q=INV-0002')->assertOk();
        $this->assertNotContains('invoices', collect($storeInvSearch->json('groups'))->pluck('key')->all());
        $storePaySearch = $this->getJson('/api/v1/search?q=REC-0001')->assertOk();
        $this->assertNotContains('payments', collect($storePaySearch->json('groups'))->pluck('key')->all());
    }

    public function test_final_invoice_and_payment_receipt_documents_pdf_email_and_whatsapp(): void
    {
        Mail::fake();
        $fx = $this->seedActorsAndInventory();
        $returnedOrder = $this->createReturnedOrder($fx, 30);

        Sanctum::actingAs($fx['finance']);

        $invoice = $this->postJson("/api/v1/rental-orders/{$returnedOrder->id}/invoices", [
            'issue_date' => '2026-12-25',
            'due_date' => '2027-01-10',
        ])->assertCreated()->json('invoice');

        $payment = $this->postJson("/api/v1/invoices/{$invoice['id']}/payments", [
            'payment_date' => '2026-12-25',
            'amount' => 150000,
            'payment_method' => PaymentMethod::BankTransfer->value,
            'reference_no' => 'BK-99210',
        ])->assertCreated()->json('payment');

        // 1. Final Invoice JSON + PDF + Email + WhatsApp signed PDF link
        $this->getJson("/api/v1/invoices/{$invoice['id']}/document")
            ->assertOk()
            ->assertJsonPath('document.document_type', 'final_invoice')
            ->assertJsonPath('document.document_number', 'INV-0001');

        $invPdfRes = $this->get("/api/v1/invoices/{$invoice['id']}/document/pdf")
            ->assertOk()
            ->assertHeader('content-type', 'application/pdf');
        $this->assertStringStartsWith('%PDF-', $invPdfRes->getContent());

        $this->postJson("/api/v1/invoices/{$invoice['id']}/document/email", [
            'recipient_email' => 'accounts@kigaliheights.rw',
        ])->assertOk();
        Mail::assertSent(DocumentShareMail::class, 1);

        $invWaRes = $this->postJson("/api/v1/invoices/{$invoice['id']}/document/whatsapp", [
            'phone' => '0788123456',
            'include_pdf_link' => true,
        ])->assertOk();
        $this->assertStringContainsString('https://wa.me/', $invWaRes->json('whatsapp_url'));
        $invSignedUrl = $invWaRes->json('pdf_url');
        $this->assertNotEmpty($invSignedUrl);
        $this->get($invSignedUrl)->assertOk()->assertHeader('content-type', 'application/pdf');

        // 2. Payment Receipt JSON + PDF + Email + WhatsApp signed PDF link
        $this->getJson("/api/v1/payments/{$payment['id']}/receipt")
            ->assertOk()
            ->assertJsonPath('document.document_type', 'payment_receipt')
            ->assertJsonPath('document.document_number', 'REC-0001');

        $recPdfRes = $this->get("/api/v1/payments/{$payment['id']}/receipt/pdf")
            ->assertOk()
            ->assertHeader('content-type', 'application/pdf');
        $this->assertStringStartsWith('%PDF-', $recPdfRes->getContent());

        $this->postJson("/api/v1/payments/{$payment['id']}/receipt/email", [
            'recipient_email' => 'accounts@kigaliheights.rw',
        ])->assertOk();
        Mail::assertSent(DocumentShareMail::class, 2);

        $recWaRes = $this->postJson("/api/v1/payments/{$payment['id']}/receipt/whatsapp", [
            'phone' => '0788123456',
            'include_pdf_link' => true,
        ])->assertOk();
        $this->assertStringContainsString('https://wa.me/', $recWaRes->json('whatsapp_url'));
        $recSignedUrl = $recWaRes->json('pdf_url');
        $this->assertNotEmpty($recSignedUrl);
        $this->get($recSignedUrl)->assertOk()->assertHeader('content-type', 'application/pdf');

        // Ensure AuditLog recorded downloads/sends cleanly
        $this->assertGreaterThan(0, AuditLog::query()->where('action', 'document.pdf_downloaded')->count());
    }
}
