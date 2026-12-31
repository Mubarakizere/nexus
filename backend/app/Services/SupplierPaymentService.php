<?php

namespace App\Services;

use App\Enums\AllocationSourceType;
use App\Enums\PaymentMethod;
use App\Enums\RentalOrderStatus;
use App\Models\CompanySetting;
use App\Models\OrderAllocation;
use App\Models\Purchase;
use App\Models\Supplier;
use App\Models\SupplierPayment;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class SupplierPaymentService
{
    public function __construct(private readonly AuditLogger $auditLogger)
    {
    }

    /**
     * Build per-supplier payable summaries and individual supplier-rented allocations.
     *
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function payables(array $filters = []): array
    {
        $settings = CompanySetting::current();
        $currency = $settings->currency ?: 'RWF';
        $supplierId = ! empty($filters['supplier_id']) ? (int) $filters['supplier_id'] : null;
        $search = mb_strtolower(trim((string) ($filters['search'] ?? '')));

        $allocationsQuery = OrderAllocation::query()
            ->with([
                'supplier:id,name,contact_person,phone,email',
                'orderItem.material:id,code,name,unit',
                'orderItem.rentalOrder:id,order_number,status,currency,start_date,expected_return_date,customer_id',
                'orderItem.rentalOrder.customer:id,name',
                'supplierPayments:id,order_allocation_id,amount,payment_date',
            ])
            ->where('source_type', AllocationSourceType::Supplier)
            ->whereNotNull('supplier_id')
            ->whereHas('orderItem.rentalOrder', function ($q) {
                $q->where('status', '!=', RentalOrderStatus::Cancelled->value);
            })
            ->orderByDesc('id');

        if ($supplierId) {
            $allocationsQuery->where('supplier_id', $supplierId);
        }

        $allocations = $allocationsQuery->get();

        $purchasesQuery = Purchase::query()
            ->with([
                'supplier:id,name,contact_person,phone,email',
                'location:id,code,name',
            ])
            ->whereNotNull('supplier_id')
            ->orderByDesc('purchase_date')
            ->orderByDesc('id');

        if ($supplierId) {
            $purchasesQuery->where('supplier_id', $supplierId);
        }

        $purchases = $purchasesQuery->get();

        $paymentsQuery = SupplierPayment::query()
            ->with('supplier:id,name')
            ->orderByDesc('payment_date')
            ->orderByDesc('id');

        if ($supplierId) {
            $paymentsQuery->where('supplier_id', $supplierId);
        }

        $allPayments = $paymentsQuery->get();

        $bySupplier = [];
        $allocationRows = [];

        foreach ($allocations as $alloc) {
            $supplier = $alloc->supplier;
            $order = $alloc->orderItem?->rentalOrder;
            $material = $alloc->orderItem?->material;
            if (! $supplier || ! $order) {
                continue;
            }

            if ($search !== '') {
                $haystack = mb_strtolower(implode(' ', array_filter([
                    $supplier->name,
                    $order->order_number,
                    $order->customer?->name,
                    $material?->name,
                    $material?->code,
                ])));
                if (! str_contains($haystack, $search)) {
                    continue;
                }
            }

            $totalCost = round((float) ($alloc->supplier_total_cost ?? 0), 2);
            $directPaid = round((float) $alloc->supplierPayments->sum('amount'), 2);
            $remaining = round(max(0, $totalCost - $directPaid), 2);

            $allocationRows[] = [
                'id' => $alloc->id,
                'supplier_id' => $supplier->id,
                'supplier_name' => $supplier->name,
                'rental_order_id' => $order->id,
                'order_number' => $order->order_number,
                'order_status' => $order->status->value,
                'customer_name' => $order->customer?->name ?? '',
                'material_id' => $material?->id,
                'material_code' => $material?->code ?? '',
                'material_name' => $material?->name ?? '',
                'material_unit' => $material?->unit ?? '',
                'allocated_qty' => (int) $alloc->allocated_qty,
                'supplier_unit_cost' => round((float) ($alloc->supplier_unit_cost ?? 0), 2),
                'supplier_total_cost' => $totalCost,
                'paid_amount' => $directPaid,
                'balance_due' => $remaining,
                'currency' => $order->currency ?: $currency,
                'supplier_return_due_date' => $alloc->supplier_return_due_date?->format('Y-m-d'),
                'supplier_status' => $alloc->supplier_status ?? 'pending',
            ];

            if (! isset($bySupplier[$supplier->id])) {
                $bySupplier[$supplier->id] = [
                    'supplier_id' => $supplier->id,
                    'supplier_name' => $supplier->name,
                    'contact_person' => $supplier->contact_person ?? '',
                    'phone' => $supplier->phone ?? '',
                    'allocations_count' => 0,
                    'purchases_count' => 0,
                    'total_cost' => 0.0,
                    'total_paid' => 0.0,
                    'balance_due' => 0.0,
                    'payments_count' => 0,
                    'last_payment_date' => null,
                    'currency' => $currency,
                ];
            }

            $bySupplier[$supplier->id]['allocations_count']++;
            $bySupplier[$supplier->id]['total_cost'] = round($bySupplier[$supplier->id]['total_cost'] + $totalCost, 2);
        }

        $purchaseRows = [];
        foreach ($purchases as $purchase) {
            $supplier = $purchase->supplier;
            if (! $supplier) {
                continue;
            }

            if ($search !== '') {
                $haystack = mb_strtolower(implode(' ', array_filter([
                    $supplier->name,
                    $purchase->reference_no,
                    $purchase->location?->name,
                ])));
                if (! str_contains($haystack, $search)) {
                    continue;
                }
            }

            $totalCost = round((float) $purchase->total_cost, 2);
            $paidAmount = round((float) ($purchase->paid_amount ?? 0), 2);
            $remaining = round(max(0.0, $totalCost - $paidAmount), 2);

            $purchaseRows[] = [
                'id' => $purchase->id,
                'reference_no' => $purchase->reference_no,
                'supplier_id' => $supplier->id,
                'supplier_name' => $supplier->name,
                'location_name' => $purchase->location?->name ?? '',
                'purchase_date' => $purchase->purchase_date?->format('Y-m-d'),
                'total_cost' => $totalCost,
                'paid_amount' => $paidAmount,
                'balance_due' => $remaining,
                'currency' => $purchase->currency ?: $currency,
                'payment_status' => $purchase->payment_status ?? ($remaining <= 0 ? 'paid' : ($paidAmount > 0 ? 'partial' : 'unpaid')),
            ];

            if (! isset($bySupplier[$supplier->id])) {
                $bySupplier[$supplier->id] = [
                    'supplier_id' => $supplier->id,
                    'supplier_name' => $supplier->name,
                    'contact_person' => $supplier->contact_person ?? '',
                    'phone' => $supplier->phone ?? '',
                    'allocations_count' => 0,
                    'purchases_count' => 0,
                    'total_cost' => 0.0,
                    'total_paid' => 0.0,
                    'balance_due' => 0.0,
                    'payments_count' => 0,
                    'last_payment_date' => null,
                    'currency' => $currency,
                ];
            }

            $bySupplier[$supplier->id]['purchases_count'] = ($bySupplier[$supplier->id]['purchases_count'] ?? 0) + 1;
            $bySupplier[$supplier->id]['total_cost'] = round($bySupplier[$supplier->id]['total_cost'] + $totalCost, 2);
        }

        foreach ($allPayments as $payment) {
            $sup = $payment->supplier;
            if (! $sup) {
                continue;
            }
            if ($search !== '' && ! isset($bySupplier[$sup->id])) {
                if (! str_contains(mb_strtolower($sup->name), $search)) {
                    continue;
                }
            }

            if (! isset($bySupplier[$sup->id])) {
                $bySupplier[$sup->id] = [
                    'supplier_id' => $sup->id,
                    'supplier_name' => $sup->name,
                    'contact_person' => $sup->contact_person ?? '',
                    'phone' => $sup->phone ?? '',
                    'allocations_count' => 0,
                    'purchases_count' => 0,
                    'total_cost' => 0.0,
                    'total_paid' => 0.0,
                    'balance_due' => 0.0,
                    'payments_count' => 0,
                    'last_payment_date' => null,
                    'currency' => $currency,
                ];
            }

            $bySupplier[$sup->id]['total_paid'] = round($bySupplier[$sup->id]['total_paid'] + (float) $payment->amount, 2);
            $bySupplier[$sup->id]['payments_count']++;
            $pDate = $payment->payment_date?->format('Y-m-d');
            if ($pDate && (! $bySupplier[$sup->id]['last_payment_date'] || $pDate > $bySupplier[$sup->id]['last_payment_date'])) {
                $bySupplier[$sup->id]['last_payment_date'] = $pDate;
            }
        }

        $supplierSummaries = [];
        foreach ($bySupplier as $row) {
            $row['balance_due'] = round(max(0, $row['total_cost'] - $row['total_paid']), 2);
            $supplierSummaries[] = $row;
        }

        usort($supplierSummaries, fn (array $a, array $b) => [$b['balance_due'], $b['total_cost'], $a['supplier_name']] <=> [$a['balance_due'], $a['total_cost'], $b['supplier_name']]);

        $grandCost = round(array_sum(array_column($supplierSummaries, 'total_cost')), 2);
        $grandPaid = round(array_sum(array_column($supplierSummaries, 'total_paid')), 2);
        $grandBalance = round(max(0, $grandCost - $grandPaid), 2);

        return [
            'summary' => [
                'currency' => $currency,
                'suppliers_count' => count($supplierSummaries),
                'total_supplier_cost' => $grandCost,
                'total_paid' => $grandPaid,
                'total_balance_due' => $grandBalance,
            ],
            'suppliers' => $supplierSummaries,
            'allocations' => $allocationRows,
            'purchases' => $purchaseRows,
        ];
    }

    /**
     * Record a payment made by NEXUS to a supplier.
     *
     * @param  array<string, mixed>  $data
     */
    public function recordPayment(array $data, User $actor, ?Request $request = null): SupplierPayment
    {
        return DB::transaction(function () use ($data, $actor, $request): SupplierPayment {
            /** @var Supplier $supplier */
            $supplier = Supplier::query()->findOrFail((int) $data['supplier_id']);

            $allocationId = ! empty($data['order_allocation_id']) ? (int) $data['order_allocation_id'] : null;
            $purchaseId = ! empty($data['purchase_id']) ? (int) $data['purchase_id'] : null;
            $rentalOrderId = null;

            if ($allocationId !== null && $purchaseId !== null) {
                throw ValidationException::withMessages([
                    'purchase_id' => 'Choose either an order allocation or a stock purchase, not both.',
                ]);
            }

            $amount = round((float) $data['amount'], 2);
            if ($amount <= 0) {
                throw ValidationException::withMessages([
                    'amount' => 'Payment amount must be greater than zero.',
                ]);
            }

            if ($allocationId !== null) {
                /** @var OrderAllocation $allocation */
                $allocation = OrderAllocation::query()
                    ->with('orderItem')
                    ->lockForUpdate()
                    ->findOrFail($allocationId);

                if ((int) $allocation->supplier_id !== $supplier->id || $allocation->source_type !== AllocationSourceType::Supplier) {
                    throw ValidationException::withMessages([
                        'order_allocation_id' => 'The selected allocation does not belong to this supplier.',
                    ]);
                }

                $rentalOrderId = $allocation->orderItem?->rental_order_id;
            }

            $purchase = null;
            if ($purchaseId !== null) {
                /** @var Purchase $purchase */
                $purchase = Purchase::query()
                    ->lockForUpdate()
                    ->findOrFail($purchaseId);

                if ((int) $purchase->supplier_id !== $supplier->id) {
                    throw ValidationException::withMessages([
                        'purchase_id' => 'The selected purchase does not belong to this supplier.',
                    ]);
                }

                $remainingPurchase = $purchase->balanceDue();
                if (round($amount - $remainingPurchase, 2) > 0) {
                    throw ValidationException::withMessages([
                        'amount' => sprintf(
                            'Payment amount (%s) cannot exceed purchase balance due (%s %s).',
                            number_format($amount, 2),
                            number_format($remainingPurchase, 2),
                            $purchase->currency ?: 'RWF',
                        ),
                    ]);
                }
            }

            $settings = CompanySetting::current();
            $currency = strtoupper(trim((string) ($data['currency'] ?? ($purchase?->currency ?: $settings->currency ?: 'RWF'))));

            $payment = SupplierPayment::query()->create([
                'payment_number' => $this->nextPaymentNumber(),
                'supplier_id' => $supplier->id,
                'order_allocation_id' => $allocationId,
                'rental_order_id' => $rentalOrderId,
                'purchase_id' => $purchaseId,
                'amount' => $amount,
                'currency' => $currency,
                'payment_date' => $data['payment_date'],
                'payment_method' => $data['payment_method'],
                'reference' => $data['reference'] ?? null,
                'notes' => $data['notes'] ?? null,
                'recorded_by' => $actor->id,
            ]);

            if ($purchase !== null) {
                $newPaid = round((float) ($purchase->paid_amount ?? 0) + $amount, 2);
                $newStatus = round((float) $purchase->total_cost - $newPaid, 2) <= 0.0
                    ? 'paid'
                    : ($newPaid > 0 ? 'partial' : 'unpaid');
                $purchase->update([
                    'paid_amount' => $newPaid,
                    'payment_status' => $newStatus,
                ]);
            }

            $payment->load(['supplier:id,name', 'rentalOrder:id,order_number', 'purchase:id,reference_no', 'recorder:id,name']);

            $this->auditLogger->log(
                action: 'supplier_payment.recorded',
                summary: sprintf(
                    'Recorded supplier payment %s of %s %s to %s (%s).',
                    $payment->payment_number,
                    number_format($payment->amount),
                    $payment->currency,
                    $supplier->name,
                    PaymentMethod::from($payment->payment_method->value)->label(),
                ),
                auditable: $payment,
                newValues: [
                    'payment_number' => $payment->payment_number,
                    'supplier_id' => $payment->supplier_id,
                    'order_allocation_id' => $payment->order_allocation_id,
                    'amount' => $payment->amount,
                    'payment_date' => $payment->payment_date?->format('Y-m-d'),
                ],
                request: $request,
            );

            return $payment;
        });
    }

    private function nextPaymentNumber(): string
    {
        $prefix = 'SPAY-';
        $latest = SupplierPayment::query()
            ->where('payment_number', 'like', $prefix . '%')
            ->orderByDesc('id')
            ->value('payment_number');

        $next = 1;
        if (is_string($latest) && preg_match('/(\d+)$/', $latest, $m)) {
            $next = (int) $m[1] + 1;
        }

        return sprintf('%s%04d', $prefix, $next);
    }
}
