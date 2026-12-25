<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\InvoiceStatus;
use App\Enums\PaymentMethod;
use App\Http\Controllers\Controller;
use App\Http\Resources\InvoiceResource;
use App\Http\Resources\PaymentResource;
use App\Models\Invoice;
use App\Models\Payment;
use App\Models\RentalOrder;
use App\Services\InvoiceService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class InvoiceController extends Controller
{
    public function __construct(private readonly InvoiceService $invoiceService)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $query = Invoice::query()
            ->with([
                'customer:id,name,contact_person,phone,email',
                'rentalOrder:id,order_number,status,start_date,expected_return_date',
                'issuer:id,name,email',
            ])
            ->withCount('payments')
            ->latest('issue_date')
            ->latest('id');

        if ($customerId = $request->integer('customer_id')) {
            $query->where('customer_id', $customerId);
        }

        if ($orderId = $request->integer('rental_order_id')) {
            $query->where('rental_order_id', $orderId);
        }

        $todayStr = today()->format('Y-m-d');

        if ($status = trim((string) $request->string('status'))) {
            if ($status === InvoiceStatus::Overdue->value) {
                $query->where(function ($q) use ($todayStr) {
                    $q->where('status', InvoiceStatus::Overdue->value)
                        ->orWhere(function ($sub) use ($todayStr) {
                            $sub->whereIn('status', [InvoiceStatus::Unpaid->value, InvoiceStatus::Partial->value])
                                ->where('balance_due', '>', 0)
                                ->whereDate('due_date', '<', $todayStr);
                        });
                });
            } elseif ($status === InvoiceStatus::Unpaid->value || $status === InvoiceStatus::Partial->value) {
                $query->where('status', $status)->whereDate('due_date', '>=', $todayStr);
            } else {
                $query->where('status', $status);
            }
        }

        if ($search = trim((string) $request->string('search'))) {
            $query->where(function ($q) use ($search) {
                $q->where('invoice_number', 'like', "%{$search}%")
                    ->orWhere('notes', 'like', "%{$search}%")
                    ->orWhereHas('customer', fn ($c) => $c->where('name', 'like', "%{$search}%"))
                    ->orWhereHas('rentalOrder', fn ($ro) => $ro->where('order_number', 'like', "%{$search}%"))
                    ->orWhereHas('payments', fn ($p) => $p->where('receipt_number', 'like', "%{$search}%"));
            });
        }

        $perPage = min(max((int) $request->integer('per_page', 10), 1), 100);
        $paginator = $query->paginate($perPage);

        $totals = [
            'total_billed' => round((float) Invoice::query()->sum('total_amount'), 2),
            'total_collected' => round((float) Invoice::query()->sum('paid_amount'), 2),
            'outstanding_balance' => round((float) Invoice::query()->sum('balance_due'), 2),
            'overdue_balance' => round((float) Invoice::query()
                ->where('balance_due', '>', 0)
                ->where(function ($q) use ($todayStr) {
                    $q->where('status', InvoiceStatus::Overdue->value)
                        ->orWhereDate('due_date', '<', $todayStr);
                })
                ->sum('balance_due'), 2),
        ];

        return response()->json([
            'data' => InvoiceResource::collection($paginator->items())->resolve($request),
            'statuses' => InvoiceStatus::options(),
            'payment_methods' => PaymentMethod::options(),
            'totals' => $totals,
            'meta' => $this->paginationMeta($paginator),
        ]);
    }

    public function show(Request $request, Invoice $invoice): JsonResponse
    {
        $invoice->load([
            'customer:id,name,contact_person,phone,email,billing_address,tax_id',
            'rentalOrder:id,order_number,status,start_date,expected_return_date',
            'issuer:id,name,email',
            'items.material:id,code,name,unit',
            'payments.recorder:id,name,email',
        ]);

        return response()->json([
            'invoice' => InvoiceResource::make($invoice)->resolve($request),
        ]);
    }

    public function previewForOrder(RentalOrder $rentalOrder): JsonResponse
    {
        return response()->json([
            'preview' => $this->invoiceService->previewDraftForOrder($rentalOrder),
        ]);
    }

    public function storeForOrder(Request $request, RentalOrder $rentalOrder): JsonResponse
    {
        $validated = $request->validate([
            'issue_date' => ['nullable', 'date'],
            'due_date' => ['nullable', 'date', 'after_or_equal:issue_date'],
            'late_fee' => ['nullable', 'numeric', 'min:0', 'max:999999999'],
            'delivery_charge' => ['nullable', 'numeric', 'min:0', 'max:999999999'],
            'repair_fee' => ['nullable', 'numeric', 'min:0', 'max:999999999'],
            'replacement_fee' => ['nullable', 'numeric', 'min:0', 'max:999999999'],
            'discount_amount' => ['nullable', 'numeric', 'min:0', 'max:999999999'],
            'tax_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'deposit_applied' => ['nullable', 'numeric', 'min:0', 'max:999999999'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $invoice = $this->invoiceService->issueForOrder(
            order: $rentalOrder,
            data: $validated,
            actor: $request->user(),
            request: $request,
        );

        return response()->json([
            'message' => sprintf('Final invoice %s issued.', $invoice->invoice_number),
            'invoice' => InvoiceResource::make($invoice)->resolve($request),
        ], 201);
    }

    public function payments(Request $request): JsonResponse
    {
        $query = Payment::query()
            ->with([
                'invoice:id,invoice_number,rental_order_id,currency',
                'invoice.rentalOrder:id,order_number',
                'customer:id,name',
                'recorder:id,name,email',
            ])
            ->latest('payment_date')
            ->latest('id');

        if ($invoiceId = $request->integer('invoice_id')) {
            $query->where('invoice_id', $invoiceId);
        }

        if ($method = trim((string) $request->string('payment_method'))) {
            $query->where('payment_method', $method);
        }

        if ($search = trim((string) $request->string('search'))) {
            $query->where(function ($q) use ($search) {
                $q->where('receipt_number', 'like', "%{$search}%")
                    ->orWhere('reference_no', 'like', "%{$search}%")
                    ->orWhereHas('customer', fn ($c) => $c->where('name', 'like', "%{$search}%"))
                    ->orWhereHas('invoice', fn ($inv) => $inv->where('invoice_number', 'like', "%{$search}%"));
            });
        }

        $perPage = min(max((int) $request->integer('per_page', 12), 1), 100);
        $paginator = $query->paginate($perPage);

        return response()->json([
            'data' => PaymentResource::collection($paginator->items())->resolve($request),
            'payment_methods' => PaymentMethod::options(),
            'meta' => $this->paginationMeta($paginator),
        ]);
    }

    public function recordPayment(Request $request, Invoice $invoice): JsonResponse
    {
        $validated = $request->validate([
            'payment_date' => ['required', 'date'],
            'amount' => ['required', 'numeric', 'min:0.01', 'max:999999999'],
            'payment_method' => ['required', Rule::in(array_column(PaymentMethod::cases(), 'value'))],
            'payment_account_label' => ['nullable', 'string', 'max:180'],
            'reference_no' => ['nullable', 'string', 'max:120'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $payment = $this->invoiceService->recordPayment(
            invoice: $invoice,
            data: $validated,
            actor: $request->user(),
            request: $request,
        );

        return response()->json([
            'message' => sprintf('Payment receipt %s recorded.', $payment->receipt_number),
            'payment' => PaymentResource::make($payment)->resolve($request),
            'invoice' => InvoiceResource::make($invoice->fresh([
                'customer:id,name,contact_person,phone,email',
                'rentalOrder:id,order_number,status,start_date,expected_return_date',
                'issuer:id,name,email',
                'items.material:id,code,name,unit',
                'payments.recorder:id,name,email',
            ]))->resolve($request),
        ], 201);
    }
}
