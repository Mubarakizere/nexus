<?php

namespace App\Services;

use App\Enums\InvoiceStatus;
use App\Enums\PaymentMethod;
use App\Enums\RatePeriodType;
use App\Enums\RentalOrderStatus;
use App\Models\CompanySetting;
use App\Models\Invoice;
use App\Models\Payment;
use App\Models\RentalOrder;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class InvoiceService
{
    public function __construct(private readonly AuditLogger $auditLogger)
    {
    }

    /**
     * Build suggested Final Invoice breakdown from an order and its return inspections.
     *
     * @return array<string, mixed>
     */
    public function previewDraftForOrder(RentalOrder $order): array
    {
        $settings = CompanySetting::current();
        $order->loadMissing([
            'customer:id,name,email,phone',
            'items.material:id,code,name,unit',
            'returnInspections',
            'invoices',
        ]);

        $issueDate = now()->format('Y-m-d');
        $dueDate = now()->addDays((int) $settings->default_payment_terms_days)->format('Y-m-d');

        $repairFee = round((float) $order->returnInspections->sum('total_repair_fee'), 2);
        $replacementFee = round((float) $order->returnInspections->sum('total_replacement_fee'), 2);

        $lastReturnDate = $order->returnInspections->max('return_date');
        $lateDays = 0;
        if ($lastReturnDate && $order->expected_return_date) {
            $expected = Carbon::parse($order->expected_return_date)->startOfDay();
            $actual = Carbon::parse($lastReturnDate)->startOfDay();
            if ($actual->greaterThan($expected)) {
                $lateDays = (int) $expected->diffInDays($actual);
            }
        }

        $dailyEquivalent = 0.0;
        foreach ($order->items as $item) {
            if ($item->rate_period_type === RatePeriodType::Daily) {
                $dailyEquivalent += (int) $item->requested_qty * (float) $item->unit_rate;
            }
        }
        if ($dailyEquivalent <= 0 && $order->subtotal > 0) {
            $duration = max(1, (int) ($order->items->max('duration_days') ?: 1));
            $dailyEquivalent = round((float) $order->subtotal / $duration, 2);
        }

        $suggestedLateFee = $lateDays > 0 ? round($lateDays * $dailyEquivalent, 2) : 0.0;

        $subtotal = round((float) $order->subtotal, 2);
        $deliveryCharge = round((float) $order->delivery_charge, 2);
        $discountAmount = round((float) $order->discount_amount, 2);
        $taxRate = round((float) $order->tax_rate, 2);
        $depositApplied = round((float) $order->deposit_amount, 2);

        $grossTaxable = max(0.0, $subtotal + $suggestedLateFee + $deliveryCharge + $repairFee + $replacementFee - $discountAmount);
        $taxAmount = round($grossTaxable * ($taxRate / 100), 2);
        $totalAmount = max(0.0, round($grossTaxable + $taxAmount - $depositApplied, 2));

        $existingInvoice = $order->invoices->first();

        return [
            'rental_order_id' => $order->id,
            'order_number' => $order->order_number,
            'existing_invoice_id' => $existingInvoice?->id,
            'existing_invoice_number' => $existingInvoice?->invoice_number,
            'issue_date' => $issueDate,
            'due_date' => $dueDate,
            'late_days' => $lateDays,
            'daily_equivalent' => round($dailyEquivalent, 2),
            'subtotal' => $subtotal,
            'late_fee' => $suggestedLateFee,
            'delivery_charge' => $deliveryCharge,
            'repair_fee' => $repairFee,
            'replacement_fee' => $replacementFee,
            'discount_amount' => $discountAmount,
            'tax_rate' => $taxRate,
            'tax_amount' => $taxAmount,
            'deposit_applied' => $depositApplied,
            'total_amount' => $totalAmount,
            'currency' => $order->currency,
        ];
    }

    /**
     * Issue a sequential Final Invoice from an order + return inspection figures.
     *
     * @param  array<string, mixed>  $data
     */
    public function issueForOrder(
        RentalOrder $order,
        array $data,
        User $actor,
        ?Request $request = null,
    ): Invoice {
        if (in_array($order->status, [RentalOrderStatus::Draft, RentalOrderStatus::Cancelled], true)) {
            throw ValidationException::withMessages([
                'status' => sprintf(
                    'Cannot issue a final invoice for a %s order.',
                    strtolower($order->status->label()),
                ),
            ]);
        }

        return DB::transaction(function () use ($order, $data, $actor, $request): Invoice {
            $settings = CompanySetting::current();

            $order->refresh();
            $order->load(['customer', 'items.material', 'returnInspections', 'invoices']);

            if ($order->invoices->isNotEmpty()) {
                $existing = $order->invoices->first();
                throw ValidationException::withMessages([
                    'rental_order_id' => sprintf(
                        'Final invoice %s has already been issued for %s.',
                        $existing->invoice_number,
                        $order->order_number,
                    ),
                ]);
            }

            $defaults = $this->previewDraftForOrder($order);

            $issueDate = (string) ($data['issue_date'] ?? $defaults['issue_date']);
            $dueDate = (string) ($data['due_date'] ?? Carbon::parse($issueDate)->addDays((int) $settings->default_payment_terms_days)->format('Y-m-d'));

            $subtotal = $defaults['subtotal'];
            $lateFee = array_key_exists('late_fee', $data) && $data['late_fee'] !== null
                ? round((float) $data['late_fee'], 2)
                : $defaults['late_fee'];
            $deliveryCharge = array_key_exists('delivery_charge', $data) && $data['delivery_charge'] !== null
                ? round((float) $data['delivery_charge'], 2)
                : $defaults['delivery_charge'];
            $repairFee = array_key_exists('repair_fee', $data) && $data['repair_fee'] !== null
                ? round((float) $data['repair_fee'], 2)
                : $defaults['repair_fee'];
            $replacementFee = array_key_exists('replacement_fee', $data) && $data['replacement_fee'] !== null
                ? round((float) $data['replacement_fee'], 2)
                : $defaults['replacement_fee'];
            $discountAmount = array_key_exists('discount_amount', $data) && $data['discount_amount'] !== null
                ? round((float) $data['discount_amount'], 2)
                : $defaults['discount_amount'];
            $taxRate = array_key_exists('tax_rate', $data) && $data['tax_rate'] !== null
                ? round((float) $data['tax_rate'], 2)
                : $defaults['tax_rate'];
            $depositApplied = array_key_exists('deposit_applied', $data) && $data['deposit_applied'] !== null
                ? round((float) $data['deposit_applied'], 2)
                : $defaults['deposit_applied'];

            $grossTaxable = max(0.0, $subtotal + $lateFee + $deliveryCharge + $repairFee + $replacementFee - $discountAmount);
            $taxAmount = round($grossTaxable * ($taxRate / 100), 2);
            $totalAmount = max(0.0, round($grossTaxable + $taxAmount - $depositApplied, 2));

            $initialStatus = $totalAmount <= 0
                ? InvoiceStatus::Paid
                : (Carbon::parse($dueDate)->isBefore(today()) ? InvoiceStatus::Overdue : InvoiceStatus::Unpaid);

            $invoiceNumber = $this->nextSequenceNumber(
                modelClass: Invoice::class,
                column: 'invoice_number',
                prefix: $settings->invoice_prefix ?: 'INV-',
            );

            $invoice = Invoice::query()->create([
                'invoice_number' => $invoiceNumber,
                'rental_order_id' => $order->id,
                'customer_id' => $order->customer_id,
                'issue_date' => $issueDate,
                'due_date' => $dueDate,
                'subtotal' => $subtotal,
                'late_fee' => $lateFee,
                'delivery_charge' => $deliveryCharge,
                'repair_fee' => $repairFee,
                'replacement_fee' => $replacementFee,
                'discount_amount' => $discountAmount,
                'tax_rate' => $taxRate,
                'tax_amount' => $taxAmount,
                'deposit_applied' => $depositApplied,
                'total_amount' => $totalAmount,
                'paid_amount' => 0,
                'balance_due' => $totalAmount,
                'currency' => $order->currency,
                'status' => $initialStatus,
                'notes' => $data['notes'] ?? null,
                'issued_by' => $actor->id,
            ]);

            foreach ($order->items as $item) {
                $invoice->items()->create([
                    'rental_order_item_id' => $item->id,
                    'material_id' => $item->material_id,
                    'item_type' => 'rental',
                    'description' => sprintf(
                        '%s (%s) — %s',
                        $item->material?->name ?? 'Rental Item',
                        $item->material?->code ?? '',
                        $item->calculation_summary ?: $item->rate_period_type->label(),
                    ),
                    'quantity' => (float) $item->requested_qty,
                    'unit_price' => (float) $item->unit_rate,
                    'duration_days' => (int) $item->duration_days,
                    'line_total' => (float) $item->line_subtotal,
                ]);
            }

            $extraLines = [
                ['type' => 'late_fee', 'amount' => $lateFee, 'label' => 'Late / Extension Rental Adjustment'],
                ['type' => 'delivery', 'amount' => $deliveryCharge, 'label' => 'Transport / Delivery Charges'],
                ['type' => 'repair', 'amount' => $repairFee, 'label' => 'Damaged Equipment Repair Charges'],
                ['type' => 'replacement', 'amount' => $replacementFee, 'label' => 'Lost / Unreturned Equipment Replacement'],
            ];

            foreach ($extraLines as $extra) {
                if ($extra['amount'] <= 0) {
                    continue;
                }
                $invoice->items()->create([
                    'item_type' => $extra['type'],
                    'description' => $extra['label'],
                    'quantity' => 1,
                    'unit_price' => $extra['amount'],
                    'duration_days' => 1,
                    'line_total' => $extra['amount'],
                ]);
            }

            if ($order->status === RentalOrderStatus::Returned) {
                $order->update(['status' => RentalOrderStatus::Closed]);
            }

            $invoice->load([
                'customer:id,name,contact_person,phone,email',
                'rentalOrder:id,order_number,status,start_date,expected_return_date',
                'issuer:id,name,email',
                'items.material:id,code,name,unit',
                'payments.recorder:id,name,email',
            ]);

            $this->auditLogger->log(
                action: 'invoice.issued',
                summary: sprintf(
                    'Issued final invoice %s (%s %s) for %s.',
                    $invoice->invoice_number,
                    number_format($invoice->total_amount, 2),
                    $invoice->currency,
                    $order->order_number,
                ),
                auditable: $invoice,
                newValues: [
                    'invoice_number' => $invoice->invoice_number,
                    'rental_order_id' => $order->id,
                    'total_amount' => $invoice->total_amount,
                    'balance_due' => $invoice->balance_due,
                    'due_date' => $invoice->due_date?->format('Y-m-d'),
                ],
                actor: $actor,
                request: $request,
            );

            return $invoice;
        });
    }

    /**
     * Record a partial or full payment against an invoice and issue sequential REC- receipt.
     *
     * @param  array<string, mixed>  $data
     */
    public function recordPayment(
        Invoice $invoice,
        array $data,
        User $actor,
        ?Request $request = null,
    ): Payment {
        return DB::transaction(function () use ($invoice, $data, $actor, $request): Payment {
            $settings = CompanySetting::current();

            /** @var Invoice $lockedInvoice */
            $lockedInvoice = Invoice::query()
                ->with(['customer:id,name', 'rentalOrder:id,order_number'])
                ->lockForUpdate()
                ->findOrFail($invoice->id);

            $amount = round((float) $data['amount'], 2);

            if ($amount <= 0) {
                throw ValidationException::withMessages([
                    'amount' => 'Payment amount must be greater than zero.',
                ]);
            }

            if (round($amount - (float) $lockedInvoice->balance_due, 2) > 0) {
                throw ValidationException::withMessages([
                    'amount' => sprintf(
                        'Payment amount (%s) cannot exceed balance due (%s %s).',
                        number_format($amount, 2),
                        number_format((float) $lockedInvoice->balance_due, 2),
                        $lockedInvoice->currency,
                    ),
                ]);
            }

            $receiptNumber = $this->nextSequenceNumber(
                modelClass: Payment::class,
                column: 'receipt_number',
                prefix: $settings->receipt_prefix ?: 'REC-',
            );

            $method = PaymentMethod::from((string) ($data['payment_method'] ?? PaymentMethod::MobileMoney->value));

            $payment = Payment::query()->create([
                'receipt_number' => $receiptNumber,
                'invoice_id' => $lockedInvoice->id,
                'customer_id' => $lockedInvoice->customer_id,
                'payment_date' => $data['payment_date'],
                'amount' => $amount,
                'payment_method' => $method,
                'payment_account_label' => ! empty($data['payment_account_label']) ? trim((string) $data['payment_account_label']) : null,
                'reference_no' => ! empty($data['reference_no']) ? trim((string) $data['reference_no']) : null,
                'notes' => $data['notes'] ?? null,
                'recorded_by' => $actor->id,
            ]);

            $oldPaid = (float) $lockedInvoice->paid_amount;
            $oldBalance = (float) $lockedInvoice->balance_due;
            $oldStatus = $lockedInvoice->status->value;

            $newPaid = round($oldPaid + $amount, 2);
            $creditAmount = round((float) ($lockedInvoice->credit_amount ?? 0), 2);
            $newBalance = max(0.0, round((float) $lockedInvoice->total_amount - $newPaid - $creditAmount, 2));

            if ($newBalance < 0.01) {
                $newBalance = 0.0;
                $newPaid = round(max(0.0, (float) $lockedInvoice->total_amount - $creditAmount), 2);
            }

            $newStatus = $newBalance <= 0.0
                ? InvoiceStatus::Paid
                : ($lockedInvoice->due_date && $lockedInvoice->due_date->isBefore(today())
                    ? InvoiceStatus::Overdue
                    : InvoiceStatus::Partial);

            $lockedInvoice->update([
                'paid_amount' => $newPaid,
                'balance_due' => $newBalance,
                'status' => $newStatus,
            ]);

            $payment->load([
                'invoice.customer:id,name,phone,email',
                'invoice.rentalOrder:id,order_number',
                'customer:id,name,phone,email',
                'recorder:id,name,email',
            ]);

            $this->auditLogger->log(
                action: 'payment.recorded',
                summary: sprintf(
                    'Recorded payment %s of %s %s against %s (%s).',
                    $payment->receipt_number,
                    number_format($amount, 2),
                    $lockedInvoice->currency,
                    $lockedInvoice->invoice_number,
                    $method->label(),
                ),
                auditable: $payment,
                oldValues: [
                    'paid_amount' => $oldPaid,
                    'balance_due' => $oldBalance,
                    'status' => $oldStatus,
                ],
                newValues: [
                    'receipt_number' => $payment->receipt_number,
                    'amount' => $amount,
                    'paid_amount' => $newPaid,
                    'balance_due' => $newBalance,
                    'status' => $newStatus->value,
                    'payment_method' => $method->value,
                    'reference_no' => $payment->reference_no,
                ],
                actor: $actor,
                request: $request,
            );

            return $payment;
        });
    }

    /**
     * @param  class-string<Model>  $modelClass
     */
    private function nextSequenceNumber(string $modelClass, string $column, string $prefix): string
    {
        $existing = $modelClass::query()
            ->where($column, 'like', $prefix.'%')
            ->pluck($column);

        $max = 0;
        $prefixLen = strlen($prefix);

        foreach ($existing as $num) {
            $tail = substr((string) $num, $prefixLen);
            if ($tail !== '' && ctype_digit($tail)) {
                $max = max($max, (int) $tail);
            }
        }

        return sprintf('%s%04d', $prefix, $max + 1);
    }
}
