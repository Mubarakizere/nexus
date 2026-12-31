<?php

namespace App\Services;

use App\Enums\InvoiceStatus;
use App\Enums\PaymentMethod;
use App\Models\CompanySetting;
use App\Models\CreditNote;
use App\Models\Customer;
use App\Models\Invoice;
use App\Models\RentalOrder;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class CreditNoteService
{
    public function __construct(private readonly AuditLogger $auditLogger)
    {
    }

    /**
     * Issue a Credit Note (reduces an invoice's balance) or a Deposit / Customer Refund.
     *
     * @param  array<string, mixed>  $data
     */
    public function issue(array $data, User $actor, ?Request $request = null): CreditNote
    {
        return DB::transaction(function () use ($data, $actor, $request): CreditNote {
            $settings = CompanySetting::current();
            $type = (string) ($data['type'] ?? CreditNote::TYPE_CREDIT_NOTE);
            $amount = round((float) $data['amount'], 2);

            if ($amount <= 0) {
                throw ValidationException::withMessages([
                    'amount' => 'Amount must be greater than zero.',
                ]);
            }

            /** @var Customer $customer */
            $customer = Customer::query()->findOrFail((int) $data['customer_id']);
            $invoiceId = ! empty($data['invoice_id']) ? (int) $data['invoice_id'] : null;
            $orderId = ! empty($data['rental_order_id']) ? (int) $data['rental_order_id'] : null;
            $currency = strtoupper(trim((string) ($data['currency'] ?? $settings->currency ?: 'RWF')));

            if ($type === CreditNote::TYPE_CREDIT_NOTE) {
                if (! $invoiceId) {
                    throw ValidationException::withMessages([
                        'invoice_id' => 'A credit note must be linked to an invoice.',
                    ]);
                }

                /** @var Invoice $invoice */
                $invoice = Invoice::query()
                    ->lockForUpdate()
                    ->findOrFail($invoiceId);

                if ((int) $invoice->customer_id !== $customer->id) {
                    throw ValidationException::withMessages([
                        'invoice_id' => 'The selected invoice does not belong to this customer.',
                    ]);
                }

                if (round($amount - (float) $invoice->balance_due, 2) > 0) {
                    throw ValidationException::withMessages([
                        'amount' => sprintf(
                            'Credit note amount (%s) cannot exceed the invoice balance due (%s %s).',
                            number_format($amount, 2),
                            number_format((float) $invoice->balance_due, 2),
                            $invoice->currency,
                        ),
                    ]);
                }

                $orderId = $orderId ?? $invoice->rental_order_id;
                $currency = $invoice->currency ?: $currency;

                $newCredit = round((float) ($invoice->credit_amount ?? 0) + $amount, 2);
                $newBalance = max(0.0, round((float) $invoice->total_amount - (float) $invoice->paid_amount - $newCredit, 2));
                if ($newBalance < 0.01) {
                    $newBalance = 0.0;
                }

                $newStatus = $newBalance <= 0.0
                    ? InvoiceStatus::Paid
                    : ($invoice->due_date && $invoice->due_date->isBefore(today())
                        ? InvoiceStatus::Overdue
                        : (((float) $invoice->paid_amount + $newCredit) > 0 ? InvoiceStatus::Partial : InvoiceStatus::Unpaid));

                $invoice->update([
                    'credit_amount' => $newCredit,
                    'balance_due' => $newBalance,
                    'status' => $newStatus,
                ]);
            } elseif ($orderId !== null) {
                /** @var RentalOrder $order */
                $order = RentalOrder::query()->findOrFail($orderId);
                if ((int) $order->customer_id !== $customer->id) {
                    throw ValidationException::withMessages([
                        'rental_order_id' => 'The selected order does not belong to this customer.',
                    ]);
                }
                $currency = $order->currency ?: $currency;

                if ($invoiceId === null && (float) $order->deposit_amount > 0) {
                    $alreadyRefunded = (float) CreditNote::query()
                        ->where('rental_order_id', $order->id)
                        ->where('type', CreditNote::TYPE_DEPOSIT_REFUND)
                        ->sum('amount');

                    if (round($alreadyRefunded + $amount - (float) $order->deposit_amount, 2) > 0) {
                        throw ValidationException::withMessages([
                            'amount' => sprintf(
                                'Total deposit refunds (%s) cannot exceed the order deposit (%s %s).',
                                number_format($alreadyRefunded + $amount, 2),
                                number_format((float) $order->deposit_amount, 2),
                                $currency,
                            ),
                        ]);
                    }
                }
            }

            $refundMethod = $type === CreditNote::TYPE_DEPOSIT_REFUND && ! empty($data['refund_method'])
                ? PaymentMethod::from((string) $data['refund_method'])
                : null;

            $creditNote = CreditNote::query()->create([
                'credit_note_number' => $this->nextCreditNoteNumber(),
                'type' => $type,
                'invoice_id' => $invoiceId,
                'rental_order_id' => $orderId,
                'customer_id' => $customer->id,
                'issue_date' => $data['issue_date'],
                'amount' => $amount,
                'currency' => $currency,
                'refund_method' => $refundMethod,
                'reference_no' => ! empty($data['reference_no']) ? trim((string) $data['reference_no']) : null,
                'reason' => trim((string) $data['reason']),
                'notes' => $data['notes'] ?? null,
                'issued_by' => $actor->id,
            ]);

            $creditNote->load([
                'customer:id,name',
                'invoice:id,invoice_number,balance_due,status',
                'rentalOrder:id,order_number',
                'issuer:id,name',
            ]);

            $this->auditLogger->log(
                action: $type === CreditNote::TYPE_DEPOSIT_REFUND ? 'deposit_refund.issued' : 'credit_note.issued',
                summary: sprintf(
                    'Issued %s (%s) of %s %s for %s: %s.',
                    $creditNote->credit_note_number,
                    $type === CreditNote::TYPE_DEPOSIT_REFUND ? 'Deposit Refund' : 'Credit Note',
                    number_format($amount, 2),
                    $currency,
                    $customer->name,
                    $creditNote->reason,
                ),
                auditable: $creditNote,
                newValues: [
                    'credit_note_number' => $creditNote->credit_note_number,
                    'type' => $type,
                    'invoice_id' => $invoiceId,
                    'rental_order_id' => $orderId,
                    'amount' => $amount,
                ],
                request: $request,
            );

            return $creditNote;
        });
    }

    private function nextCreditNoteNumber(): string
    {
        $prefix = 'CN-';
        $latest = CreditNote::query()
            ->where('credit_note_number', 'like', $prefix . '%')
            ->orderByDesc('id')
            ->value('credit_note_number');

        $next = 1;
        if (is_string($latest) && preg_match('/(\d+)$/', $latest, $m)) {
            $next = (int) $m[1] + 1;
        }

        return sprintf('%s%04d', $prefix, $next);
    }
}
