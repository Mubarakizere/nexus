<?php

namespace Tests\Feature;

use App\Enums\InvoiceStatus;
use App\Enums\RatePeriodType;
use App\Enums\UserRole;
use App\Models\Customer;
use App\Models\Invoice;
use App\Models\RentalOrder;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class CreditNoteTest extends TestCase
{
    use RefreshDatabase;

    public function test_finance_can_issue_credit_note_and_deposit_refund(): void
    {
        $finance = User::factory()->role(UserRole::Finance)->create();
        $store = User::factory()->role(UserRole::Store)->create();
        $customer = Customer::query()->create(['name' => 'Alpha Builders']);

        $order = RentalOrder::query()->create([
            'order_number' => 'ORD-0100',
            'customer_id' => $customer->id,
            'start_date' => now()->format('Y-m-d'),
            'expected_return_date' => now()->addDays(6)->format('Y-m-d'),
            'rate_period_type' => RatePeriodType::Weekly,
            'currency' => 'RWF',
            'deposit_amount' => 50000,
            'total_amount' => 100000,
            'created_by' => $finance->id,
        ]);

        $invoice = Invoice::query()->create([
            'invoice_number' => 'INV-0100',
            'rental_order_id' => $order->id,
            'customer_id' => $customer->id,
            'issue_date' => now()->format('Y-m-d'),
            'due_date' => now()->addDays(14)->format('Y-m-d'),
            'total_amount' => 100000,
            'paid_amount' => 40000,
            'credit_amount' => 0,
            'balance_due' => 60000,
            'currency' => 'RWF',
            'status' => InvoiceStatus::Partial,
            'issued_by' => $finance->id,
        ]);

        // Store cannot issue credit notes
        Sanctum::actingAs($store);
        $this->postJson('/api/v1/credit-notes', [
            'type' => 'credit_note',
            'customer_id' => $customer->id,
            'invoice_id' => $invoice->id,
            'issue_date' => now()->format('Y-m-d'),
            'amount' => 10000,
            'reason' => 'Test',
        ])->assertForbidden();

        // Finance cannot issue credit note exceeding balance_due (60,000)
        Sanctum::actingAs($finance);
        $this->postJson('/api/v1/credit-notes', [
            'type' => 'credit_note',
            'customer_id' => $customer->id,
            'invoice_id' => $invoice->id,
            'issue_date' => now()->format('Y-m-d'),
            'amount' => 70000,
            'reason' => 'Over limit',
        ])->assertUnprocessable();

        // Issue valid credit note of 60,000 -> settles invoice to Paid
        $this->postJson('/api/v1/credit-notes', [
            'type' => 'credit_note',
            'customer_id' => $customer->id,
            'invoice_id' => $invoice->id,
            'issue_date' => now()->format('Y-m-d'),
            'amount' => 60000,
            'reason' => 'Early return credit adjustment',
        ])->assertCreated()
            ->assertJsonPath('credit_note.credit_note_number', 'CN-0001');

        $invoice->refresh();
        $this->assertSame(60000.0, (float) $invoice->credit_amount);
        $this->assertSame(0.0, (float) $invoice->balance_due);
        $this->assertSame(InvoiceStatus::Paid, $invoice->status);

        // Issue deposit refund exceeding order deposit (50,000) -> rejected
        $this->postJson('/api/v1/credit-notes', [
            'type' => 'deposit_refund',
            'customer_id' => $customer->id,
            'rental_order_id' => $order->id,
            'issue_date' => now()->format('Y-m-d'),
            'amount' => 55000,
            'refund_method' => 'bank_transfer',
            'reason' => 'Excessive refund',
        ])->assertUnprocessable();

        // Issue valid deposit refund of 50,000
        $this->postJson('/api/v1/credit-notes', [
            'type' => 'deposit_refund',
            'customer_id' => $customer->id,
            'rental_order_id' => $order->id,
            'issue_date' => now()->format('Y-m-d'),
            'amount' => 50000,
            'refund_method' => 'bank_transfer',
            'reference_no' => 'REF-DEP-01',
            'reason' => 'Security deposit returned',
        ])->assertCreated()
            ->assertJsonPath('credit_note.credit_note_number', 'CN-0002');

        $this->getJson('/api/v1/credit-notes')
            ->assertOk()
            ->assertJsonCount(2, 'data')
            ->assertJsonPath('summary.total_credit_notes', 60000)
            ->assertJsonPath('summary.total_deposit_refunds', 50000);
    }
}
