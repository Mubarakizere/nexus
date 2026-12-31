<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\PaymentMethod;
use App\Http\Controllers\Controller;
use App\Models\CreditNote;
use App\Services\CreditNoteService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class CreditNoteController extends Controller
{
    public function __construct(private readonly CreditNoteService $service)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $query = CreditNote::query()
            ->with([
                'customer:id,name',
                'invoice:id,invoice_number',
                'rentalOrder:id,order_number',
                'issuer:id,name',
            ])
            ->orderByDesc('issue_date')
            ->orderByDesc('id');

        if ($type = trim((string) $request->string('type'))) {
            $query->where('type', $type);
        }

        if ($request->filled('customer_id')) {
            $query->where('customer_id', (int) $request->integer('customer_id'));
        }

        if ($search = trim((string) $request->string('search'))) {
            $query->where(function ($q) use ($search) {
                $q->where('credit_note_number', 'like', "%{$search}%")
                    ->orWhere('reason', 'like', "%{$search}%")
                    ->orWhere('reference_no', 'like', "%{$search}%")
                    ->orWhereHas('customer', fn ($cq) => $cq->where('name', 'like', "%{$search}%"))
                    ->orWhereHas('invoice', fn ($iq) => $iq->where('invoice_number', 'like', "%{$search}%"));
            });
        }

        $totalCreditNotes = round((float) CreditNote::query()->where('type', CreditNote::TYPE_CREDIT_NOTE)->sum('amount'), 2);
        $totalDepositRefunds = round((float) CreditNote::query()->where('type', CreditNote::TYPE_DEPOSIT_REFUND)->sum('amount'), 2);

        $perPage = min(max((int) $request->integer('per_page', 25), 1), 100);
        $paginator = $query->paginate($perPage);

        $rows = collect($paginator->items())->map(fn (CreditNote $cn) => [
            'id' => $cn->id,
            'credit_note_number' => $cn->credit_note_number,
            'type' => $cn->type,
            'type_label' => $cn->type === CreditNote::TYPE_DEPOSIT_REFUND ? 'Deposit / Customer Refund' : 'Invoice Credit Note',
            'invoice_id' => $cn->invoice_id,
            'invoice_number' => $cn->invoice?->invoice_number,
            'rental_order_id' => $cn->rental_order_id,
            'order_number' => $cn->rentalOrder?->order_number,
            'customer_id' => $cn->customer_id,
            'customer_name' => $cn->customer?->name ?? '',
            'issue_date' => $cn->issue_date?->format('Y-m-d'),
            'amount' => (float) $cn->amount,
            'currency' => $cn->currency,
            'refund_method' => $cn->refund_method?->value,
            'refund_method_label' => $cn->refund_method?->label(),
            'reference_no' => $cn->reference_no,
            'reason' => $cn->reason,
            'notes' => $cn->notes,
            'issued_by_name' => $cn->issuer?->name,
        ])->all();

        return response()->json([
            'data' => $rows,
            'summary' => [
                'total_credit_notes' => $totalCreditNotes,
                'total_deposit_refunds' => $totalDepositRefunds,
            ],
            'meta' => $this->paginationMeta($paginator),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'type' => ['required', 'string', Rule::in([CreditNote::TYPE_CREDIT_NOTE, CreditNote::TYPE_DEPOSIT_REFUND])],
            'customer_id' => ['required', 'integer', 'exists:customers,id'],
            'invoice_id' => ['nullable', 'integer', 'exists:invoices,id'],
            'rental_order_id' => ['nullable', 'integer', 'exists:rental_orders,id'],
            'issue_date' => ['required', 'date'],
            'amount' => ['required', 'numeric', 'min:0.01'],
            'currency' => ['nullable', 'string', 'max:10'],
            'refund_method' => ['nullable', 'string', Rule::in(array_column(PaymentMethod::cases(), 'value'))],
            'reference_no' => ['nullable', 'string', 'max:120'],
            'reason' => ['required', 'string', 'max:255'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $cn = $this->service->issue($validated, $request->user(), $request);

        return response()->json([
            'message' => sprintf('%s issued.', $cn->credit_note_number),
            'credit_note' => [
                'id' => $cn->id,
                'credit_note_number' => $cn->credit_note_number,
                'type' => $cn->type,
                'type_label' => $cn->type === CreditNote::TYPE_DEPOSIT_REFUND ? 'Deposit / Customer Refund' : 'Invoice Credit Note',
                'invoice_id' => $cn->invoice_id,
                'invoice_number' => $cn->invoice?->invoice_number,
                'rental_order_id' => $cn->rental_order_id,
                'order_number' => $cn->rentalOrder?->order_number,
                'customer_id' => $cn->customer_id,
                'customer_name' => $cn->customer?->name ?? '',
                'issue_date' => $cn->issue_date?->format('Y-m-d'),
                'amount' => (float) $cn->amount,
                'currency' => $cn->currency,
                'refund_method' => $cn->refund_method?->value,
                'refund_method_label' => $cn->refund_method?->label(),
                'reference_no' => $cn->reference_no,
                'reason' => $cn->reason,
                'notes' => $cn->notes,
                'issued_by_name' => $cn->issuer?->name,
            ],
        ], 201);
    }
}
